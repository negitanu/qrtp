## ADDED Requirements

### Requirement: Capacity-optimized Model 2 symbols
The sender SHALL partition the compressed archive into the fewest QR Code Model 2 symbols supported by a single Byte Mode segment at error correction level M. It SHALL minimize the largest frame payload for that count and choose the smallest fitting symbol version in the range 1 through 40 for each frame.

#### Scenario: Encode a single-frame transfer
- **WHEN** the archive and its header fit in one symbol at error correction level M
- **THEN** the sender makes one symbol using the smallest version big enough for its frame

#### Scenario: Encode a multi-frame transfer at a capacity boundary
- **WHEN** the archive is one byte larger than the payload capacity of version 40
- **THEN** the sender makes two symbols and their payload lengths differ by at most one byte
