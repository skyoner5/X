import { Connection, PublicKey, LAMPORTS_PER_SOL, SystemProgram, Transaction } from '@solana/web3.js';

export const MONTHLY_USD = Number(process.env.NEXT_PUBLIC_MONTHLY_USD || 5);
export const YEARLY_USD  = Number(process.env.NEXT_PUBLIC_YEARLY_USD  || 54);

export const PLANS = {
  monthly: { label: 'Monthly', usd: MONTHLY_USD, days: 31,  originalUsd: 5  },
  yearly:  { label: 'Yearly',  usd: YEARLY_USD,  days: 366, originalUsd: 60, discount: '10% off' },
};

export function getConnection() {
  return new Connection(
    process.env.NEXT_PUBLIC_SOLANA_RPC || 'https://api.mainnet-beta.solana.com',
    'confirmed'
  );
}

// Fetch live SOL/USD price from CoinGecko (client-side)
export async function getSolPrice() {
  try {
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
    const data = await res.json();
    return data.solana.usd;
  } catch {
    return 150; // fallback price
  }
}

// Convert USD to lamports
export function usdToLamports(usd, solPrice) {
  const sol = usd / solPrice;
  return Math.round(sol * LAMPORTS_PER_SOL);
}

// Build a SOL payment transaction
export async function buildPaymentTx(fromPubkey, lamports) {
  const connection = getConnection();
  const receiver = new PublicKey(process.env.NEXT_PUBLIC_RECEIVER_WALLET);
  const { blockhash } = await connection.getLatestBlockhash();

  const tx = new Transaction({
    recentBlockhash: blockhash,
    feePayer: fromPubkey,
  });

  tx.add(SystemProgram.transfer({
    fromPubkey,
    toPubkey: receiver,
    lamports,
  }));

  return tx;
}

// Verify a transaction signature on-chain and return metadata
export async function verifyPaymentTx(signature, expectedLamports, tolerance = 0.02) {
  const connection = getConnection();
  const tx = await connection.getParsedTransaction(signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
  if (!tx || tx.meta?.err) return { valid: false, reason: 'Transaction failed or not found' };

  const receiver = process.env.NEXT_PUBLIC_RECEIVER_WALLET;
  const instructions = tx.transaction.message.instructions;

  for (const ix of instructions) {
    if (
      ix.parsed?.type === 'transfer' &&
      ix.parsed.info.destination === receiver
    ) {
      const paid = ix.parsed.info.lamports;
      const minAccepted = Math.round(expectedLamports * (1 - tolerance));
      if (paid >= minAccepted) {
        return {
          valid: true,
          lamports: paid,
          sender: ix.parsed.info.source,
          blockTime: tx.blockTime,
        };
      } else {
        return { valid: false, reason: `Underpaid: got ${paid}, expected ~${expectedLamports}` };
      }
    }
  }

  return { valid: false, reason: 'No matching transfer found in transaction' };
}

// Check if a stored subscription is still active
export function isSubscriptionActive(sub) {
  if (!sub?.expiresAt) return false;
  return Date.now() < sub.expiresAt;
}

// Build subscription record after successful payment
export function buildSubscription(plan, txSignature, senderWallet) {
  const now = Date.now();
  const days = PLANS[plan].days;
  return {
    plan,
    txSignature,
    senderWallet,
    activatedAt: now,
    expiresAt: now + days * 24 * 60 * 60 * 1000,
  };
}
