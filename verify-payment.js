import { verifyPaymentTx, buildSubscription, usdToLamports, PLANS } from '../../lib/solana';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { signature, plan, solPrice } = req.body;
  if (!signature || !plan || !solPrice) return res.status(400).json({ error: 'Missing fields' });
  if (!PLANS[plan]) return res.status(400).json({ error: 'Invalid plan' });

  const expectedLamports = usdToLamports(PLANS[plan].usd, solPrice);

  try {
    const result = await verifyPaymentTx(signature, expectedLamports);
    if (!result.valid) return res.status(402).json({ error: result.reason });

    const subscription = buildSubscription(plan, signature, result.sender);
    res.json({ subscription });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
