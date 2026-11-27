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
