import fs from 'fs';
import path from 'path';
import type { Reporter, FullResult } from '@playwright/test/reporter';

type VitalsEntry = {
  timestamp: string;
  vitals: {
    lcp: number;
    cls: number;
    inp: number;
  };
};

type LighthouseEntry = {
  timestamp: string;
  scores: {
    performance: number;
    accessibility: number;
    bestPractices: number;
    seo: number;
  };
};

type VitalsHistory = {
  url: string;
  entries: VitalsEntry[];
};

type LighthouseHistory = {
  url: string;
  entries: LighthouseEntry[];
};

const TREND_WINDOW = 5;

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJson(filePath: string) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function readVitalsHistory(filePath: string): VitalsHistory | null {
  const parsed = readJson(filePath);
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  if (Array.isArray((parsed as VitalsHistory).entries)) {
    return parsed as VitalsHistory;
  }

  const legacy = parsed as { url?: string; timestamp?: string; vitals?: VitalsEntry['vitals'] };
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
}

function readLighthouseHistory(filePath: string): LighthouseHistory | null {
  const parsed = readJson(filePath);
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  if (Array.isArray((parsed as LighthouseHistory).entries)) {
    return parsed as LighthouseHistory;
  }

  const legacy = parsed as {
    url?: string;
    timestamp?: string;
    scores?: LighthouseEntry['scores'];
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
}

function listJsonFiles(dir: string) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => path.join(dir, name));
}

function formatDelta(value: number, digits: number, unit = '') {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}${unit}`;
}

function formatNumber(value: number, digits: number, unit = '') {
  return `${value.toFixed(digits)}${unit}`;
}

function getTrend(entries: number[]) {
  if (entries.length < 3) {
    return null;
  }
  const windowed = entries.slice(-TREND_WINDOW);
  return windowed[windowed.length - 1] - windowed[0];
}

function buildLighthouseSection(histories: LighthouseHistory[]) {
  if (histories.length === 0) {
    return '## Lighthouse\n\nNo lighthouse data found.\n';
  }

  const header = [
    '## Lighthouse',
    '',
    'Delta is compared to the previous run. Trend uses the last few runs when available.',
    '',
    '| URL | Performance | Accessibility | Best Practices | SEO |',
    '| --- | --- | --- | --- | --- |',
  ];

  const rows = histories.map((history) => {
    const entries = history.entries ?? [];
    const latest = entries[entries.length - 1];
    const previous = entries[entries.length - 2];

    if (!latest) {
      return `| ${history.url} | n/a | n/a | n/a | n/a |`;
    }

    const metrics: Array<keyof LighthouseEntry['scores']> = [
      'performance',
      'accessibility',
      'bestPractices',
      'seo',
    ];

    const cells = metrics.map((metric) => {
      const current = latest.scores?.[metric] ?? 0;
      const delta =
        previous && typeof previous.scores?.[metric] === 'number'
          ? formatDelta(current - previous.scores[metric], 2)
          : 'n/a';
      const trendValue = getTrend(entries.map((entry) => entry.scores?.[metric] ?? 0));
      const trend = trendValue === null ? 'n/a' : formatDelta(trendValue, 2);
      return `${formatNumber(current, 2)} (${delta}, ${trend})`;
    });

    return `| ${history.url} | ${cells.join(' | ')} |`;
  });

  return `${header.join('\n')}\n${rows.join('\n')}\n`;
}

function buildWebVitalsSection(histories: VitalsHistory[]) {
  if (histories.length === 0) {
    return '## Web Vitals\n\nNo web-vitals data found.\n';
  }

  const header = [
    '## Web Vitals',
    '',
    'Delta is compared to the previous run. Trend uses the last few runs when available.',
    '',
    '| URL | LCP (ms) | CLS | INP (ms) |',
    '| --- | --- | --- | --- |',
  ];

  const rows = histories.map((history) => {
    const entries = history.entries ?? [];
    const latest = entries[entries.length - 1];
    const previous = entries[entries.length - 2];

    if (!latest) {
      return `| ${history.url} | n/a | n/a | n/a |`;
    }

    const metricConfigs: Array<{
      key: keyof VitalsEntry['vitals'];
      digits: number;
      unit?: string;
    }> = [
      { key: 'lcp', digits: 0 },
      { key: 'cls', digits: 3 },
      { key: 'inp', digits: 0 },
    ];

    const cells = metricConfigs.map(({ key, digits, unit }) => {
      const current = latest.vitals?.[key] ?? 0;
      const delta =
        previous && typeof previous.vitals?.[key] === 'number'
          ? formatDelta(current - previous.vitals[key], digits, unit)
          : 'n/a';
      const trendValue = getTrend(entries.map((entry) => entry.vitals?.[key] ?? 0));
      const trend = trendValue === null ? 'n/a' : formatDelta(trendValue, digits, unit);
      return `${formatNumber(current, digits, unit)} (${delta}, ${trend})`;
    });

    return `| ${history.url} | ${cells.join(' | ')} |`;
  });

  return `${header.join('\n')}\n${rows.join('\n')}\n`;
}

function buildReport() {
  const logsDir = path.join(process.cwd(), 'logs');
  const lighthouseDir = path.join(logsDir, 'lighthouse');
  const vitalsDir = path.join(logsDir, 'web-vitals');

  const lighthouseHistories = listJsonFiles(lighthouseDir)
    .map((filePath) => readLighthouseHistory(filePath))
    .filter((history): history is LighthouseHistory => Boolean(history))
    .sort((a, b) => a.url.localeCompare(b.url));

  const vitalsHistories = listJsonFiles(vitalsDir)
    .map((filePath) => readVitalsHistory(filePath))
    .filter((history): history is VitalsHistory => Boolean(history))
    .sort((a, b) => a.url.localeCompare(b.url));

  const timestamp = new Date().toISOString();
  const title = ['# Performance report', '', `Generated: ${timestamp}`, ''];

  const markdown = [
    ...title,
    buildLighthouseSection(lighthouseHistories),
    buildWebVitalsSection(vitalsHistories),
  ].join('\n');

  return { markdown, timestamp };
}

class PerfReporter implements Reporter {
  onEnd(_: FullResult) {
    const { markdown, timestamp } = buildReport();
    const logsDir = path.join(process.cwd(), 'logs');
    ensureDir(logsDir);

    const safeStamp = timestamp.replace(/[:.]/g, '-');
    const reportPath = path.join(logsDir, `perf-report-${safeStamp}.md`);
    fs.writeFileSync(reportPath, markdown, 'utf8');

    console.log('\nPerformance report:');
    console.log(markdown);
    console.log(`Report saved to ${reportPath}`);
  }
}

export default PerfReporter;
