# v0.11.0

- Partymodus in der Übersicht. Fällige automatische Licht-Aus-Befehle und angebundene Rollladen-Schließanforderungen bleiben über Mitternacht und einen Neustart vorgemerkt.
- Beim Beenden arbeitet die Zentrale die vorgemerkten Ausschaltungen vor den Schließfahrten ab. Schließziele und vorhandene Sicherheitsprüfungen gelten weiterhin.
- Native Zustandsentität für separate HA-Automationen. Details und Abnahmeschritte in docs/PARTY.md.

# v0.10.1 – Shared household access and mode buttons

All authenticated HA users can open and operate Christmas Central, including overview/actions, light tiles, mode/automation controls and existing configuration. Adding, removing or replacing light participants remains admin-only, enforced both in the UI and on the server under the save lock. No HA account permissions are changed.

The Christmas-mode dropdown is replaced by direct Off / Reduced / Full buttons. The selected mode is highlighted; unsaved selections are labeled and still require **Modus speichern**.

Addresses #12 and #13. Locally validated with 174 Python tests and six JavaScript programs, including non-admin membership bypass attempts, stale saves, permitted edits and UI visibility. Real non-admin account acceptance is tracked separately after installation.
