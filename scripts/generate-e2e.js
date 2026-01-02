const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const outputDir = path.join(process.cwd(), 'e2e', 'generated');
const minDelayMs = Number(process.env.CRAWL_DELAY_MIN_MS || 300);
const maxDelayMs = Number(process.env.CRAWL_DELAY_MAX_MS || 800);
const maxPages = Number(process.env.CRAWL_MAX_PAGES || 200);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay() {
  const span = Math.max(0, maxDelayMs - minDelayMs);
  return minDelayMs + Math.floor(Math.random() * (span + 1));
}

function normalizeUrl(url) {
  const parsed = new URL(url);
  parsed.hash = '';
  return parsed.toString();
}

function isSameOrigin(url, origin) {
  try {
    const parsed = new URL(url);
    return parsed.origin === origin;
  } catch (error) {
    return false;
  }
}

function slugify(url) {
  const parsed = new URL(url);
  const normalized = `${parsed.pathname}${parsed.search}` || '/';
  const slug = normalized
    .replace(/^\/+/, '')
    .replace(/\/+$/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-');
  return slug.length ? slug : 'home';
}

function toRoute(url) {
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}` || '/';
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function writeSpec(url) {
  const slug = slugify(url);
  const filePath = path.join(outputDir, `${slug}.spec.ts`);
  const route = toRoute(url);
  const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const contents = `import { expect, test } from '@playwright/test';\n\n` +
    `test('page: ${route}', async ({ page }) => {\n` +
    `  await page.goto('${route}');\n` +
    `  await expect(page).toHaveURL(/${escaped}/);\n` +
    `});\n`;

  fs.writeFileSync(filePath, contents, 'utf8');
}

(async () => {
  ensureDir(outputDir);

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const origin = new URL(baseURL).origin;

  const visited = new Set();
  const queue = [baseURL];

  while (queue.length && visited.size < maxPages) {
    const next = queue.shift();
    if (!next || visited.has(next)) {
      continue;
    }

    if (visited.size > 0) {
      await sleep(randomDelay());
    }

    visited.add(next);

    try {
      await page.goto(next, { waitUntil: 'domcontentloaded' });
    } catch (error) {
      continue;
    }

    writeSpec(next);

    const links = await page.$$eval('a[href]', (anchors) =>
      anchors
        .map((anchor) => anchor.getAttribute('href'))
        .filter(Boolean)
    );

    for (const href of links) {
      if (!href) {
        continue;
      }

      if (href.startsWith('mailto:') || href.startsWith('tel:')) {
        continue;
      }

      const resolved = new URL(href, next).toString();
      if (!isSameOrigin(resolved, origin)) {
        continue;
      }

      const normalized = normalizeUrl(resolved);
      if (!visited.has(normalized)) {
        queue.push(normalized);
      }
    }
  }

  await browser.close();
})();
