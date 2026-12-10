// Returns the whole dashboard payload. Requires the passcode.
// Reads every event filename from Blob storage and tallies them.

import { list } from '@vercel/blob';

const PASSCODE = process.env.DASH_PASSCODE;
const DAYS = 30;

// Pretty names for the dashboard. Any brand not listed shows its raw id.
const LABELS = {
  envision: 'Envision - Vanguard',
  'tori-petite': 'Tori Petite - Century',
  cornerstone: 'Cornerstone - Century',
  'crlaine-88': 'CD88 Series - CR Laine',
  'lexington-pds': 'PDS I & II - Lexington',
  precedent: 'Luxury Suite Retreat - Precedent',
  'norwalk-louise': 'Louise Sectional - Norwalk',
  'rowe-comfort-craft': 'Comfort & Craft - Rowe',
  'sherrill-9600-9700': '9600/9700 - Sherrill',
  'theodore-alexander': 'TAilor Fit - Theodore Alexander',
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

// "e/2026-12/2026-12-10__v__envision__ab12cd" -> event object
export function parsePath(pathname) {
  const file = pathname.split('/').pop() || '';
  const bits = file.split('__');
  if (bits.length < 4) return null;
  const [day, kind, brand] = bits;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  if (kind === 'v') return { day, kind: 'v', brand };
  if (kind === 'c') {
    let label = 'Unlabeled';
    try {
      label = Buffer.from(bits[3], 'base64url').toString('utf8') || 'Unlabeled';
    } catch (e) {
      /* keep the fallback */
    }
    return { day, kind: 'c', brand, label };
  }
  return null;
}

export function tally(paths, days) {
  const totals = {};
  const daily = {};
  const clicks = {};

  paths.forEach((p) => {
    const ev = parsePath(p);
    if (!ev) return;
    if (ev.kind === 'v') {
      totals[ev.brand] = (totals[ev.brand] || 0) + 1;
      if (!daily[ev.brand]) daily[ev.brand] = {};
      daily[ev.brand][ev.day] = (daily[ev.brand][ev.day] || 0) + 1;
    } else {
      if (!clicks[ev.brand]) clicks[ev.brand] = {};
      clicks[ev.brand][ev.label] = (clicks[ev.brand][ev.label] || 0) + 1;
      if (totals[ev.brand] === undefined) totals[ev.brand] = 0;
    }
  });

  const brands = Object.keys(totals).sort().map((id) => ({
    id,
    name: LABELS[id] || id,
    total: totals[id],
    daily: days.map((d) => (daily[id] && daily[id][d]) || 0),
    clicks: Object.entries(clicks[id] || {})
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
  }));

  brands.sort((a, b) => b.total - a.total);

  const allDaily = days.map((_, i) =>
    brands.reduce((sum, b) => sum + b.daily[i], 0)
  );

  return {
    days,
    brands,
    allDaily,
    grandTotal: brands.reduce((s, b) => s + b.total, 0),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const given = req.headers['x-passcode'] || (req.query && req.query.p) || '';
  if (!PASSCODE || given !== PASSCODE) {
    return res.status(401).json({ error: 'Bad passcode' });
  }

  try {
    const paths = [];
    let cursor;
    let guard = 0;
    do {
      const page = await list({ prefix: 'e/', limit: 1000, cursor });
      page.blobs.forEach((b) => paths.push(b.pathname));
      cursor = page.cursor;
      guard += 1;
    } while (cursor && guard < 30);

    const payload = tally(paths, dayList(DAYS));
    payload.generated = new Date().toISOString();
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ error: String((err && err.message) || err) });
  }
}
