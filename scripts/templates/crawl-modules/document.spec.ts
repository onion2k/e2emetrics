test.describe('crawl module: document', () => {
  const expectedTitle = crawlEntry.modules?.document?.title ?? crawlEntry.title ?? '';
  const expectedHeadings = crawlEntry.modules?.document?.headings ?? crawlEntry.headings ?? [];

  test('page has expected title', async ({ page }) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (expectedTitle) {
      await expect(page).toHaveTitle(expectedTitle);
      return;
    }

    const title = await page.title();
    expect(title.length).toBeGreaterThan(0);
  });

  test('page has expected headings', async ({ page }) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    const headings = await page.$$eval('h1, h2, h3, h4, h5, h6', (nodes) =>
      nodes
        .map((node) => (node.textContent || '').trim())
        .filter((text) => text.length > 0),
    );

    if (expectedHeadings.length === 0) {
      expect(headings.length).toBe(0);
      return;
    }

    expect(headings).toEqual(expect.arrayContaining(expectedHeadings));
  });
});
