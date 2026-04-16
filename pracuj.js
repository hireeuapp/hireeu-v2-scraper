// pracuj.js (for hireeu-v2-scraper repo)
import { chromium } from 'playwright';

export async function scrapePracuj(role = '') {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 ...' });
  const page = await context.newPage();
  const results = [];

  try {
    const url = `https://www.pracuj.pl/praca/${encodeURIComponent(role)};kw?rd=0&et=17&sal=1`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    try {
      await page.click('button[data-test="button-submitCookie"]', { timeout: 3000 });
    } catch {}

    const jobs = await page.evaluate(() => {
      const items = [];
      const cards = document.querySelectorAll('[data-test="default-offer"], [class*="offer"]');
      for (const card of cards) {
        const link = card.querySelector('a[href*="/praca/"]');
        if (!link) continue;
        items.push({
          url: link.href,
          title: card.querySelector('[data-test="offer-title"]')?.innerText?.trim() || link.innerText?.split('\n')[0],
          company: card.querySelector('[data-test="text-company-name"]')?.innerText?.trim() || '',
          location: card.querySelector('[data-test="offer-location"]')?.innerText?.trim() || ''
        });
        if (items.length >= 20) break;
      }
      return items;
    });

    results.push(...jobs.map(j => ({
      ...j,
      id: 'pracuj_' + Buffer.from(j.url).toString('base64url').slice(0, 20),
      source: 'Pracuj.pl',
      description: `Location: ${j.location}`,
      applyUrl: j.url
    })));
  } catch (e) {
    console.error('[Pracuj] error:', e.message);
  } finally {
    await browser.close();
  }
  return results;
}
