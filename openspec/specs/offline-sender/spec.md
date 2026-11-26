# offline-sender Specification

## Purpose
TBD - created by archiving change implement-qr-transfer. Update Purpose after archive.
## Requirements
### Requirement: Offline Ultra compression and byte transmission
The sender SHALL accept a single file by drop or selection, compress it automatically with 7-Zip Ultra and render versioned binary QR frames from a self-contained HTML document.

#### Scenario: Start from a local file
- **WHEN** an operator opens the built sender in Chrome or Edge offline and selects a valid file
- **THEN** it compresses the file and shows QR frame 1 and the total count without a network request

### Requirement: Manual frame navigation
The sender SHALL show the current frame and total, support arrow keys, allow clicking the QR to return one frame, and provide a one-based jump.

#### Scenario: Recover a missed frame
- **WHEN** the operator presses Right, clicks the QR, or enters a valid frame number
- **THEN** the view immediately shows the corresponding frame and its one-based number
