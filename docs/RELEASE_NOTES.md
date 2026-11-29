# v0.10.0 – Compact light tiles and clearer overview/actions

Overview now offers compact tiles for all configured Christmas lights and switches, with HA device icons and explicit On/Off controls. Green indicates On; red indicates Off, with text labels as well. Desktop cards show four or five tiles per row depending on available width. Missing/unavailable devices show a neutral state and disabled controls.

No-feedback participants show the last successfully handed-off automation/tile command as an assumed state, persisted across HA restarts. With no known command, their state remains unknown. A successful dispatch is not physical confirmation. Failed commands do not overwrite the last assumption.

Tile commands respect manual overrides until the next relevant schedule change. Disabled automatic participation is not enabled by manual control. No-feedback cover coordination uses the same command record to hold/release pending close requests. No new cover requests or opening commands are created.

Overview and Upcoming Actions share the structured green layout, individually listed action devices and expandable technical details. Includes #10 and #11; the larger glass/app redesign (#6) was discarded by the user.

Validated locally with 168 Python tests and six JavaScript regression programs, including no-feedback persistence, manual overrides, failure handling, pending-cover release and duplicate-click suppression. Browser walkthrough used simulated devices. Real-device acceptance is tracked separately.
