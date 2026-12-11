// Returns the QR-scan payload on its own. Requires the passcode.
// Kept for the standalone QR view; the hub uses /api/overview.

import { list } from '@vercel/blob';
import { DAYS, dayList, tally, readEventPaths, norm } from '../lib/qr.js';

export { parsePath, tally } from '../lib/qr.js';

const PASSCODE = norm(process.env.DASH_PASSCODE);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Distinguish "server has no passcode set" from "wrong passcode" so a
  // misconfiguration is diagnosable. Neither response reveals the value.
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

  try {
    const paths = await readEventPaths(list);
    const payload = tally(paths, dayList(DAYS));
    payload.generated = new Date().toISOString();
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ error: String((err && err.message) || err) });
  }
}
