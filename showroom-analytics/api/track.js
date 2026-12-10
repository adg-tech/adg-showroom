// Receives one event from a brand page and increments counters in Upstash Redis.
// Fire-and-forget: always returns 204 so a tracking failure never affects the page.

const REDIS_URL =
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.REDIS_REST_URL;
const REDIS_TOKEN =
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.REDIS_REST_TOKEN;

// 400 days, so a year of daily history survives
const DAY_TTL = 60 * 60 * 24 * 400;

function today() {
  // Fixed to US Eastern so "today" matches showroom hours, not UTC
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^a-zA-Z0-9 _\-().&]/g, '').trim().slice(0, max);
}

async function pipeline(commands) {
  if (!REDIS_URL || !REDIS_TOKEN) throw new Error('Redis env vars not set');
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
    if (!body || typeof body !== 'object') return res.status(204).end();

    const brand = clean(body.brand, 40);
    if (!brand) return res.status(204).end();

    const type = body.type === 'click' ? 'click' : 'view';
    const day = today();
    const cmds = [['SADD', 'brands', brand]];

    if (type === 'view') {
      cmds.push(['INCR', `v:${brand}:total`]);
      cmds.push(['INCR', `v:${brand}:${day}`]);
      cmds.push(['EXPIRE', `v:${brand}:${day}`, DAY_TTL]);
      cmds.push(['INCR', `v:_all:${day}`]);
      cmds.push(['EXPIRE', `v:_all:${day}`, DAY_TTL]);
    } else {
      const label = clean(body.label, 60) || 'Unlabeled';
      cmds.push(['HINCRBY', `c:${brand}`, label, 1]);
      cmds.push(['INCR', `c:${brand}:total`]);
    }

    await pipeline(cmds);
  } catch (err) {
    // Swallow everything — tracking must never surface an error to a visitor
    console.error('track error', err && err.message);
  }

  return res.status(204).end();
}
