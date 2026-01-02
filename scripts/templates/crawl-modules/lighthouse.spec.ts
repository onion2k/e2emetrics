  test.describe('crawl module: lighthouse', () => {
    const moduleData = crawlEntry.modules?.lighthouse ?? {};
    const thresholds = {
      performance: 0.7,
      accessibility: 0.7,
      bestPractices: 0.7,
      seo: 0.7,
      ...(moduleData as { thresholds?: Record<string, number> }).thresholds,
    };

    type LighthouseEntry = { timestamp: string; scores: Record<string, number> };
    type LighthouseHistory = { url: string; entries: LighthouseEntry[] };

    function slugifyLogName(value: string) {
      return value
        .toLowerCase()
        .replace(/https?:\/\//g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    function readLighthouseHistory(filePath: string): LighthouseHistory | null {
      if (!fs.existsSync(filePath)) {
        return null;
      }
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = raw ? (JSON.parse(raw) as LighthouseHistory) : null;
        if (parsed?.entries && Array.isArray(parsed.entries)) {
          return parsed;
        }

        const legacy = parsed as {
          url?: string;
          timestamp?: string;
          scores?: Record<string, number>;
        };
        if (legacy?.scores) {
          return {
            url: legacy.url ?? '',
            entries: [
              {
                timestamp: legacy.timestamp ?? new Date().toISOString(),
                scores: legacy.scores,
              },
            ],
          };
        }
        return null;
      } catch (error) {
        return null;
      }
    }

    test('lighthouse scores meet thresholds', async ({}, testInfo) => {
      let lighthouseModule: typeof import('lighthouse') | null = null;
      let chromeLauncherModule: typeof import('chrome-launcher') | null = null;

      try {
        lighthouseModule = await import('lighthouse');
        chromeLauncherModule = await import('chrome-launcher');
      } catch (error) {
        testInfo.skip(true);
        return;
      }

      const lighthouse = lighthouseModule.default ?? lighthouseModule;
      const chromeLauncher = chromeLauncherModule.default ?? chromeLauncherModule;

      const chrome = await chromeLauncher.launch({
        chromeFlags: ['--headless=new', '--no-sandbox'],
      });

      try {
        const baseOptions = {
          port: chrome.port,
          onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        };

        const runLighthouse = async (options: Record<string, unknown> = {}) =>
          lighthouse(url, { ...baseOptions, ...options });

        let result;

        try {
          result = await runLighthouse();
        } catch (error) {
          const details =
            error instanceof Error
              ? `${error.name}: ${error.message}\n${error.stack ?? ''}`
              : String(error);

          if (!details.includes('NO_LCP')) {
            throw error;
          }

          console.warn(
            '[lighthouse] NO_LCP detected, retrying with throttlingMethod=provided',
            { url },
          );

          result = await runLighthouse({ throttlingMethod: 'provided' });
        }

        const categories = result?.lhr?.categories ?? {};
        const performance = categories.performance?.score ?? 0;
        const accessibility = categories.accessibility?.score ?? 0;
        const bestPractices = categories['best-practices']?.score ?? 0;
        const seo = categories.seo?.score ?? 0;

        console.log('[lighthouse]', url, {
          performance,
          accessibility,
          bestPractices,
          seo,
        });

        const logDir = path.join(process.cwd(), 'logs', 'lighthouse');
        const logPath = path.join(logDir, `${slugifyLogName(url)}.json`);
        const history = readLighthouseHistory(logPath);
        const nextEntries = [...(history?.entries ?? [])];
        nextEntries.push({
          timestamp: new Date().toISOString(),
          scores: {
            performance,
            accessibility,
            bestPractices,
            seo,
          },
        });

        fs.mkdirSync(logDir, { recursive: true });
        fs.writeFileSync(
          logPath,
          JSON.stringify(
            {
              url,
              entries: nextEntries.slice(-20),
            },
            null,
            2,
          ),
          'utf8',
        );

        expect(performance).toBeGreaterThanOrEqual(thresholds.performance);
        expect(accessibility).toBeGreaterThanOrEqual(thresholds.accessibility);
        expect(bestPractices).toBeGreaterThanOrEqual(thresholds.bestPractices);
        expect(seo).toBeGreaterThanOrEqual(thresholds.seo);
      } finally {
        await chrome.kill();
      }
    });
  });
