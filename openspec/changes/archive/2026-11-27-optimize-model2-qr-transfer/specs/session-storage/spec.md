## ADDED Requirements

### Requirement: Versioned frame intake
The receiver SHALL accept protocol v1 and v2, validate each format's frame sizes and refuse mixed protocol versions within a session.

#### Scenario: Resume QR frames from an older sender
- **WHEN** a valid v1 frame is sent to a receiver that supports v2
- **THEN** it is accepted for the v1 session, including sessions created before frame version metadata was stored

#### Scenario: Receive conflicting protocol versions
- **WHEN** a different frame version is sent to an existing session with the same identifier and metadata
- **THEN** the receiver rejects the conflicting frame and preserves the existing data
