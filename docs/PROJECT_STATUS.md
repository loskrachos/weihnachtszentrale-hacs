# Project status and documentation policy

Updated: 2026-11-24. GitHub is the maintained source for project documentation, implementation decisions, issues, releases and validation evidence. The previous external planning notes are a historical archive and will no longer be updated. The old private repository is historical; maintain releases only in this public repository.

## Current release

[v0.10.1](https://github.com/loskrachos/weihnachtszentrale-hacs/releases/tag/v0.10.1) includes the household permissions and direct mode buttons described below. The release also provides backend lighting schedules, reduced/full seasons, opt-in turn-on properties, optional evening cover coordination and structured configuration with Times / Devices subpages. Updates use Home Assistant Marketplace; the bundled frontend resource is migrated automatically in storage mode.

## Validation evidence

Keep these evidence levels distinct in future changes:

- Automated tests: v0.9.3 passed 160 Python tests and four JavaScript regression programs using simulated HA/DOM interfaces. These do not prove physical actuator behavior.
- Browser checks: the field-selection workflow was exercised with simulated devices; the installed HA frontend was checked for the two configuration pages, preserved settings and the new checkbox selector.
- Confirmed live operation: a user confirmed scheduled lighting on/off, manual light override/pause behavior in the documented cases, and the regular evening cover sequence: both routed covers stayed open while the lights were on and closed after lights-off. Marketplace upgrades through v0.9.3 and configuration preservation were checked on the development installation.
- Still unconfirmed on real hardware: deliberate manual cover movement during a pending hold, intermediate cover targets, and actual application of newly configured effects. New v0.9.3 field/value saves have automated coverage but await user acceptance on real HA.

These observations concern the development installation; they are not a universal compatibility or safety guarantee.

## Work tracking

- [#1: Label-based device filtering](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/1) — open.
- [#2: Per-device turn-on behavior](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/2) — native light properties delivered; real effect acceptance and separate scene/script/select actions remain open.
- [#3: Preserve deferred cover targets after manual movement](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/3) — implementation completed in v0.7.2; see validation limits above.
- [#4: Structured configuration and field selection](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/4) — delivered in v0.9.3; visual/user acceptance remains separate from implementation checks.
- [#5: Automatic sidebar panel and seasonal visibility](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/5) — open.
- [#6: Modern glass-inspired Christmas app redesign](https://github.com/loskrachos/weihnachtszentrale-hacs/issues/6) — design backlog, not implemented.

Scheduled morning cover opening remains outside the integration.

## Where future changes belong

Use issues for feature requests, bugs, decisions and acceptance feedback. Keep installation, behavior and limitations in the relevant files under docs/. Record release-specific changes in release notes and immutable GitHub releases. Include test commands/results and distinguish automated, browser and user-confirmed physical checks. Link related issues instead of duplicating a second project diary.

Keep credentials, HA storage files, backups, private device IDs and personal automation configurations out of public issues and documentation. Local backups and private operational notes may remain local; do not synchronize them to a second release repository.

## v0.9.3 label-filter implementation

Issue #1: optional add-device label filter, matching entity or associated-device labels. Existing participants and runtime configuration are unaffected. Browser-local preference, explicit registry refresh, fail-closed missing-label/error handling. Locally verified with 160 Python tests, five JS regression programs and a mocked browser fixture. Release/deployment verification is recorded in #1 separately. HA 2026.11.2 registry command contract checked against upstream source.

## v0.9.3 configuration layout refinement

Issue #9: independent Settings section for optional cover coordination; consistent bordered/background groups for time rules, preview and general settings; Christmas-green accents and focus indicators; aligned label controls with explicit reset. No engine changes. Local regression suite: 160 Python tests and five JS programs. Browser and deployment evidence is recorded separately in #9.

## v0.10.0 overview/actions and compact control tiles

User authorized publication on 2026-11-29. Includes the previous unreleased layout (#10) and light tiles (#11). Local validation: 168 Python tests and six JS regression programs; browser walkthrough with simulated devices confirmed explicit controls, red/green states and assumed-state labeling. No real device command was sent during local verification. Release/deployment evidence and physical acceptance are recorded in #10/#11. The app/glass makeover (#6) was discarded; label-filter live acceptance (#1) confirmed by the user. See LIGHT_TILES.md for behavior and limits.

## v0.10.1 household access

User approved the simple shared-household policy: only participant additions/removals require admin; other controls and existing settings are shared by authenticated users. Membership is enforced server-side, not only hidden in the UI. Mode buttons from #12 are included. 174 Python tests and six JS regression programs pass locally. Publication, installation and real-account acceptance evidence is tracked in #12/#13. See PERMISSIONS.md.

## v0.11.0 candidate: Party mode

The Overview provides the Party mode toggle. The backend persists the toggle, pending automatic switch-offs and routed cover-close requests. On release it processes the queued switch-offs, then the pending cover requests with their original targets and safety checks. Midnight, restart and a later scheduled on phase do not clear a queued switch-off. See [PARTY.md](PARTY.md) for the scope, safety-close exception and live acceptance steps. Verified with simulated HA and DOM only.
