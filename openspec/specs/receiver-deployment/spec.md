# receiver-deployment Specification

## Purpose

Run the temporary receiver with Docker Compose and optionally serve it through Cloudflare Tunnel.
## Requirements
### Requirement: Container deployment with volatile storage
The receiver SHALL run as a non-root Docker Compose service with a read-only root filesystem, a tmpfs for session data, and container swap disabled.

#### Scenario: Receiver container restarts
- **WHEN** the receiver container containing a partially received or restored session is restarted
- **THEN** the application starts with an empty session list

### Requirement: Optional Cloudflare Tunnel connector
The project SHALL provide a Cloudflared Compose service that reads a tunnel token from a secret and can connect to the receiver on the Compose network.

#### Scenario: Start the tunnel profile
- **WHEN** an operator configures a named tunnel with the supplied connector and the receiver service URL
- **THEN** Cloudflared can forward HTTPS requests to the receiver without publishing the receiver port on the host

### Requirement: Default local Compose startup
The project SHALL start the receiver on a loopback-only host port with an unqualified docker compose up and provide a versioned environment template without credentials.

#### Scenario: Start a fresh checkout
- **WHEN** an operator runs docker compose up from a fresh checkout
- **THEN** the receiver starts on port 8787 on loopback using defaults that an untracked environment file can override

### Requirement: Dotenv-configured tunnel startup
The project SHALL support enabling the Cloudflared service from the existing connector token through Compose dotenv settings without requiring a profile flag at startup.

#### Scenario: Start a configured receiver and connector
- **WHEN** a connector token is present and the operator runs docker compose up -d with the supplied dotenv settings
- **THEN** Compose starts both the receiver and Cloudflared with the same token as a secret

#### Scenario: Start without a connector token
- **WHEN** the connector token is empty or unset and the operator runs docker compose up -d with the supplied dotenv settings
- **THEN** Compose starts the receiver without attempting to create a Cloudflared secret
