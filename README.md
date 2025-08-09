# ReliefChain

A blockchain-powered peer-to-peer insurance platform for disaster relief, enabling communities to pool funds, automate payouts, and ensure transparency using decentralized smart contracts.

---

## Overview

ReliefChain is a decentralized insurance platform built on the Clarity smart contract language, designed to provide fast, transparent, and low-cost disaster relief insurance. It leverages blockchain to eliminate intermediaries, ensuring that funds reach affected individuals quickly and transparently. The platform consists of four main smart contracts that work together to manage insurance pools, verify claims, distribute payouts, and govern the ecosystem.

1. **PoolManager Contract** – Manages the creation, funding, and lifecycle of insurance pools.
2. **ClaimVerifier Contract** – Verifies disaster events using oracles and validates claims.
3. **PayoutDistributor Contract** – Automates payout distribution to eligible policyholders.
4. **GovernanceDAO Contract** – Enables token-based community governance for platform rules.

---

## Features

- **Community Insurance Pools**: Users contribute premiums to shared pools for disaster relief coverage.
- **Automated Payouts**: Smart contracts trigger payouts based on verified disaster events (e.g., floods, hurricanes).
- **Transparent Claims Process**: Immutable blockchain records ensure all claim decisions are auditable.
- **Decentralized Governance**: RELIEF token holders vote on pool parameters like premium rates and payout thresholds.
- **Oracle Integration**: Connects to external data sources (e.g., weather APIs) for disaster verification.
- **Low-Cost Model**: Eliminates intermediaries, reducing administrative costs by up to 30-50%.
- **Token Incentives**: Rewards users with RELIEF tokens for participation and governance contributions.

---

## Smart Contracts

### PoolManager Contract
- Manages creation and funding of insurance pools.
- Tracks user contributions and assigns proportional shares.
- Locks funds until payout events or pool expiration.
- **Key Functions**:
  - `join-pool (user principal, amount uint)`: Registers a user’s contribution to a pool.
  - `get-pool-balance ()`: Returns the total funds in the pool.
  - `close-pool ()`: Redistributes unclaimed funds at pool expiration.

### ClaimVerifier Contract
- Integrates with oracles to verify disaster events (e.g., Chainlink for weather data).
- Validates claims based on predefined conditions (e.g., location, disaster severity).
- Triggers payout process upon verification.
- **Key Functions**:
  - `verify-claim (event-id (string-ascii 32), user principal)`: Checks if a claim is valid.
  - `fetch-oracle-data (request-id (string-ascii 32))`: Retrieves disaster data.
  - `set-claim-conditions (severity-threshold uint)`: Defines disaster criteria.

### PayoutDistributor Contract
- Calculates and distributes payouts to verified claimants.
- Transfers funds in stablecoins (e.g., USDC) to user wallets.
- Records all payouts on-chain for transparency.
- **Key Functions**:
  - `distribute-payout (claimants (list 100 principal), amounts (list 100 uint))`: Sends payouts to claimants.
  - `calculate-payout (user principal, loss uint)`: Computes payout based on loss and pool share.
  - `refund-excess ()`: Returns excess funds to contributors.

### GovernanceDAO Contract
- Facilitates decentralized governance via RELIEF token-weighted voting.
- Manages proposals for pool parameters (e.g., premium rates, payout thresholds).
- Ensures only verified policyholders can vote.
- **Key Functions**:
  - `create-proposal (proposal (string-ascii 256), new-value uint)`: Submits a governance proposal.
  - `vote-proposal (proposal-id uint, support bool)`: Records a user’s vote.
  - `execute-proposal (proposal-id uint)`: Implements approved changes.

---

## Installation

1. Install [Clarinet CLI](https://docs.hiro.so/clarinet/getting-started).
2. Clone this repository:
   ```bash
   git clone https://github.com/yourusername/reliefchain.git
   ```
3. Run tests:
    ```bash
    clarinet test
    ```
4. Deploy contracts:
    ```bash
    clarinet deploy
    ```

## Usage

Each smart contract is designed to operate independently but integrates seamlessly to create a complete P2P insurance ecosystem. Refer to individual contract documentation for detailed function calls, parameters, and usage examples.

- **Joining a Pool**: Users call `join-pool` on the PoolManager Contract to contribute premiums.
- **Submitting Claims**: Users submit claims to the ClaimVerifier Contract, which validates them using oracle data.
- **Receiving Payouts**: The PayoutDistributor Contract automatically sends funds to verified claimants.
- **Governance**: RELIEF token holders propose and vote on platform rules via the GovernanceDAO Contract.

## License

MIT License