// scraper.js
// NoFluffJobs listing-card scraper — no detail page visits.
// Cards give us: title, company, location, skill tags.
// That's enough for AI scoring. Speed: ~3s vs ~30s before.

import { chromium } from 'playwright';

const MAX_LISTINGS = 30;

export async function scrapeNoFluffJobs(role = '') {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    locale: 'en-US',
  });

  const page = await context.newPage();
  const results = [];

  try {
    const url = role
      ? `https://nofluffjobs.com/pl?criteria=keyword%3D${encodeURIComponent(role)}`
      : 'https://nofluffjobs.com/pl';

    console.log(`[NFJ] Navigating to: ${url}`);
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('a[href*="/pl/job/"]', { timeout: 15000 });

    const listings = await page.evaluate((max) => {
      const cards = document.querySelectorAll('a[href*="/pl/job/"]');
      const seen = new Set();
      const jobs = [];

      for (const card of cards) {
        if (jobs.length >= max) break;
        const href = card.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);

        const title =
          card.querySelector('h3, h2, [class*="title"]')?.innerText?.trim() || '';
        const company =
          card.querySelector('[class*="company"], [class*="employer"]')?.innerText?.trim() || '';
        const location =
          card.querySelector('[class*="location"], [class*="city"]')?.innerText?.trim() || '';

        // Skill tags — NFJ shows these on the card, very useful for AI scoring
        const tagEls = card.querySelectorAll('[class*="tag"], [class*="skill"], [class*="tech"]');
        const tags = [...tagEls]
          .map(el => el.innerText?.trim())
          .filter(t => t && t.length > 0 && t.length < 35)
          .slice(0, 8);

        if (!title) continue;
        jobs.push({ url: href, title, company, location, tags });
      }
      return jobs;
    }, MAX_LISTINGS);

    console.log(`[NFJ] Found ${listings.length} listing cards`);

    for (const listing of listings) {
      // Synthesise a description from what the card gives us
      const descParts = [];
      if (listing.tags.length) descParts.push(`Required skills: ${listing.tags.join(', ')}.`);
      if (listing.location) descParts.push(`Location: ${listing.location}.`);

      results.push({
        id: 'nfj_' + Buffer.from(listing.url).toString('base64').slice(0, 24),
        title: listing.title,
        company: listing.company,
        location: listing.location || 'Poland',
        description: descParts.join(' '),
        applyUrl: listing.url,
        postedAt: null,
        source: 'NoFluffJobs',
        isRemote: listing.location?.toLowerCase().includes('remote') || false,
      });
    }

  } catch (err) {
    console.error('[NFJ] Scrape failed:', err.message);
  } finally {
    await browser.close();
  }

  console.log(`[NFJ] Returning ${results.length} jobs`);
  return results;
}
