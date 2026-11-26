## ADDED Requirements

### Requirement: Dotenv-configured tunnel startup
The project SHALL support enabling the Cloudflared service through Compose dotenv settings without requiring a profile flag at startup.

#### Scenario: Start a configured receiver and connector
- **WHEN** an operator sets the tunnel profile and a connector token in the untracked dotenv file and runs docker compose up -d
- **THEN** Compose starts both the receiver and Cloudflared with the configured token secret
