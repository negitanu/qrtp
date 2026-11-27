# offline-sender Specification

## Purpose

Compress files offline and transfer them as capacity-optimized QR Code Model 2 symbols.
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

### Requirement: Capacity-optimized Model 2 symbols
The sender SHALL partition the compressed archive into the fewest QR Code Model 2 symbols supported by a single Byte Mode segment at error correction level M. It SHALL minimize the largest frame payload for that count and choose the smallest fitting symbol version in the range 1 through 40 for each frame.

#### Scenario: Encode a single-frame transfer
- **WHEN** the archive and its header fit in one symbol at error correction level M
- **THEN** the sender makes one symbol using the smallest version big enough for its frame

#### Scenario: Encode a multi-frame transfer at a capacity boundary
- **WHEN** the archive is one byte larger than the payload capacity of version 40
- **THEN** the sender makes two symbols and their payload lengths differ by at most one byte

### Requirement: Timed frame navigation
The offline sender SHALL offer an on/off control for automatic forward navigation and an interval in whole milliseconds from 250 to 60,000, defaulting to 1,000. Automatic navigation SHALL start off and advance one frame after each full interval while the sender is visible. It SHALL stop at the last frame without looping, and SHALL turn off on manual navigation, jump number entry, or loading another file.

#### Scenario: Enable automatic navigation
- **WHEN** the operator enables automatic navigation while a frame with a successor is visible
- **THEN** the sender keeps the current frame visible for the configured interval before showing the next frame

#### Scenario: Change the interval during automatic navigation
- **WHEN** the operator enters a valid interval while automatic navigation is enabled
- **THEN** the sender waits the newly entered interval from that change before advancing

#### Scenario: Stop to recover a missed frame
- **WHEN** the operator turns the feature off or navigates to another frame manually
- **THEN** the sender stays on the current or manually selected frame until explicitly advanced again

#### Scenario: Reach the final frame
- **WHEN** automatic navigation displays the last frame
- **THEN** the sender leaves that frame displayed and turns the feature off
