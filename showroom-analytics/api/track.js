// Receives one event from a brand page and records it as a tiny blob.
// Everything about the event lives in the filename, so reading back is a
// directory listing rather than thousands of downloads. One file per event
// means two simultaneous scans can never overwrite each other.
// Fire-and-forget: always returns 204 so a tracking failure never affects the page.

import { put } from '@vercel/blob';

function today() {
  // Fixed to US Eastern so "today" matches showroom hours, not UTC
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^a-zA-Z0-9 _().&-]/g, '').trim().slice(0, max);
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

    const brand = clean(body.brand, 40).replace(/[^a-zA-Z0-9_-]/g, '-');
    if (!brand) return res.status(204).end();

    const day = today();
    const month = day.slice(0, 7);
    const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

    let name;
    if (body.type === 'click') {
      const label = clean(body.label, 60) || 'Unlabeled';
      const enc = Buffer.from(label, 'utf8').toString('base64url');
      name = `e/${month}/${day}__c__${brand}__${enc}__${id}`;
    } else {
      name = `e/${month}/${day}__v__${brand}__${id}`;
    }

    await put(name, '1', {
      access: 'public',
      addRandomSuffix: false,
      contentType: 'text/plain',
    });
  } catch (err) {
    // Swallow everything - tracking must never surface an error to a visitor
    console.error('track error', err && err.message);
  }

  return res.status(204).end();
}
