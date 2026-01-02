test.describe('crawl module: forms', () => {
  const expectedForms = crawlEntry.modules?.forms?.forms ?? crawlEntry.forms ?? [];

  test('forms match crawl snapshot', async ({ page }) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    const formCount = await page.locator('form').count();
    expect(formCount).toBeGreaterThanOrEqual(expectedForms.length);

    const inputNames = await page.$$eval('form input[name]', (nodes) =>
      nodes.map((node) => node.getAttribute('name') || '').filter((name) => name.length > 0),
    );

    const textareaNames = await page.$$eval('form textarea[name]', (nodes) =>
      nodes.map((node) => node.getAttribute('name') || '').filter((name) => name.length > 0),
    );

    const selectNames = await page.$$eval('form select[name]', (nodes) =>
      nodes.map((node) => node.getAttribute('name') || '').filter((name) => name.length > 0),
    );

    const expectedInputNames = expectedForms
      .flatMap((form) => form.inputs.map((input) => input.name || ''))
      .filter((name) => name.length > 0);

    const expectedTextareaNames = expectedForms
      .flatMap((form) => form.textareas.map((textarea) => textarea.name || ''))
      .filter((name) => name.length > 0);

    const expectedSelectNames = expectedForms
      .flatMap((form) => form.selects.map((select) => select.name || ''))
      .filter((name) => name.length > 0);

    if (expectedInputNames.length > 0) {
      expect(inputNames).toEqual(expect.arrayContaining(expectedInputNames));
    }

    if (expectedTextareaNames.length > 0) {
      expect(textareaNames).toEqual(expect.arrayContaining(expectedTextareaNames));
    }

    if (expectedSelectNames.length > 0) {
      expect(selectNames).toEqual(expect.arrayContaining(expectedSelectNames));
    }
  });
});
