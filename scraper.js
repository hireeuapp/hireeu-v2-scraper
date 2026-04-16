// scraper.js (for hireeu-v2-scraper repo)
import { chromium } from 'playwright';

const MAX_LISTINGS = 25;

export async function scrapeNoFluffJobs(role = '') {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 ...',
  });

  const page = await context.newPage();
  const results = [];

  try {
    const url = role
      ? `https://nofluffjobs.com/pl?criteria=keyword%3D${encodeURIComponent(role)}`
      : 'https://nofluffjobs.com/pl';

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

        const title = card.querySelector('h3, h2, [class*="title"]')?.innerText?.trim() || '';
        const company = card.querySelector('[class*="company"], [class*="employer"]')?.innerText?.trim() || '';
        const location = card.querySelector('[class*="location"], [class*="city"]')?.innerText?.trim() || '';
        const tagEls = card.querySelectorAll('[class*="tag"], [class*="skill"], [class*="tech"]');
        const tags = [...tagEls].map(el => el.innerText?.trim()).filter(t => t && t.length < 30).slice(0, 8);

        if (!title) continue;
        jobs.push({ url: href, title, company, location, tags });
      }
      return jobs;
    }, MAX_LISTINGS);

    for (const listing of listings) {
      results.push({
        id: 'nfj_' + Buffer.from(listing.url).toString('base64').slice(0, 20),
        title: listing.title,
        company: listing.company,
        location: listing.location || 'Poland',
        description: listing.tags.length ? `Required skills: ${listing.tags.join(', ')}.` : '',
        applyUrl: listing.url,
        postedAt: null,
        source: 'NoFluffJobs',
        isRemote: listing.location?.toLowerCase().includes('remote') || false,
      });
    }
  } catch (err) {
    console.error('NoFluffJobs scrape failed:', err.message);
  } finally {
    await browser.close();
  }
  return results;
}
