# Praman P2P & Validator Staking Assurance

Commercial Use Cases #45-#49: Validator Slashing & Performance Assurance, P2P Merchant Escrow Risk Gate, Stablecoin Settlement Finality Verification & Live Telegraph Escrow Signals.

## Key Capabilities
- **Validator & P2P Escrow Risk Engine (`/api/audit`)**: Checks live chain gas/slot health, validator uptime & slashing exposure, OFAC sanctions screening, and P2P counterparty risk.
- **Live Telegraph Escrow Integration (`/api/telegraph-receipts`)**: Routes real paid requests to Telegraph (`VALIDATOR_PERFORMANCE_VERIFY_GENERAL`, `SANCTIONS_SCREENING_MATCH_GENERAL`) and records signed receipts.

## Local Verification
```bash
npm test
npm start
```
