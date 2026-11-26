# operator-interface Specification

## Purpose

Keep transfer controls and current state immediately visible on browser work screens.
## Requirements
### Requirement: Operational controls have visual priority
The browser screens SHALL prioritize operation controls and live state, with compact page navigation and without introductory headings or prose above the work area.

#### Scenario: View the operator screens on a desktop or phone
- **WHEN** the sender, receiver or session manager is opened
- **THEN** the work area starts near the navigation and provides short control names, relevant progress or storage context, and accessible page titles

### Requirement: Home Screen icon for the receiver site
The receiver site SHALL advertise the QRTP icon as an Apple touch icon on the receive and session management pages.

#### Scenario: Add the QRTP site to an iPhone Home Screen
- **WHEN** Safari locates the touch icon declared by either page for a Home Screen item
- **THEN** the same origin serves an opaque 180-by-180 PNG with the QRTP mark
