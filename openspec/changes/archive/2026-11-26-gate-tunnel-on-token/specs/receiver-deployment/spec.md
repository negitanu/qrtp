## MODIFIED Requirements

### Requirement: Dotenv-configured tunnel startup
The project SHALL support enabling the Cloudflared service from the existing connector token through Compose dotenv settings without requiring a profile flag at startup.

#### Scenario: Start a configured receiver and connector
- **WHEN** a connector token is present and the operator runs docker compose up -d with the supplied dotenv settings
- **THEN** Compose starts both the receiver and Cloudflared with the same token as a secret

#### Scenario: Start without a connector token
- **WHEN** the connector token is empty or unset and the operator runs docker compose up -d with the supplied dotenv settings
- **THEN** Compose starts the receiver without attempting to create a Cloudflared secret
