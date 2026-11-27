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
The sender SHALL default to automatic QR Code Model 2 version selection and offer a fixed version from 5 to 40. It SHALL use one Byte Mode segment at error correction level M per symbol, partition into the fewest symbols for the selected capacity, and balance the fragment lengths within one byte. In automatic mode, it SHALL choose the smallest fitting symbol version for each frame. Changing the selection after compression SHALL create a new session using the existing archive.

#### Scenario: Encode a single-frame transfer in automatic mode
- **WHEN** the archive and its header fit in one symbol at error correction level M
- **THEN** the sender makes one symbol using the smallest version big enough for its frame

#### Scenario: Encode a multi-frame transfer at a capacity boundary
- **WHEN** the archive is one byte larger than the payload capacity of version 40 and the sender uses automatic mode
- **THEN** the sender makes two symbols and their payload lengths differ by at most one byte

#### Scenario: Use a fixed version
- **WHEN** the operator selects a fixed QR version compatible with the size and frame count limits
- **THEN** the sender starts a new session and renders every frame at that exact version

### Requirement: Timed frame navigation
The offline sender SHALL offer an on/off control for automatic forward navigation and an interval in whole milliseconds from 250 to 60,000, defaulting to 1,000. Automatic navigation and repeat SHALL start off. Automatic navigation SHALL advance after each full interval while the page is visible. At the last frame it SHALL stop if repeat is off, or display the last frame for a full interval before returning to the first if repeat is on. It SHALL turn off on manual navigation, jump number entry, or loading another file or version.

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
- **THEN** the sender stops or repeats from the first frame according to the repeat setting

### Requirement: Fullscreen QR display
The offline sender SHALL allow enlarging the current QR, its quiet zone and navigation controls into fullscreen, or into the browser viewport if native fullscreen is unavailable.

#### Scenario: Enlarge a high-density symbol
- **WHEN** the operator activates fullscreen while a QR frame is visible
- **THEN** the same symbol and its position are shown and manual and timed navigation remain usable
