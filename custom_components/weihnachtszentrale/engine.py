"""Backend light control. No hard-coded entities and no cover service calls."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import asyncio
import json
import logging

from .preview import build_preview
from .light_options import supported_turn_on

_LOGGER = logging.getLogger(__name__)
UTC = timezone.utc


def targets(settings, now, timezone_name, solar_event):
    """Identify a phase by its boundaries, not by current reported light state.

    Including yesterday keeps an inactive phase stable across local midnight.
    Manual changes therefore remain in place until a relevant schedule boundary.
    """
    previous = build_preview(settings, now - timedelta(days=1), timezone_name, solar_event, days_count=3)
    instant = now.astimezone(UTC)
    result = {}
    for device in previous['devices']:
        config = next(d for d in settings['devices'] if d['entity_id'] == device['entity_id'])
        if not config['enabled']:
            continue
        windows = [(datetime.fromisoformat(w['start']).astimezone(UTC),
                    datetime.fromisoformat(w['end']).astimezone(UTC))
                   for w in device['effective_windows']]
        active = next(((a, b) for a, b in windows if a <= instant < b), None)
        # Next start / preceding end keeps the inactive phase stable at midnight.
        before = max((b for a, b in windows if b <= instant), default=None)
        after = min((a for a, b in windows if a > instant), default=None)
        boundary = active or (before, after)
        token = json.dumps([device['reason'], config['profile'],
                            [v.isoformat() if v else None for v in boundary]], sort_keys=True)
        if config.get('no_feedback', False):
            token += ':no_feedback'
        turn_on = config.get('turn_on', {})
        if active and turn_on:
            token += ':turn_on:' + json.dumps(turn_on, sort_keys=True)
        result[device['entity_id']] = {'on': active is not None, 'token': token,
                                        'no_feedback': config.get('no_feedback', False), 'turn_on': deepcopy(turn_on)}
    return result


class LightEngine:
    """Serialize timer, saves and explicit activation; persist completed phases."""

    def __init__(self, hass, settings, store, solar_event, now):
        self.hass, self.settings, self.store = hass, settings, store
        self.solar_event, self.now = solar_event, now
        self.state = {'enabled': False, 'phases': {}}
        self.errors = {}
        self.history = []
        self.lock = asyncio.Lock()
        self.stopped = False
        self.last_checked = None
        self.covers = None

    async def load(self):
        saved = await self.store.async_load()
        if isinstance(saved, dict) and type(saved.get('enabled')) is bool and isinstance(saved.get('phases'), dict):
            self.state = saved

    @property
    def party_active(self):
        return self.state.get('party_active') is True

    def status(self):
        return {'enabled': self.state['enabled'], 'party_active': self.party_active,
                'pending_off': sorted(self.state.get('party_pending_off', {})), 'errors': deepcopy(self.errors),
                'history': deepcopy(self.history), 'last_checked': self.last_checked,
                'last_commands': deepcopy({k:v for k,v in self.state.get('last_commands', {}).items() if k in {d['entity_id'] for d in self.settings()['devices']}}),
                'model_version': '0.11.1', 'covers': self.covers.status() if self.covers else {}}

    def _record_command(self, entity_id, desired, source, now):
        self.state.setdefault('last_commands', {})[entity_id] = {
            'action': desired, 'at': now.isoformat(), 'source': source}
        self.history.append({'at': now.isoformat(), 'entity_id': entity_id,
                             'action': desired, 'source': source,
                             'result': 'Befehl übergeben (keine Zustandsbestätigung)'})
        self.history = self.history[-20:]

    async def manual(self, entity_id, on):
        """Explicit tile command, serialized with saves/timer and persisted once."""
        async with self.lock:
            if self.stopped:
                raise ValueError('Integration wird beendet.')
            if type(on) is not bool:
                raise ValueError('Ungültiger Schaltzustand.')
            settings = self.settings()
            device = next((d for d in settings['devices'] if d['entity_id'] == entity_id), None)
            if device is None or entity_id.split('.')[0] not in ('light', 'switch'):
                raise ValueError('Dieses Gerät ist kein eingerichteter Teilnehmer.')
            actual = self.hass.states.get(entity_id)
            if actual is None or actual.state == 'unavailable':
                raise ValueError('Gerät nicht erreichbar.')
            now = self.now()
            # Calculate before dispatch: a model error must not silently invalidate
            # override bookkeeping after the physical command has already been sent.
            plan = targets(settings, now, self.hass.config.time_zone, self.solar_event)
            desired = 'on' if on else 'off'
            options = supported_turn_on(device.get('turn_on', {}), entity_id, actual) if on else {}
            await asyncio.wait_for(self.hass.services.async_call(
                entity_id.split('.')[0], 'turn_' + desired,
                {'entity_id': entity_id, **options}, blocking=True), timeout=20)
            self._record_command(entity_id, desired, 'manual', now)
            if entity_id in plan:
                self.state['phases'][entity_id] = plan[entity_id]['token']
            if on:
                self.state.setdefault('off_releases', {}).pop(entity_id, None)
            else:
                self.state.setdefault('off_releases', {})[entity_id] = now.isoformat()
                self.state.get('party_pending_off', {}).pop(entity_id, None)
            self.errors.pop(entity_id, None)
            await self.store.async_save(self.state)
            if self.covers:
                await self.covers.process()
            return self.status()

    async def enable(self, enabled):
        async with self.lock:
            new_state = deepcopy(self.state)
            if enabled and not new_state['enabled']:
                # Explicitly enabling applies the current plan to participating lights.
                new_state['phases'] = {}
            new_state['enabled'] = enabled
            await self.store.async_save(new_state)
            self.state = new_state
            if enabled:
                await self._tick()

    async def set_party(self, active):
        async with self.lock:
            if active == self.party_active:
                return
            new_state = {**self.state, 'party_active': active}
            await self.store.async_save(new_state)
            self.state = new_state
            if active:
                if self.covers:
                    await self.covers.process()
            else:
                await self._tick()

    async def tick(self, _now=None):
        if self.lock.locked():
            return  # Do not queue timer jobs while a device action/save is running.
        async with self.lock:
            await self._tick()

    async def stop(self):
        self.stopped = True
        async with self.lock:
            pass

    async def _tick(self):
        if self.stopped:
            return
        enabled = self.state['enabled']
        pending_off = self.state.setdefault('party_pending_off', {})
        if not enabled and (self.party_active or not pending_off):
            if self.covers and not self.party_active:
                await self.covers.process(party_only=True)
            return
        now = self.now()
        self.last_checked = now.isoformat()
        try:
            plan = targets(self.settings(), now, self.hass.config.time_zone, self.solar_event)
        except Exception as exc:
            self.errors['_schedule'] = str(exc)
            _LOGGER.exception('Weihnachtszentrale: Zeitplan konnte nicht berechnet werden')
            return
        self.errors.pop('_schedule', None)
        changed = False
        # Disabled/removed devices are released, never switched behind the user's back.
        for entity_id in set(self.state['phases']) | set(pending_off) | (set(self.errors) - {'_schedule'}):
            if entity_id not in plan:
                self.state['phases'].pop(entity_id, None)
                pending_off.pop(entity_id, None)
                self.errors.pop(entity_id, None)
                changed = True
        for entity_id, target in plan.items():
            if self.stopped:
                break
            scheduled = self.state['phases'].get(entity_id) != target['token']
            queued = entity_id in pending_off
            if self.party_active:
                if scheduled and not target['on'] and not queued:
                    pending_off[entity_id] = now.isoformat()
                    changed = True
                    queued = True
                if queued:
                    continue
            if not queued and (not enabled or not scheduled):
                continue
            actual = self.hass.states.get(entity_id)
            if actual is None or actual.state == 'unavailable' or (not target['no_feedback'] and actual.state == 'unknown'):
                self.errors[entity_id] = 'Nicht erreichbar; erneuter Versuch alle 15 Sekunden.'
                continue
            desired = 'on' if target['on'] and not queued else 'off'
            try:
                options = supported_turn_on(target['turn_on'], entity_id, actual) if desired == 'on' else {}
                if target['no_feedback'] or actual.state != desired or options:
                    await asyncio.wait_for(self.hass.services.async_call(
                        entity_id.split('.')[0], 'turn_' + desired,
                        {'entity_id': entity_id, **options}, blocking=True), timeout=20)
                    self._record_command(entity_id, desired, 'automation', now)
            except Exception as exc:
                if desired == 'off':
                    self.state.setdefault('off_releases', {})[entity_id] = now.isoformat()
                    changed = True
                self.errors[entity_id] = 'Schaltfehler: ' + str(exc)
                _LOGGER.warning('Weihnachtszentrale %s: %s', entity_id, exc)
                continue
            if desired == 'off':
                self.state.setdefault('off_releases', {})[entity_id] = now.isoformat()
            else:
                self.state.setdefault('off_releases', {}).pop(entity_id, None)
            # A successful call is not proof of physical switching. Do not repeatedly
            # override a manual change or an actuator without reliable feedback.
            self.state['phases'][entity_id] = target['token']
            pending_off.pop(entity_id, None)
            self.errors.pop(entity_id, None)
            changed = True
        if changed:
            await self.store.async_save(self.state)
        if self.covers:
            if enabled:
                await self.covers.process()
            else:
                await self.covers.process(party_only=True)
