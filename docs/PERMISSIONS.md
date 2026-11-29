# Household permissions

Starting with v0.10.1, Christmas Central is available to all authenticated HA users. Users may view status/actions, switch configured lights, change mode, enable/pause the automation and edit existing participant/time/cover settings. Pending cover requests can be cancelled. No HA account needs administrator status for these operations. This shared household policy intentionally grants these integration-level controls to signed-in users.

Only administrators may add, remove or replace Christmas-light participants. The UI hides those controls for non-admin users. The backend independently compares stable participant ID/entity-ID pairs under the configuration lock before saving, so a crafted or stale save cannot bypass the restriction. Renaming, reordering and editing existing participants do not change membership. Commands remain restricted to configured light/switch participants. Existing HA authentication and dashboard visibility still apply.

The Christmas mode uses direct buttons for Off, Reduced and Full operation; selecting a button remains a draft until **Modus speichern**. No additional roles or per-user configuration are introduced.
