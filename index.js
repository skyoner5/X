import { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Connection, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { getSolPrice, usdToLamports, PLANS, isSubscriptionActive } from '../lib/solana';

const SUB_KEY   = 'xpick_sub';
const WIN_KEY   = 'xpick_winners';

// ─── Utility ───────────────────────────────────────────────────
function useLocalStorage(key, fallback) {
  const [val, setVal] = useState(fallback);
  useEffect(() => {
    try { const s = localStorage.getItem(key); if (s) setVal(JSON.parse(s)); } catch {}
  }, [key]);
  const save = useCallback((v) => {
    setVal(v);
    try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  }, [key]);
  const clear = useCallback(() => {
    setVal(fallback);
    try { localStorage.removeItem(key); } catch {}
  }, [key, fallback]);
  return [val, save, clear];
}

// ─── Pricing ───────────────────────────────────────────────────
function PricingScreen({ onSubscribed }) {
  const { publicKey, sendTransaction, connected, connecting } = useWallet();
  const [solPrice, setSolPrice]   = useState(null);
  const [loading, setLoading]     = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => { getSolPrice().then(setSolPrice); }, []);

  const sol = (usd) => solPrice ? (usd / solPrice).toFixed(4) : '…';

  async function pay(plan) {
    if (!connected || !publicKey) return;
    setLoading(plan);
    setStatusMsg('Getting live SOL price…');
    try {
      const price = await getSolPrice();
      setSolPrice(price);
      const lamports = usdToLamports(PLANS[plan].usd, price);

      setStatusMsg('Building transaction…');
      const rpc = process.env.NEXT_PUBLIC_SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
      const connection = new Connection(rpc, 'confirmed');
      const receiver   = new PublicKey(process.env.NEXT_PUBLIC_RECEIVER_WALLET);
      const { blockhash } = await connection.getLatestBlockhash();

      const tx = new Transaction({ recentBlockhash: blockhash, feePayer: publicKey });
      tx.add(SystemProgram.transfer({ fromPubkey: publicKey, toPubkey: receiver, lamports }));

      setStatusMsg('Approve in your wallet…');
      const sig = await sendTransaction(tx, connection);

      setStatusMsg('Confirming on-chain…');
      await connection.confirmTransaction(sig, 'confirmed');

      setStatusMsg('Verifying payment…');
      const res  = await fetch('/api/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signature: sig, plan, solPrice: price }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment verification failed');

      localStorage.setItem(SUB_KEY, JSON.stringify(data.subscription));
      onSubscribed(data.subscription);
    } catch (err) {
      console.error(err);
      alert(err.message || 'Payment failed. Please try again.');
    } finally {
      setLoading(null);
      setStatusMsg('');
    }
  }

  const features = {
    monthly: ['Unlimited giveaways', 'Live X API data', 'Winner history'],
    yearly:  ['Unlimited giveaways', 'Live X API data', 'Winner history', 'Priority support'],
  };

  return (
    <div className="container" style={{ paddingTop: '4rem', paddingBottom: '4rem' }}>

      {/* Hero */}
      <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(153,69,255,.12)', border: '1px solid rgba(153,69,255,.25)', borderRadius: 20, padding: '4px 16px', marginBottom: '1.25rem' }}>
          <span style={{ width: 7, height: 7, background: '#14F195', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 6px #14F195' }}></span>
          <span style={{ fontSize: 12, color: '#c084fc', fontWeight: 500 }}>Powered by Solana</span>
        </div>
        <h1 style={{ fontSize: 38, fontWeight: 700, letterSpacing: '-.03em', lineHeight: 1.15, marginBottom: '.6rem' }}>
          X Giveaway Picker
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: 16, maxWidth: 400, margin: '0 auto 1.5rem' }}>
          Pick the most active, task-fulfilled participants from your X giveaway post — verified on-chain.
        </p>

        {/* Wallet connect button */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <WalletMultiButton style={{ fontSize: 14, height: 42, borderRadius: 10 }} />
        </div>
        {connected && publicKey && (
          <p style={{ fontSize: 12, color: 'var(--accent2)', marginTop: 10 }}>
            Connected: {publicKey.toBase58().slice(0,6)}…{publicKey.toBase58().slice(-4)}
          </p>
        )}
      </div>

      {/* Plans */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: '1.5rem' }}>

        {/* Monthly */}
        <div className="card">
          <div className="card-title">Monthly</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginBottom: 2 }}>
            $5<span style={{ fontSize: 15, fontWeight: 400, color: 'var(--muted)' }}>/mo</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: '1.1rem' }}>
            ≈ {sol(5)} SOL · billed monthly
          </div>
          {features.monthly.map(f => (
            <div key={f} style={{ display: 'flex', gap: 8, fontSize: 13, color: 'var(--muted)', marginBottom: 7 }}>
              <span style={{ color: 'var(--accent2)', fontWeight: 600, fontSize: 14 }}>✓</span>{f}
            </div>
          ))}
          <button
            className="btn btn-primary btn-block"
            style={{ marginTop: '1.1rem' }}
            disabled={!!loading || connecting}
            onClick={() => connected ? pay('monthly') : null}
          >
            {loading === 'monthly'
              ? <><div className="spinner"></div>{statusMsg || 'Processing…'}</>
              : connected ? 'Pay & get access' : 'Connect wallet first'}
          </button>
        </div>

        {/* Yearly */}
        <div className="card" style={{ border: '1px solid rgba(20,241,149,.35)', position: 'relative', overflow: 'visible' }}>
          <div style={{
            position: 'absolute', top: -13, left: '50%', transform: 'translateX(-50%)',
            background: '#14F195', color: '#0a0a0f', fontSize: 10, fontWeight: 700,
            padding: '3px 14px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '.05em',
          }}>
            SAVE 10%
          </div>
          <div className="card-title" style={{ marginTop: 10 }}>Yearly</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginBottom: 2 }}>
            $54<span style={{ fontSize: 15, fontWeight: 400, color: 'var(--muted)' }}>/yr</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: '1.1rem' }}>
            ≈ {sol(54)} SOL &nbsp;·&nbsp; <s style={{ opacity: .4 }}>$60</s> &nbsp;save $6
          </div>
          {features.yearly.map(f => (
            <div key={f} style={{ display: 'flex', gap: 8, fontSize: 13, color: 'var(--muted)', marginBottom: 7 }}>
              <span style={{ color: 'var(--accent2)', fontWeight: 600, fontSize: 14 }}>✓</span>{f}
            </div>
          ))}
          <button
            className="btn btn-success btn-block"
            style={{ marginTop: '1.1rem' }}
            disabled={!!loading || connecting}
            onClick={() => connected ? pay('yearly') : null}
          >
            {loading === 'yearly'
              ? <><div className="spinner"></div>{statusMsg || 'Processing…'}</>
              : connected ? 'Pay & get access' : 'Connect wallet first'}
          </button>
        </div>
      </div>

      <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
        Payments verified on-chain · SOL price fetched live · Works with Phantom & Solflare
      </p>
    </div>
  );
}

// ─── App ───────────────────────────────────────────────────────
const TASK_LABELS = {
  retweet: 'Repost (RT)',
  reply:   'Reply / comment',
  like:    'Like the post',
  quote:   'Quote tweet',
  follow:  'Follow account',
};

function AppScreen({ subscription, onLogout }) {
  const [tweetUrl, setTweetUrl]         = useState('');
  const [hostUsername, setHostUsername] = useState('');
  const [tasks, setTasks]               = useState({ retweet: true, reply: true, like: true, quote: false, follow: true });
  const [loading, setLoading]           = useState(false);
  const [participants, setParticipants] = useState(null);
  const [winner, setWinner]             = useState(null);
  const [error, setError]               = useState('');
  const [pastWinners, savePastWinners, clearPastWinners] = useLocalStorage(WIN_KEY, []);

  const daysLeft = Math.max(0, Math.ceil((subscription.expiresAt - Date.now()) / 86400000));
  const planLabel = subscription.plan === 'yearly' ? 'Yearly' : 'Monthly';

  async function fetchParticipants() {
    if (!tweetUrl.trim()) return;
    setLoading(true); setError(''); setParticipants(null); setWinner(null);
    try {
      const res  = await fetch('/api/fetch-participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tweetUrl: tweetUrl.trim(), tasks, hostUsername: hostUsername.replace('@', '').trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch participants');
      setParticipants(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function pickWinner() {
    if (!participants?.eligible?.length) return;
    const pool = participants.eligible.filter(p => !pastWinners.includes(p.username.toLowerCase()));
    if (!pool.length) {
      setError('No eligible participants left — everyone has already won, or try resetting the winner history.');
      return;
    }
    const maxScore = Math.max(...pool.map(p => p.score));
    const topTier  = pool.filter(p => p.score === maxScore);
    const picked   = topTier[Math.floor(Math.random() * topTier.length)];

    savePastWinners([...pastWinners, picked.username.toLowerCase()]);
    setWinner(picked);
    setParticipants(prev => ({
      ...prev,
      eligible: prev.eligible.filter(p => p.username.toLowerCase() !== picked.username.toLowerCase()),
    }));
    setError('');
  }

  function resetWinners() {
    if (!confirm('Reset all winner history? Everyone becomes eligible again.')) return;
    clearPastWinners();
    setWinner(null);
    setError('');
    if (participants) {
      setParticipants(prev => ({ ...prev, eligible: prev.all.filter(p => p.fulfilled) }));
    }
  }

  const eligibleCount = participants
    ? participants.eligible.filter(p => !pastWinners.includes(p.username.toLowerCase())).length
    : 0;

  return (
    <div className="container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-.02em' }}>X Giveaway Picker</h1>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
            {planLabel} plan
            <span style={{ margin: '0 6px', opacity: .3 }}>·</span>
            <span style={{ color: daysLeft < 7 ? 'var(--warn)' : 'var(--muted)' }}>{daysLeft} days remaining</span>
          </p>
        </div>
        <button className="btn" style={{ fontSize: 12, padding: '6px 14px' }} onClick={onLogout}>
          Sign out
        </button>
      </div>

      {/* Tasks */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">Required tasks to qualify</div>
        {Object.entries(TASK_LABELS).map(([k, label]) => (
          <div className="check-row" key={k}>
            <input
              type="checkbox" id={`task-${k}`} checked={tasks[k]}
              onChange={() => setTasks(t => ({ ...t, [k]: !t[k] }))}
            />
            <label htmlFor={`task-${k}`}>{label}</label>
          </div>
        ))}
      </div>

      {/* Post URL */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">Giveaway post</div>
        <input
          type="text"
          placeholder="Paste X post URL — https://x.com/user/status/123456789"
          value={tweetUrl}
          onChange={e => setTweetUrl(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && fetchParticipants()}
          style={{ marginBottom: tasks.follow ? 10 : 0 }}
        />
        {tasks.follow && (
          <input
            type="text"
            placeholder="Your X @username — needed to verify follows"
            value={hostUsername}
            onChange={e => setHostUsername(e.target.value)}
          />
        )}
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 12 }}
          disabled={loading || !tweetUrl.trim()}
          onClick={fetchParticipants}
        >
          {loading
            ? <><div className="spinner"></div>Fetching from X…</>
            : 'Fetch real participants'}
        </button>
      </div>

      {/* Error */}
      {error && <div className="alert alert-warn" style={{ marginBottom: 12 }}>{error}</div>}

      {/* Stats + list */}
      {participants && (
        <>
          <div className="stats-row">
            <div className="stat-card">
              <div className="stat-val">{participants.total}</div>
              <div className="stat-lbl">Total</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ color: 'var(--accent2)' }}>{eligibleCount}</div>
              <div className="stat-lbl">Available</div>
            </div>
            <div className="stat-card">
              <div className="stat-val" style={{ color: 'var(--muted)' }}>{pastWinners.length}</div>
              <div className="stat-lbl">Past winners</div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-title">All participants — sorted by activity</div>
            <div className="entry-list">
              {participants.all.map(p => {
                const alreadyWon = pastWinners.includes(p.username.toLowerCase());
                return (
                  <div className="entry-row" key={p.username}>
                    <div>
                      <span style={{ fontWeight: 500 }}>@{p.username}</span>
                      {p.name && p.name !== p.username && (
                        <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 6 }}>{p.name}</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{p.score} tasks</span>
                      {alreadyWon
                        ? <span className="tag tag-amber">past winner</span>
                        : p.fulfilled
                          ? <span className="tag tag-green">eligible</span>
                          : <span className="tag tag-red">incomplete</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <button
              className="btn btn-success"
              style={{ fontSize: 16, padding: '12px 48px', letterSpacing: '-.01em' }}
              onClick={pickWinner}
              disabled={eligibleCount === 0}
            >
              Pick winner
            </button>
            {eligibleCount === 0 && (
              <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
                No eligible participants left.{' '}
                <span style={{ color: 'var(--accent2)', cursor: 'pointer' }} onClick={resetWinners}>
                  Reset winner history
                </span>
              </p>
            )}
          </div>
        </>
      )}

      {/* Winner card */}
      {winner && (
        <div className="winner-glow" style={{ marginBottom: 16 }}>
          <p style={{ fontSize: 11, color: 'var(--accent2)', marginBottom: 8, opacity: .65, letterSpacing: '.08em', fontWeight: 600 }}>
            WINNER
          </p>
          <div className="winner-handle">@{winner.username}</div>
          {winner.name && winner.name !== winner.username && (
            <p style={{ fontSize: 14, color: 'var(--muted)', marginTop: 2 }}>{winner.name}</p>
          )}
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>
            {winner.score} tasks completed · top activity tier
          </p>

          {/* Task breakdown */}
          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginTop: 12 }}>
            {Object.entries(TASK_LABELS).map(([k, label]) =>
              tasks[k] ? (
                <span key={k} className={`tag ${winner.tasks[k] ? 'tag-green' : 'tag-red'}`}>
                  {winner.tasks[k] ? '✓' : '✗'} {label}
                </span>
              ) : null
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button className="btn" onClick={pickWinner} disabled={eligibleCount === 0}>
              Pick another
            </button>
            <button className="btn btn-danger" style={{ fontSize: 13 }} onClick={resetWinners}>
              Reset history
            </button>
          </div>
        </div>
      )}

      {/* Past winners list */}
      {pastWinners.length > 0 && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Past winners — excluded from future draws</span>
            <span
              style={{ color: 'var(--danger)', cursor: 'pointer', fontSize: 11 }}
              onClick={resetWinners}
            >
              Reset
            </span>
          </div>
          <div className="pill-wrap">
            {pastWinners.map(w => (
              <span key={w} className="pill">@{w}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Root ──────────────────────────────────────────────────────
export default function Home() {
  const [subscription, setSubscription] = useState(null);
  const [mounted, setMounted]           = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem(SUB_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (isSubscriptionActive(s)) setSubscription(s);
      }
    } catch {}
  }, []);

  function handleLogout() {
    try { localStorage.removeItem(SUB_KEY); } catch {}
    setSubscription(null);
  }

  if (!mounted) return null;

  return (
    <>
      <Head>
        <title>X Giveaway Picker</title>
        <meta name="description" content="Pick fair, verified giveaway winners from X — powered by Solana" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {subscription
        ? <AppScreen subscription={subscription} onLogout={handleLogout} />
        : <PricingScreen onSubscribed={setSubscription} />}
    </>
  );
}
