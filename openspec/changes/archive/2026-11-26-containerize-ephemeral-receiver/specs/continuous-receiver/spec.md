## MODIFIED Requirements

### Requirement: Recovery and completion
The receiver SHALL track server-accepted frames, display missing frame numbers, ignore duplicates, and trigger restoration once the server has all frames.

#### Scenario: Resume out-of-order scans during the same server run
- **WHEN** the next scan belongs to a session held by the running receiver after reopening the page
- **THEN** the receiver reloads the retained frame positions and restores automatically once every position is present
