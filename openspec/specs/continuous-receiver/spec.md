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

### Requirement: Adaptive scan resolution and zoom
The receiver SHALL request a high-resolution rear camera and retry failed normal-resolution reads using more source pixels when available. It SHALL expose continuous scanning at zoom factors from 1× to 3×, using track zoom where available and a central digital crop otherwise. The square camera preview and the decoder SHALL cover the same area.

#### Scenario: Read dense detail lost to downscaling
- **WHEN** a dense QR cannot be read from the normal-size capture and more source pixels are available
- **THEN** the receiver retries at a higher resolution without requiring another gesture

#### Scenario: Zoom without device zoom support
- **WHEN** the operator increases the magnification on a camera that does not expose zoom
- **THEN** both preview and decoder use the corresponding central crop and scanning continues
