// One payload for the hub: QR scans from Blob storage plus showroom
// sign-ins from the visitor-log service. Requires the passcode.

import { list } from '@vercel/blob';
import { DAYS, dayList, tally, readEventPaths, norm } from '../lib/qr.js';

const PASSCODE = norm(process.env.DASH_PASSCODE);

const VISITOR_URL =
  norm(process.env.VISITOR_STATS_URL) ||
  'https://adg-showroom-visitors.vercel.app/api/stats';

// If the visitor service ever starts requiring a passcode, set
// VISITOR_PASSCODE and it gets sent as x-passcode.
const VISITOR_PASSCODE = norm(process.env.VISITOR_PASSCODE);

const VISITOR_TIMEOUT_MS = 8000;

// Keep only what the hub renders. The full visitor payload carries ~1,900
// designer names; there is no reason to ship those to the browser here.
function slimVisitors(j) {
  const s = j.summary || {};
  const monthly = Array.isArray(j.monthly) ? j.monthly : [];
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

  return {
    asOf: j.as_of || null,
    lastEntry: j.last_entry || null,
    visitsAll: num(s.visits_all),
    visitsL12: num(s.visits_l12),
    visitsP12: num(s.visits_p12),
    changeL12: num(s.change_l12),
    repeatShare: num(s.repeat_share),
    tradeShareL12: num(s.trade_share_l12),
    firmsAll: num(s.firms),
    firmsL12: num(s.firms_l12),
    monthly: monthly.slice(-24).map((m) => ({
      month: m.month,
      visits: num(m.visits) || 0,
      partial: !!m.partial,
    })),
    ytd: (Array.isArray(j.ytd) ? j.ytd : []).map((y) => ({
      year: y.year,
      visits: num(y.visits) || 0,
    })),
    // The visitor service names these { purpose, last_12m, all_time }.
    // Fall back through the other spellings in case that ever changes.
    purpose: (Array.isArray(j.purpose) ? j.purpose : [])
      .map((p) => ({
        label: p.purpose || p.label || p.name || 'Not selected',
        count: num(p.last_12m) !== null ? num(p.last_12m)
             : num(p.count) !== null ? num(p.count)
             : num(p.visits) !== null ? num(p.visits)
             : num(p.all_time) || 0,
      }))
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    topFirms: (Array.isArray(j.firms) ? j.firms : []).slice(0, 5).map((f) => ({
      firm: f.firm,
      visits: num(f.visits) || 0,
      last12m: num(f.last_12m) || 0,
    })),
  };
}

async function fetchVisitors() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), VISITOR_TIMEOUT_MS);
  try {
    const headers = { accept: 'application/json' };
    if (VISITOR_PASSCODE) headers['x-passcode'] = VISITOR_PASSCODE;
    const r = await fetch(VISITOR_URL, { headers, signal: ctrl.signal });
    if (!r.ok) return { error: 'Visitor log returned ' + r.status };
    const j = await r.json();
    return { data: slimVisitors(j) };
  } catch (err) {
    const msg = err && err.name === 'AbortError' ? 'Visitor log timed out' : 'Visitor log unreachable';
    return { error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchQr() {
  try {
    const paths = await readEventPaths(list);
    return { data: tally(paths, dayList(DAYS)) };
  } catch (err) {
    return { error: String((err && err.message) || err) };
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!PASSCODE) {
    return res.status(503).json({
      error: 'notconfigured',
      detail: 'DASH_PASSCODE is not set in this deployment.',
    });
  }

  const given = norm(req.headers['x-passcode'] || (req.query && req.query.p));
  if (given !== PASSCODE) {
    return res.status(401).json({ error: 'Bad passcode' });
  }

  // One slow source must not take the other down with it.
  const [qr, visitors] = await Promise.all([fetchQr(), fetchVisitors()]);

  return res.status(200).json({
    generated: new Date().toISOString(),
    qr: qr.data || null,
    qrError: qr.error || null,
    visitors: visitors.data || null,
    visitorsError: visitors.error || null,
  });
}
