# X Giveaway Picker

Pick fair, fraud-free winners from X (Twitter) giveaway posts.
Subscriptions are paid on-chain via **Solana** — no Stripe, no database, no backend auth.

## Pricing
| Plan    | Price  | Approx SOL | Discount |
|---------|--------|------------|----------|
| Monthly | $5/mo  | ~0.033 SOL | —        |
| Yearly  | $54/yr | ~0.36 SOL  | 10% off  |

SOL amount is calculated at live market price at checkout via CoinGecko.

---

## Quick Start

### 1. Install
```bash
npm install
```

### 2. Get X API Bearer Token
1. Visit https://developer.x.com/en/portal/dashboard
2. Sign in with your X account
3. Create a **Project** → **App** (Free tier is fine)
4. Set App permissions to **Read only**
5. Go to Keys & Tokens → copy your **Bearer Token**

### 3. Set up environment variables
```bash
cp .env.example .env.local
```
Edit `.env.local`:
```
X_BEARER_TOKEN=your_bearer_token_here
NEXT_PUBLIC_RECEIVER_WALLET=YourSolanaWalletPublicAddress
NEXT_PUBLIC_SOLANA_RPC=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
```

> Tip: Get a free higher-rate RPC from https://helius.dev

### 4. Run locally (devnet for testing)
Change `.env.local`:
```
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC=https://api.devnet.solana.com
```
Then:
```bash
npm run dev
```

### 5. Deploy to Vercel
```bash
npx vercel
```
Add all `.env.local` vars in Vercel → Settings → Environment Variables.

---

## How It Works

### Payment flow
1. User visits app → sees pricing page
2. User clicks "Connect wallet" → Phantom/Solflare opens
3. User selects a plan → SOL transfer sent to your wallet
4. API route verifies the transaction on-chain (checks recipient, amount, confirmation)
5. Subscription record saved to `localStorage` with expiry date
6. User gets full access until expiry

### Winner selection
1. User pastes their X giveaway post URL
2. App fetches **real** participants from X API:
   - Retweeters, Repliers, Likers, Quote tweeters, Followers
3. Each participant is **scored** by tasks completed
4. Only participants who completed **all required tasks** are eligible
5. From the eligible pool, picks randomly from the **highest scorers**
6. Past winners are stored and excluded from all future draws
7. Winner is shown with full task breakdown

---

## Task Verification
| Task         | X API Method Used                            |
|--------------|----------------------------------------------|
| Repost (RT)  | `GET /tweets/:id/retweeted_by`              |
| Reply        | `GET /tweets/search/recent?conversation_id` |
| Like         | `GET /tweets/:id/liking_users`              |
| Quote tweet  | `GET /tweets/:id/quote_tweets`              |
| Follow       | `GET /users/:id/followers`                  |

---

## X API Rate Limits (Free Tier)
- 500,000 tweet reads/month
- Replies search limited to last **7 days**
- Max 100 results per endpoint call

For giveaways with 1,000+ participants, upgrade to X API Basic ($100/mo).

---

## Security
- `X_BEARER_TOKEN` is **server-side only** — never exposed to the browser
- Payment verification happens server-side via Solana RPC
- `NEXT_PUBLIC_RECEIVER_WALLET` is public — this is safe (it's just your wallet address)
- No database required — subscriptions verified via on-chain transaction history
