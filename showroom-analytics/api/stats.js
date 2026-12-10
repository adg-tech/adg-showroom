// Returns the whole dashboard payload. Requires the passcode.

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || process.env.REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || process.env.REDIS_REST_TOKEN;
const PASSCODE = process.env.DASH_PASSCODE;

const DAYS = 30;

// Pretty names for the dashboard. Any brand not listed shows its raw id.
const LABELS = {
  envision: 'Envision — Vanguard',
  'tori-petite': 'Tori Petite — Century',
  cornerstone: 'Cornerstone — Century',
  'crlaine-88': 'CD88 Series — CR Laine',
  'lexington-pds': 'PDS I & II — Lexington',
  precedent: 'Luxury Suite Retreat — Precedent',
  'norwalk-louise': 'Louise Sectional — Norwalk',
  'rowe-comfort-craft': 'Comfort & Craft — Rowe',
  'sherrill-9600-9700': '9600/9700 — Sherrill',
  'theodore-alexander': 'TAilor Fit — Theodore Alexander',
};

function dayList(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    out.push(d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
  }
  return out;
}

async function pipeline(commands) {
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  const json = await res.json();
  return json.map((r) => (r && 'result' in r ? r.result : null));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const given = req.headers['x-passcode'] || (req.query && req.query.p) || '';
  if (!PASSCODE || given !== PASSCODE) {
    return res.status(401).json({ error: 'Bad passcode' });
  }

  if (!REDIS_URL || !REDIS_TOKEN) {
    return res.status(500).json({ error: 'Storage is not configured yet.' });
  }

  try {
    const [brands] = await pipeline([['SMEMBERS', 'brands']]);
    const list = (brands || []).sort();
    const days = dayList(DAYS);

    // One round trip for everything else
    const cmds = [];
    list.forEach((b) => cmds.push(['GET', `v:${b}:total`]));
    list.forEach((b) => cmds.push(['HGETALL', `c:${b}`]));
    list.forEach((b) => days.forEach((d) => cmds.push(['GET', `v:${b}:${d}`])));

    const out = cmds.length ? await pipeline(cmds) : [];

    let i = 0;
    const totals = list.map(() => Number(out[i++]) || 0);
    const clickMaps = list.map(() => {
      const raw = out[i++];
      const obj = {};
      if (Array.isArray(raw)) {
        for (let k = 0; k < raw.length; k += 2) obj[raw[k]] = Number(raw[k + 1]) || 0;
      } else if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([k, v]) => (obj[k] = Number(v) || 0));
      }
      return obj;
    });
    const series = list.map(() => days.map(() => Number(out[i++]) || 0));

    const brandData = list.map((id, n) => ({
      id,
      name: LABELS[id] || id,
      total: totals[n],
      daily: series[n],
      clicks: Object.entries(clickMaps[n])
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
    }));

    brandData.sort((a, b) => b.total - a.total);

    const allDaily = days.map((_, n) =>
      series.reduce((sum, s) => sum + (s[n] || 0), 0)
    );

    return res.status(200).json({
      days,
      brands: brandData,
      allDaily,
      grandTotal: totals.reduce((a, b) => a + b, 0),
      generated: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ error: String((err && err.message) || err) });
  }
}
