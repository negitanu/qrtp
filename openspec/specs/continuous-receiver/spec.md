# continuous-receiver Specification

## Purpose

Capture QR frames continuously in the browser and resume an in-progress transfer during the same receiver run.

## Requirements
### Requirement: Continuous binary scanning
The receiver SHALL start the camera on user action and continuously read QR binary data on HTTPS with no additional scan gestures.

#### Scenario: Detect and acknowledge a frame
- **WHEN** a valid frame from the active session enters the finder
- **THEN** the receiver posts its original bytes and signals each newly detected frame visually

### Requirement: Recovery and completion
The receiver SHALL track server-accepted frames, display missing frame numbers, ignore duplicates, and trigger restoration once the server has all frames.

#### Scenario: Resume out-of-order scans during the same server run
- **WHEN** the next scan belongs to a session held by the running receiver after reopening the page
- **THEN** the receiver reloads the retained frame positions and restores automatically once every position is present
