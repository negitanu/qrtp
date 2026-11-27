## ADDED Requirements

### Requirement: Adaptive scan resolution and zoom
The receiver SHALL request a high-resolution rear camera and retry failed normal-resolution reads using more source pixels when available. It SHALL expose continuous scanning at zoom factors from 1× to 3×, using track zoom where available and a central digital crop otherwise. The square camera preview and the decoder SHALL cover the same area.

#### Scenario: Read dense detail lost to downscaling
- **WHEN** a dense QR cannot be read from the normal-size capture and more source pixels are available
- **THEN** the receiver retries at a higher resolution without requiring another gesture

#### Scenario: Zoom without device zoom support
- **WHEN** the operator increases the magnification on a camera that does not expose zoom
- **THEN** both preview and decoder use the corresponding central crop and scanning continues
