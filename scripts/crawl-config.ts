export type CrawlConfig = {
    baseUrl: string;
    startUrls?: string[];
    minDelayMs: number;
    maxDelayMs: number;
    maxRequestsPerCrawl: number;
    generateSpecs?: boolean;
    lighthouse?: {
        enabled?: boolean;
        thresholds?: {
            performance?: number;
            accessibility?: number;
            bestPractices?: number;
            seo?: number;
        };
    };
    webVitals?: {
        enabled?: boolean;
        thresholds?: {
            lcp?: number;
            cls?: number;
            inp?: number;
        };
    };
};

const crawlConfig: CrawlConfig = {
    baseUrl: 'https://ooer.com',
    // startUrls: [],
    minDelayMs: 5000,
    maxDelayMs: 60000,
    maxRequestsPerCrawl: 10,
    generateSpecs: true,
    lighthouse: {
        enabled: true,
        thresholds: {
            performance: 0.7,
            accessibility: 0.7,
            bestPractices: 0.7,
            seo: 0.7,
        },
    },
    webVitals: {
        enabled: true,
        thresholds: {
            lcp: 2500,
            cls: 0.1,
            inp: 200,
        },
    },
};

export default crawlConfig;
