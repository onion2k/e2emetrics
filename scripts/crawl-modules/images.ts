import type { CrawlModule } from './types';

type ImageSnapshot = {
    src: string | null;
    alt: string | null;
    title: string | null;
    width: number | null;
    height: number | null;
    naturalWidth: number | null;
    naturalHeight: number | null;
    renderedWidth: number | null;
    renderedHeight: number | null;
};

const imagesModule: CrawlModule = {
    name: 'images',
    async run({ page }) {
        const images = await page.$$eval('img', (nodes) =>
            nodes.map<ImageSnapshot>((img) => {
                const widthAttr = img.getAttribute('width');
                const heightAttr = img.getAttribute('height');
                const width = widthAttr ? Number.parseInt(widthAttr, 10) : null;
                const height = heightAttr ? Number.parseInt(heightAttr, 10) : null;
                const rect = img.getBoundingClientRect();

                return {
                    src: img.currentSrc || img.getAttribute('src'),
                    alt: img.getAttribute('alt'),
                    title: img.getAttribute('title'),
                    width: Number.isNaN(width) ? null : width,
                    height: Number.isNaN(height) ? null : height,
                    naturalWidth: img.naturalWidth || null,
                    naturalHeight: img.naturalHeight || null,
                    renderedWidth: rect.width || null,
                    renderedHeight: rect.height || null,
                };
            }),
        );

        return { images };
    },
};

export default imagesModule;
