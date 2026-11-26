## ADDED Requirements

### Requirement: Default local Compose startup
The project SHALL start the receiver on a loopback-only host port with an unqualified docker compose up and provide a versioned environment template without credentials.

#### Scenario: Start a fresh checkout
- **WHEN** an operator runs docker compose up from a fresh checkout
- **THEN** the receiver starts on port 8787 on loopback using defaults that an untracked environment file can override
