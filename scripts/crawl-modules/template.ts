import type { CrawlModule } from './types';

const templateModule: CrawlModule = {
    name: 'template',
    async run({ page, request }) {
        const title = await page.title();

        return {
            title,
            url: request.url,
        };
    },
};

export default templateModule;
