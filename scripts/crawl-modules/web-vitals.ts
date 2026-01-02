import type { CrawlModule } from './types';

const defaultThresholds = {
    lcp: 2500,
    cls: 0.1,
    inp: 200,
};

const webVitalsModule: CrawlModule = {
    name: 'webVitals',
    async run({ config }) {
        const settings = config.webVitals ?? {};
        const enabled = settings.enabled !== false;
        const thresholds = {
            ...defaultThresholds,
            ...settings.thresholds,
        };

        return { enabled, thresholds };
    },
};

export default webVitalsModule;
