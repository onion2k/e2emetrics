import type { CrawlModule } from './types';

const documentModule: CrawlModule = {
    name: 'document',
    async run({ page }) {
        const [title, headings] = await Promise.all([
            page.title(),
            page.$$eval('h1, h2, h3, h4, h5, h6', (nodes) =>
                nodes
                    .map((node) => (node.textContent || '').trim())
                    .filter((text) => text.length > 0),
            ),
        ]);

        return { title, headings };
    },
};

export default documentModule;
