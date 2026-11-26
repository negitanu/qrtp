## ADDED Requirements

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
