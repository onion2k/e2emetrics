import type { CrawlModule } from './types';

const defaultThresholds = {
    performance: 0.7,
    accessibility: 0.7,
    bestPractices: 0.7,
    seo: 0.7,
};

const lighthouseModule: CrawlModule = {
    name: 'lighthouse',
    async run({ config }) {
        const settings = config.lighthouse ?? {};
        const enabled = settings.enabled !== false;
        const thresholds = {
            ...defaultThresholds,
            ...settings.thresholds,
        };

        return { enabled, thresholds };
    },
};

export default lighthouseModule;
