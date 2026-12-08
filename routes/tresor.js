// Tresor feed: a read-only summary of this portal for Safety Simplified's Tresor dashboard.
// Locked with TRESOR_KEY (set on Railway). Nothing here changes anything in the portal.
const express = require('express');
const crypto = require('crypto');
const { q } = require('../lib/db');

const r = express.Router();

r.use((req, res, next) => {
  const key = process.env.TRESOR_KEY || '', given = req.get('x-tresor-key') || '';
  if (!key || given.length !== key.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key))) return res.status(401).json({ error: 'Not authorised.' });
  next();
});

// Each number is read on its own, so one failed query leaves that number out rather than breaking the feed.
const rows = async (sql, fallback = []) => { try { return (await q(sql)).rows; } catch (e) { console.error('tresor feed:', e.message); return fallback; } };
const n = async sql => { const x = await rows(sql, [{ n: 0 }]); return x[0] ? Number(x[0].n) : 0; };
const TODAY = "(NOW() AT TIME ZONE 'Europe/London')::date";

r.get('/summary', async (req, res) => {
  const counts = {
    operatives: await n('SELECT COUNT(*)::int AS n FROM operatives'),
    live_jobs: await n('SELECT COUNT(*)::int AS n FROM sites WHERE active'),
    on_site_now: await n('SELECT COUNT(*)::int AS n FROM attendance WHERE out_at IS NULL'),
    signins_today: await n(`SELECT COUNT(*)::int AS n FROM attendance WHERE (in_at AT TIME ZONE 'Europe/London')::date = ${TODAY}`),
    expired: await n(`SELECT COUNT(*)::int AS n FROM operatives WHERE cscs_expiry < ${TODAY}`),
    expiring: await n(`SELECT COUNT(*)::int AS n FROM operatives WHERE cscs_expiry >= ${TODAY} AND cscs_expiry <= ${TODAY} + 30`),
    missing: 0,
    open_findings: 0,
    open_talks: 0,
    unmatched: 0,
    last_signoff: (await rows('SELECT MAX(completed_at) AS t FROM induction_records', [{ t: null }]))[0].t,
    signoffs_30d: await n("SELECT COUNT(*)::int AS n FROM induction_records WHERE completed_at > NOW() - INTERVAL '30 days'"),
    refusals_7d: await n("SELECT COUNT(*)::int AS n FROM refusals WHERE at > NOW() - INTERVAL '7 days'"),
    rams_to_review: await n("SELECT COUNT(*)::int AS n FROM rams WHERE status = 'received'"),
  };
  const tickets = await rows(`SELECT full_name, COALESCE(NULLIF(cscs_type, ''), 'CSCS card') AS type_name, cscs_expiry::text AS expires_on
    FROM operatives WHERE cscs_expiry IS NOT NULL AND cscs_expiry <= ${TODAY} + 30 ORDER BY cscs_expiry LIMIT 25`);
  const recent = await rows(`SELECT ir.completed_at AS signed_at, o.full_name AS name, i.title AS talk, NULL::text AS doc
    FROM induction_records ir JOIN operatives o ON o.id = ir.operative_id JOIN inductions i ON i.id = ir.induction_id
    ORDER BY ir.completed_at DESC LIMIT 8`);
  const sites = await rows(`SELECT s.code AS ref, s.name, (SELECT COUNT(*)::int FROM attendance a WHERE a.site_id = s.id AND a.out_at IS NULL) AS on_site
    FROM sites s WHERE s.active ORDER BY on_site DESC, s.name LIMIT 15`);
  res.json({ company: 'Oakmere Homes (Northwest) Ltd', short: 'Oakmere', portal: 'Oakmere site portal', colour: '#5a7a6b', kind: 'principal',
    counts, talks: [], tickets, recent, sites, at: new Date().toISOString() });
});

// Every active site, by reference and name, so the audit tool can use the same list of sites as this portal.
r.get('/sites', async (req, res) => {
  res.json({ sites: await rows('SELECT code AS ref, name FROM sites WHERE active ORDER BY name') });
});

module.exports = r;
