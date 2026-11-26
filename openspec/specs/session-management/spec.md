# session-management Specification

## Purpose

Inspect, restore, and remove sessions from the Web management screen.

## Requirements
### Requirement: Session overview and details
The Web management screen SHALL show all active and restored sessions, their progress, status and update time, provide filtering and search, and show missing frame ranges and restoration errors in session details.

#### Scenario: Inspect a partial or failed transfer
- **WHEN** an operator opens session details for an incomplete or failed transfer
- **THEN** the screen identifies missing frames or the last restoration error and offers restoration of complete sessions

### Requirement: Session removal
The Web management screen SHALL allow individual session deletion after confirmation and remove the session and its files.

#### Scenario: A camera resends a deleted session
- **WHEN** an operator deletes a session and the camera later posts an old frame from that session
- **THEN** the server refuses the old frame for the life of the server process
