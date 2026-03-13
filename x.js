const BASE = 'https://api.twitter.com/2';

async function xFetch(path, params = {}) {
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${process.env.X_BEARER_TOKEN}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`X API ${res.status}: ${body}`);
  }
  return res.json();
}

export function parseTweetId(input) {
  const m = input.match(/status\/(\d+)/);
  return m ? m[1] : input.trim();
}

export async function getTweetAuthor(tweetId) {
  const data = await xFetch(`/tweets/${tweetId}`, {
    expansions: 'author_id',
    'user.fields': 'username',
  });
  return data.includes?.users?.[0] || null;
}

async function getRetweeters(tweetId) {
  try {
    const d = await xFetch(`/tweets/${tweetId}/retweeted_by`, {
      max_results: 100, 'user.fields': 'username,name',
    });
    return d.data || [];
  } catch { return []; }
}

async function getRepliers(tweetId) {
  try {
    const d = await xFetch('/tweets/search/recent', {
      query: `conversation_id:${tweetId} is:reply`,
      max_results: 100,
      expansions: 'author_id',
      'user.fields': 'username,name',
      'tweet.fields': 'author_id',
    });
    const users = {};
    (d.includes?.users || []).forEach(u => { users[u.id] = u; });
    return (d.data || []).map(t => users[t.author_id]).filter(Boolean);
  } catch { return []; }
}

async function getLikers(tweetId) {
  try {
    const d = await xFetch(`/tweets/${tweetId}/liking_users`, {
      max_results: 100, 'user.fields': 'username,name',
    });
    return d.data || [];
  } catch { return []; }
}

async function getQuoters(tweetId) {
  try {
    const d = await xFetch(`/tweets/${tweetId}/quote_tweets`, {
      max_results: 100,
      expansions: 'author_id',
      'user.fields': 'username,name',
    });
    const users = {};
    (d.includes?.users || []).forEach(u => { users[u.id] = u; });
    return (d.data || []).map(t => users[t.author_id]).filter(Boolean);
  } catch { return []; }
}

async function getFollowers(accountUsername) {
  try {
    // Lookup user ID first
    const u = await xFetch(`/users/by/username/${accountUsername}`, {});
    const userId = u.data?.id;
    if (!userId) return [];
    const d = await xFetch(`/users/${userId}/followers`, {
      max_results: 1000, 'user.fields': 'username,name',
    });
    return d.data || [];
  } catch { return []; }
}

export async function fetchParticipants(tweetId, tasks, hostUsername) {
  const [retweeters, repliers, likers, quoters, followers] = await Promise.all([
    tasks.retweet  ? getRetweeters(tweetId) : Promise.resolve([]),
    tasks.reply    ? getRepliers(tweetId)   : Promise.resolve([]),
    tasks.like     ? getLikers(tweetId)     : Promise.resolve([]),
    tasks.quote    ? getQuoters(tweetId)    : Promise.resolve([]),
    tasks.follow && hostUsername ? getFollowers(hostUsername) : Promise.resolve([]),
  ]);

  const followerSet = new Set(followers.map(u => u.username?.toLowerCase()));

  const map = {};
  const add = (users, key) => {
    users.forEach(u => {
      if (!u?.username) return;
      const handle = u.username.toLowerCase();
      if (!map[handle]) map[handle] = { username: u.username, name: u.name || u.username, tasks: {}, score: 0 };
      map[handle].tasks[key] = true;
    });
  };

  if (tasks.retweet) add(retweeters, 'retweet');
  if (tasks.reply)   add(repliers,   'reply');
  if (tasks.like)    add(likers,     'like');
  if (tasks.quote)   add(quoters,    'quote');

  // Score each user
  const requiredKeys = Object.entries(tasks).filter(([, v]) => v).map(([k]) => k);

  Object.values(map).forEach(p => {
    if (tasks.follow) p.tasks.follow = followerSet.has(p.username.toLowerCase());
    p.score = requiredKeys.filter(k => p.tasks[k]).length;
    p.fulfilled = requiredKeys.every(k => p.tasks[k]);
  });

  const all = Object.values(map).sort((a, b) => b.score - a.score);
  const eligible = all.filter(p => p.fulfilled);

  return { all, eligible, total: all.length, eligibleCount: eligible.length };
}
