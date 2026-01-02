  test.describe('crawl module: web-vitals', () => {
    const moduleData = crawlEntry.modules?.webVitals ?? {};
    const thresholds = {
      lcp: 2500,
      cls: 0.1,
      inp: 200,
      ...(moduleData as { thresholds?: Record<string, number> }).thresholds,
    };

    function slugifyLogName(value: string) {
      return value
        .toLowerCase()
        .replace(/https?:\/\//g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    type VitalsEntry = { timestamp: string; vitals: Record<string, number> };
    type VitalsHistory = { url: string; entries: VitalsEntry[] };

    function readVitalsHistory(filePath: string): VitalsHistory | null {
      if (!fs.existsSync(filePath)) {
        return null;
      }
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = raw ? (JSON.parse(raw) as VitalsHistory) : null;
        if (parsed?.entries && Array.isArray(parsed.entries)) {
          return parsed;
        }

        const legacy = parsed as { url?: string; timestamp?: string; vitals?: Record<string, number> };
        if (legacy?.vitals) {
          return {
            url: legacy.url ?? '',
            entries: [
              {
                timestamp: legacy.timestamp ?? new Date().toISOString(),
                vitals: legacy.vitals,
              },
            ],
          };
        }
        return null;
      } catch (error) {
        return null;
      }
    }

    let vitals: { lcp: number; cls: number; inp: number } | null = null;
    let previous: VitalsEntry | null = null;

    test.beforeAll(async ({ browser }, testInfo) => {
      const context = await browser.newContext(testInfo.project.use);
      const page = await context.newPage();

      await page.addInitScript(() => {
        const state = {
          lcpEntries: [] as PerformanceEntry[],
          clsEntries: [] as PerformanceEntry[],
          inpEntries: [] as PerformanceEntry[],
          lastLcpAt: 0,
        };

        const observe = (
          type: PerformanceEntryType,
          target: PerformanceEntry[],
          options: PerformanceObserverInit = {},
        ) => {
          if (typeof PerformanceObserver === 'undefined') {
            return null;
          }
          try {
            const observer = new PerformanceObserver((list) => {
              const entries = list.getEntries();
              target.push(...entries);
              if (type === 'largest-contentful-paint' && entries.length) {
                state.lastLcpAt = performance.now();
              }
            });
            observer.observe({ type, buffered: true, ...options });
            return observer;
          } catch (error) {
            return null;
          }
        };

        observe('largest-contentful-paint', state.lcpEntries);
        observe('layout-shift', state.clsEntries);
        observe('event', state.inpEntries, { durationThreshold: 0 });

        (window as Window & { __vitals?: typeof state }).__vitals = state;
      });

      const collectVitals = async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
          if (document?.fonts?.ready) {
            await document.fonts.ready;
          }
        });
        await page.mouse.click(1, 1);
        await page.keyboard.press('Tab');
        await page.waitForTimeout(300);
        await page.waitForFunction(() => {
          const state = (window as Window & { __vitals?: { lastLcpAt?: number } }).__vitals;
          if (!state) {
            return true;
          }
          if (state.lastLcpAt === 0) {
            return false;
          }
          return performance.now() - state.lastLcpAt > 1000;
        });

        return page.evaluate(() => {
          const state = (window as Window & {
            __vitals?: {
              lcpEntries: PerformanceEntry[];
              clsEntries: PerformanceEntry[];
              inpEntries: PerformanceEntry[];
            };
          }).__vitals;

          if (!state) {
            return { lcp: 0, cls: 0, inp: 0 };
          }

          const lcp = state.lcpEntries.length
            ? state.lcpEntries[state.lcpEntries.length - 1].startTime
            : 0;
          const cls = state.clsEntries.reduce((sum, entry) => {
            const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
            if (shift.hadRecentInput) {
              return sum;
            }
            return sum + (shift.value ?? 0);
          }, 0);
          const inp = state.inpEntries.reduce((max, entry) => {
            const evt = entry as PerformanceEntry & { duration?: number };
            return Math.max(max, evt.duration ?? 0);
          }, 0);

          return { lcp, cls, inp };
        });
      };

      const samples = [];
      for (let i = 0; i < 3; i += 1) {
        samples.push(await collectVitals());
      }

      const median = (values: number[]) => {
        const sorted = [...values].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)] ?? 0;
      };

      vitals = {
        lcp: median(samples.map((sample) => sample.lcp)),
        cls: median(samples.map((sample) => sample.cls)),
        inp: median(samples.map((sample) => sample.inp)),
      };

      console.log('[web-vitals]', url, vitals);
      if (vitals.lcp === 0 && vitals.cls === 0 && vitals.inp === 0) {
        console.warn('[web-vitals] No vitals entries captured for', url);
      }

      const logDir = path.join(process.cwd(), 'logs', 'web-vitals');
      const logPath = path.join(logDir, `${slugifyLogName(url)}.json`);
      const history = readVitalsHistory(logPath);
      previous = history?.entries?.[history.entries.length - 1] ?? null;

      const nextEntries = [...(history?.entries ?? [])];
      nextEntries.push({ timestamp: new Date().toISOString(), vitals });
      const trimmedEntries = nextEntries.slice(-20);

      fs.mkdirSync(logDir, { recursive: true });
      fs.writeFileSync(
        logPath,
        JSON.stringify(
          {
            url,
            entries: trimmedEntries,
          },
          null,
          2,
        ),
        'utf8',
      );
      await context.close();
    });

    const assertWithinThreshold = (metric: keyof NonNullable<typeof vitals>) => {
      if (!vitals) {
        throw new Error('[web-vitals] Missing vitals sample.');
      }
      const value = vitals[metric];
      const threshold = thresholds[metric];
      const message = `[web-vitals] ${metric.toUpperCase()} ${value.toFixed(2)} exceeds threshold ${threshold} for ${url}`;
      expect(value, message).toBeLessThanOrEqual(threshold);
    };

    test('web vitals meet thresholds: LCP', async () => {
      assertWithinThreshold('lcp');
    });

    test('web vitals meet thresholds: CLS', async () => {
      assertWithinThreshold('cls');
    });

    test('web vitals meet thresholds: INP', async () => {
      assertWithinThreshold('inp');
    });

    const assertDeltaWithinThreshold = (metric: keyof NonNullable<typeof vitals>) => {
      test.skip(!previous?.vitals, 'No previous vitals to compare.');
      if (!vitals) {
        throw new Error('[web-vitals] Missing vitals sample.');
      }
      const prior = previous.vitals?.[metric];
      const current = vitals[metric];
      test.skip(typeof prior !== 'number' || prior <= 0, `No prior ${metric.toUpperCase()} value.`);
      const delta = (current - prior) / prior;
      if (delta < 0) {
        console.warn(`[web-vitals] ${metric} delta fell ${(delta * 100).toFixed(2)}% for ${url}`);
      }
      expect(Math.abs(delta)).toBeLessThanOrEqual(0.1);
    };

    test('web vitals delta within 10%: LCP', async () => {
      assertDeltaWithinThreshold('lcp');
    });

    test('web vitals delta within 10%: CLS', async () => {
      assertDeltaWithinThreshold('cls');
    });

    test('web vitals delta within 10%: INP', async () => {
      assertDeltaWithinThreshold('inp');
    });
  });
