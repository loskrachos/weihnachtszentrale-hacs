"""Explicit tile commands, persisted assumptions and cover coordination."""
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import AsyncMock
import unittest
import test_engine as engine_tests
import test_configuration as configuration_tests
import test_covers as cover_tests
state=cover_tests.state

class TileTests(unittest.IsolatedAsyncioTestCase):
 asyncSetUp=engine_tests.EngineTests.asyncSetUp
 make=engine_tests.EngineTests.make
 at=engine_tests.EngineTests.at
 async def test_manual_off_keeps_override_and_restarts(self):
  self.at(17);await self.engine.enable(True)
  await self.engine.manual('light.tree',False);count=len(self.calls)
  self.assertEqual(self.engine.status()['last_commands']['light.tree']['action'],'off')
  replacement=self.make();await replacement.load();await replacement.tick()
  self.assertEqual(len(self.calls),count)
  self.at(22);await replacement.tick();self.assertEqual(len(self.calls),count)
  self.at(6,day=23);await replacement.tick();self.assertEqual(self.calls[-1][1],'turn_on')
 async def test_no_feedback_tracks_real_dispatch_not_schedule(self):
  self.config['devices'][0]['no_feedback']=True;self.actual['light.tree'].state='unknown'
  async def transmit(*args,**kwargs):self.calls.append(args)
  self.hass.services.async_call=transmit
  self.assertEqual(self.engine.status()['last_commands'],{})
  self.at(17);await self.engine.enable(True)
  self.assertEqual(self.engine.status()['last_commands']['light.tree']['source'],'automation')
  await self.engine.manual('light.tree',False);count=len(self.calls)
  self.assertEqual(self.actual['light.tree'].state,'unknown')
  for _ in range(3):await self.engine.tick()
  replacement=self.make();await replacement.load();await replacement.tick()
  self.assertEqual(len(self.calls),count)
  self.assertEqual(replacement.status()['last_commands']['light.tree']['action'],'off')
  self.at(22);await replacement.tick();self.assertEqual(len(self.calls),count+1)
 async def test_failed_manual_preserves_assumption_phase_and_cover_release(self):
  self.at(17);await self.engine.enable(True);before=deepcopy(self.engine.state)
  self.failure=True
  with self.assertRaises(RuntimeError):await self.engine.manual('light.tree',False)
  self.assertEqual(self.engine.state,before)
 async def test_paused_and_disabled_participant_stays_disabled(self):
  self.config['devices'][0]['enabled']=False
  await self.engine.manual('light.tree',True)
  self.assertFalse(self.engine.state['enabled']);self.assertFalse(self.config['devices'][0]['enabled'])
  self.assertFalse(self.engine.state['phases']);self.assertEqual(self.calls[-1][1],'turn_on')
 async def test_reject_unconfigured_missing_unavailable_and_bad_boolean(self):
  for entity,on in [('cover.window',True),('light.other',True),('light.tree','on')]:
   with self.assertRaises(ValueError):await self.engine.manual(entity,on)
  self.actual['light.tree'].state='unavailable'
  with self.assertRaises(ValueError):await self.engine.manual('light.tree',True)
  del self.actual['light.tree']
  with self.assertRaises(ValueError):await self.engine.manual('light.tree',True)
  self.assertFalse(self.calls)
 async def test_automatic_noop_does_not_invent_command(self):
  self.at(17);self.actual['light.tree'].state='on';await self.engine.enable(True)
  self.assertEqual(self.engine.status()['last_commands'],{})

class TileSocketTests(unittest.IsolatedAsyncioTestCase):
 asyncSetUp=configuration_tests.ConfigurationTests.asyncSetUp
 async def test_command_result_and_error(self):
  self.runtime['engine']=SimpleNamespace(manual=AsyncMock(return_value={'last_commands':{}}))
  await self.env['ws_light'](self.hass,self.conn,{'id':1,'entity_id':'light.tree','on':False})
  self.runtime['engine'].manual.assert_awaited_once_with('light.tree',False)
  self.runtime['engine'].manual.side_effect=ValueError('not a participant')
  await self.env['ws_light'](self.hass,self.conn,{'id':2,'entity_id':'light.other','on':True})
  self.assertEqual(self.errors[-1][1],'command_failed')

class TileCoverTests(unittest.IsolatedAsyncioTestCase):
 asyncSetUp=cover_tests.CoverTests.asyncSetUp
 request=cover_tests.CoverTests.request
 async def test_assumed_on_holds_despite_reported_off_and_tile_off_releases(self):
  self.config['devices'][0]['no_feedback']=True
  self.states['light.tree']=state('off')
  await self.engine.manual('light.tree',True);self.calls.clear()
  await self.request();self.assertIn('cover.window',self.coord.pending);self.assertFalse(self.calls)
  await self.engine.manual('light.tree',False)
  self.assertEqual([x[1] for x in self.calls],['turn_off','close_cover'])
  self.assertFalse(self.coord.pending)
