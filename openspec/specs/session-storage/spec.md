# session-storage Specification

## Purpose

Retain validated frames temporarily and make verified recovered files available for Web download.
## Requirements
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

### Requirement: Temporary and idempotent frame intake
The server SHALL validate frame headers and CRC32, temporarily retain bytes by session and number during the same server run, and accept identical retries without incrementing progress.

#### Scenario: Duplicate and conflicting frames
- **WHEN** a stored frame is submitted again during the same server run
- **THEN** identical bytes preserve the count and conflicting bytes are rejected

### Requirement: Versioned frame intake
The receiver SHALL accept protocol v1 and v2, validate each format's frame sizes and refuse mixed protocol versions within a session.

#### Scenario: Resume QR frames from an older sender
- **WHEN** a valid v1 frame is sent to a receiver that supports v2
- **THEN** it is accepted for the v1 session, including sessions created before frame version metadata was stored

#### Scenario: Receive conflicting protocol versions
- **WHEN** a different frame version is sent to an existing session with the same identifier and metadata
- **THEN** the receiver rejects the conflicting frame and preserves the existing data
