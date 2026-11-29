# Light tiles and overview layout

Overview contains responsive tiles for every configured participant. HA state icons respect entity-registry/state icon overrides; domain fallback is provided by ha-state-icon. Explicit On/Off buttons use a new authenticated-user websocket command restricted to configured light/switch participants. Missing/unavailable devices cannot be switched; busy controls suppress duplicate submissions and show errors.

Successful automation and tile dispatches persist the latest action/time/source in engine storage. No-feedback tiles display that action as assumed, never as physical confirmation; old phase records do not invent an assumed state. Reporting devices display the HA state. Explicit manual tile commands consume the current schedule phase under the engine lock, preserving the override until a relevant schedule change. Disabled participation remains disabled. Explicit automation reactivation still reapplies the plan.

No-feedback cover holds use the same last successfully dispatched command, so manual off releases waiting closes and assumed on holds them even with stale reports. External RF remote presses cannot be observed and are not inferred. Tile On uses configured turn-on properties; effect/color selection remains in Configuration.

Validation: 168 Python tests, six JS regression programs and syntax checks passed locally. Release authorized by the user on 2026-11-29. Release/deployment and physical acceptance are recorded separately in issues #10 and #11.

## Layout

Overview groups mode, automation and devices using the shared green borders/backgrounds. Device tiles use four columns from 1000px card width and five from 1250px, reducing to three/two/one on smaller cards. A small number of participants does not stretch to fill the full row. Upcoming Actions lists each device separately, with technical IDs/cover references in expandable details.
