## ADDED Requirements

### Requirement: Durable and idempotent frame intake
The server SHALL validate frame headers and CRC32, save bytes by session and number, and accept identical retries without incrementing progress.

#### Scenario: Duplicate and conflicting frames
- **WHEN** a stored frame is submitted again
- **THEN** identical bytes preserve the count and conflicting bytes are rejected

### Requirement: Verified file restoration
The server SHALL combine complete archives in numeric order, verify the complete SHA-256 and length, restore via 7-Zip, and list downloadable files with their names, sizes, and save times.

#### Scenario: Restore an intact transfer
- **WHEN** restoration is requested with all frames present and valid
- **THEN** the original file bytes are published and subsequent restore requests return the same result

#### Scenario: Archive integrity failure
- **WHEN** the reassembled archive does not match the declared SHA-256
- **THEN** no download is published
