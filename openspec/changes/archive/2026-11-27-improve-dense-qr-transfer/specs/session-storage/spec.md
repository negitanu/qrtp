## MODIFIED Requirements

### Requirement: Versioned frame intake
The receiver SHALL accept protocol v1, v2 and v3, validate frame sizes according to the format, and refuse mixed protocol versions or mixed fixed QR versions within a session.

#### Scenario: Resume QR frames from an older sender
- **WHEN** a valid v1 or v2 frame is sent to a receiver that supports v3
- **THEN** it is accepted for the session, including sessions created before the corresponding version metadata was stored

#### Scenario: Receive conflicting versions
- **WHEN** an otherwise valid frame uses a different protocol version or fixed QR version than previously received for that session
- **THEN** the receiver rejects the conflicting frame and preserves the existing data
