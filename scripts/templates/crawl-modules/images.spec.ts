test.describe('crawl module: images', () => {
  const expectedImages = crawlEntry.modules?.images?.images ?? crawlEntry.images ?? [];

  const normalizeUrl = (value: string, base: string) => {
    try {
      return new URL(value, base).toString();
    } catch {
      return value;
    }
  };

  test('images match crawl snapshot', async ({ page }) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    const images = await page.$$eval('img', (nodes) =>
      nodes.map((img) => ({
        src: img.currentSrc || img.getAttribute('src') || '',
        alt: img.getAttribute('alt') || '',
      })),
    );

    const actualSrcs = images.map((image) => normalizeUrl(image.src, url));
    const expectedSrcs = expectedImages
      .map((image) => image.src || '')
      .filter((src) => src.length > 0)
      .map((src) => normalizeUrl(src, url));

    expect(actualSrcs).toEqual(expect.arrayContaining(expectedSrcs));

    const expectedAltBySrc = new Map(
      expectedImages
        .filter((image) => image.src && image.alt)
        .map((image) => [normalizeUrl(image.src as string, url), image.alt as string]),
    );

    for (const image of images) {
      const normalizedSrc = normalizeUrl(image.src, url);
      const expectedAlt = expectedAltBySrc.get(normalizedSrc);
      if (expectedAlt) {
        expect(image.alt).toBe(expectedAlt);
      }
    }
  });
});
