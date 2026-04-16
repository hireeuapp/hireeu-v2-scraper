// index.js (for hireeu-v2-scraper repo)
import express from 'express';
import { scrapeNoFluffJobs } from './scraper.js';
import { scrapePracuj } from './pracuj.js';

const app = express();
const PORT = process.env.PORT || 3001;

const cache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000; 

function cacheKey(role) {
  return (role || '').toLowerCase().trim();
}

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', cached: cache.size });
});

app.get('/scrape-async', (req, res) => {
  const role = req.query.role || '';
  const key = cacheKey(role);
  if (!role) return res.json({ triggered: false });

  const existing = cache.get(key);
  if (existing?.status === 'running') return res.json({ triggered: false, reason: 'running' });
  
  cache.set(key, { jobs: existing?.jobs || [], status: 'running', timestamp: Date.now() });

  Promise.allSettled([
    scrapeNoFluffJobs(role),
    scrapePracuj(role)
  ]).then(results => {
    const jobs = results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
    cache.set(key, { jobs, status: 'done', timestamp: Date.now() });
    console.log(`[scraper] "${role}" done. Total: ${jobs.length}`);
  });

  res.json({ triggered: true });
});

app.get('/scrape-cached', (req, res) => {
  const role = req.query.role || '';
  const key = cacheKey(role);
  const entry = cache.get(key);
  if (!entry) return res.json({ jobs: [], status: 'none' });
  res.json({ jobs: entry.jobs, status: entry.status });
});

app.listen(PORT, () => console.log(`Scraper server on port ${PORT}`));
