## ADDED Requirements

### Requirement: Timed frame navigation
The offline sender SHALL offer an on/off control for automatic forward navigation and an interval in whole milliseconds from 250 to 60,000, defaulting to 1,000. Automatic navigation SHALL start off and advance one frame after each full interval while the sender is visible. It SHALL stop at the last frame without looping, and SHALL turn off on manual navigation, jump number entry, or loading another file.

#### Scenario: Enable automatic navigation
- **WHEN** the operator enables automatic navigation while a frame with a successor is visible
- **THEN** the sender keeps the current frame visible for the configured interval before showing the next frame

#### Scenario: Change the interval during automatic navigation
- **WHEN** the operator enters a valid interval while automatic navigation is enabled
- **THEN** the sender waits the newly entered interval from that change before advancing

#### Scenario: Stop to recover a missed frame
- **WHEN** the operator turns the feature off or navigates to another frame manually
- **THEN** the sender stays on the current or manually selected frame until explicitly advanced again

#### Scenario: Reach the final frame
- **WHEN** automatic navigation displays the last frame
- **THEN** the sender leaves that frame displayed and turns the feature off
