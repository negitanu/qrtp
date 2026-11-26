## ADDED Requirements

### Requirement: Temporary and idempotent frame intake
The server SHALL validate frame headers and CRC32, temporarily retain bytes by session and number during the same server run, and accept identical retries without incrementing progress.

#### Scenario: Duplicate and conflicting frames
- **WHEN** a stored frame is submitted again during the same server run
- **THEN** identical bytes preserve the count and conflicting bytes are rejected

## MODIFIED Requirements

### Requirement: Verified file restoration
The server SHALL combine complete archives in numeric order, verify the complete SHA-256 and length, restore via 7-Zip, and list downloadable files with their names, sizes, and save times during the same server run.

#### Scenario: Restore an intact transfer
- **WHEN** restoration is requested with all frames present and valid
- **THEN** the original file bytes become available as an attachment through the same-origin Web download form and subsequent restore requests return the same metadata

#### Scenario: Archive integrity failure
- **WHEN** the reassembled archive does not match the declared SHA-256
- **THEN** no download is published

#### Scenario: A direct download URL is opened
- **WHEN** a client uses GET or HEAD on the download path
- **THEN** the server returns no bytes from the recovered file

## REMOVED Requirements

### Requirement: Durable and idempotent frame intake
**Reason**: Receiving data is limited to a single server run.
**Migration**: The temporary frame intake requirement preserves CRC32 validation and duplicate handling.
