# Tabline

Split expenses with friends, then settle up in one slide with USDC on Base.

Tabline is a Splitwise-style iOS app with crypto settlement. Everyone signs in with Privy and gets an
embedded, non-custodial wallet. Balances live off-chain; settling up is a direct wallet-to-wallet
USDC transfer that the server verifies on-chain. Tabline never holds anyone's money.

## What's in v1

- **Sign in** with email code or Apple. A wallet is created on first login.
- **Groups** with invite links. Invitees see a preview and have to tap Join.
- **Expenses** split equally, by exact amounts, by percentages or by shares.
- **Balances** per group and overall, with debt simplification ("2 payments, not 7").
- **Settle up**: slide to pay, Face ID, USDC sent on Base. Gas is sponsored through Privy when
  enabled, with a fallback to a normal wallet-paid send.

Not in v1 (on purpose): shared vaults or smart contracts, cards, receipt scanning, spending rules.

## Repo layout

| Path | What |
| --- | --- |
| `packages/core` | Money, split rounding, balances and debt simplification. Pure TypeScript, unit tested. |
| `apps/api` | Hono + Drizzle + Postgres API. Verifies Privy tokens and USDC transfers. |
| `apps/mobile` | Expo (SDK 58) app with Expo Router, in the "Glass" theme. |

## Setup

### 1. Privy dashboard

1. Create an app at [dashboard.privy.io](https://dashboard.privy.io).
2. Login methods: turn on **Email** and **Apple**.
3. Embedded wallets: Ethereum on, created for users without wallets.
4. Under **Clients**, add an iOS client with bundle ID `app.tabline` and URL scheme `tabline`. Copy the client ID.
5. Gas sponsorship (recommended): turn it on for **Base** / **Base Sepolia** so people only ever need USDC.
6. Copy the app ID, app secret and verification key.

### 2. API

```sh
npm install
cp apps/api/.env.example apps/api/.env   # fill in DATABASE_URL and Privy values
npm run db:migrate -w @tabline/api
npm run api                               # http://localhost:8787
```

### 3. App

The app uses native modules (Privy, Face ID, Liquid Glass), so it needs a development build, not Expo Go.

```sh
cp apps/mobile/.env.example apps/mobile/.env   # Privy app ID + client ID, API URL
cd apps/mobile
npx expo run:ios                               # or: npx eas-cli@latest build --profile development
```

Use `CHAIN=base-sepolia` / `EXPO_PUBLIC_CHAIN=base-sepolia` while testing (test USDC from
[faucet.circle.com](https://faucet.circle.com)), then switch both to `base` for real money.

## Tests

```sh
npm test            # core split and balance math
npm run typecheck   # all workspaces
```

## How settling works

1. The group screen shows the simplified plan. Tapping **Pay** opens the settle screen for that payment.
2. After Face ID, the app sends `USDC.transfer(recipient, amount)` from the user's Privy wallet.
3. The app posts the transaction hash to `POST /groups/:id/settlements`.
4. The API reads the receipt on Base and checks the USDC `Transfer` log matches payer, recipient and
   amount exactly. Only confirmed settlements move balances. Each transaction hash can be used once.
5. Wallet addresses are only accepted from `PUT /me` after the API confirms with Privy that the
   wallet belongs to the signed-in user.
