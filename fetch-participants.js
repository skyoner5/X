import { fetchParticipants, parseTweetId } from '../../lib/x';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { tweetUrl, tasks, hostUsername } = req.body;
  if (!tweetUrl) return res.status(400).json({ error: 'Missing tweetUrl' });

  try {
    const tweetId = parseTweetId(tweetUrl);
    const data = await fetchParticipants(tweetId, tasks, hostUsername);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}
