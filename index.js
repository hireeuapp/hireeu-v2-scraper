// index.js — HireEU scraper server
// Runs on Railway. NoFluffJobs only. Listing-card scrape, no detail visits.
// Routes: GET /scrape-async, GET /scrape-cached, GET /cache-status, GET /health

import express from 'express';
import { scrapeNoFluffJobs } from './scraper.js';

const app  = express();
const PORT = process.env.PORT || 3001;

// ── In-memory cache ──────────────────────────────────────────────────────────
// { role → { status: 'pending'|'done'|'error', jobs: [], cachedAt: ms } }
const cache = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

function key(role)       { return role.trim().toLowerCase(); }
function isFresh(entry)  { return entry && Date.now() - entry.cachedAt < CACHE_TTL_MS; }

function triggerScrape(role) {
  const k = key(role);
  const existing = cache.get(k);
  if (existing?.status === 'pending' || isFresh(existing)) return;

  cache.set(k, { status: 'pending', jobs: [], cachedAt: Date.now() });
  console.log(`[cache] Scraping: "${role}"`);

  scrapeNoFluffJobs(role)
    .then(jobs => {
      console.log(`[cache] Done: "${role}" — ${jobs.length} jobs`);
      cache.set(k, { status: 'done', jobs, cachedAt: Date.now() });
    })
    .catch(err => {
      console.error(`[cache] Failed: "${role}" —`, err.message);
      cache.set(k, { status: 'error', jobs: [], cachedAt: Date.now() });
    });
}

// ── Routes ───────────────────────────────────────────────────────────────────

// Fire-and-forget: starts a background scrape, returns immediately
app.get('/scrape-async', (req, res) => {
  const role = req.query.role || '';
  if (!role) return res.status(400).json({ error: 'Missing role' });

  const k = key(role);
  const existing = cache.get(k);

  if (existing?.status === 'pending') return res.json({ triggered: false, reason: 'already_pending' });
  if (isFresh(existing))              return res.json({ triggered: false, reason: 'cache_fresh' });

  triggerScrape(role);
  res.json({ triggered: true });
});

// Return cached results — or empty + kick off scrape if not ready
app.get('/scrape-cached', (req, res) => {
  const role = req.query.role || '';
  if (!role) return res.status(400).json({ error: 'Missing role' });

  const k = key(role);
  const entry = cache.get(k);

  if (!entry) {
    triggerScrape(role);
    return res.json({ status: 'pending', jobs: [], cachedAt: null });
  }

  if (!isFresh(entry)) {
    triggerScrape(role);
    return res.json({ status: 'stale', jobs: entry.jobs, cachedAt: entry.cachedAt });
  }

  res.json({ status: entry.status, jobs: entry.jobs, cachedAt: entry.cachedAt });
});

// Debug / monitoring
app.get('/cache-status', (req, res) => {
  const entries = [];
  for (const [role, val] of cache.entries()) {
    entries.push({
      role,
      status: val.status,
      jobCount: val.jobs.length,
      ageSeconds: Math.round((Date.now() - val.cachedAt) / 1000),
      fresh: isFresh(val),
    });
  }
  res.json({ count: entries.length, entries });
});

app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

app.listen(PORT, () => console.log(`HireEU scraper running on port ${PORT}`));
