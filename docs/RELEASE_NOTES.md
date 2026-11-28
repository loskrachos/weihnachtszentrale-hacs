# v0.9.2 – Label filter for adding devices

The device configuration offers an optional Home Assistant label filter above the add-device picker. A matching label on either the entity or its associated HA device is sufficient. Without a filter, all supported light/switch entities remain available; existing participants are always shown and keep running regardless of labels. Already configured entities remain excluded from the picker.

The selected filter is a browser-local preference, separate from saved automation settings. Use **Labels aktualisieren** after changing labels in Home Assistant. Missing/deleted labels and registry read failures are shown explicitly; an active filter never silently expands to all entities. No registry labels are created or changed by the integration.

Resolves #1. Lighting schedules and cover coordination are unchanged.
