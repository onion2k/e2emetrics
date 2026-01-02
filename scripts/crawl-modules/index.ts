import type { CrawlModule } from './types';
import documentModule from './document';
import formsModule from './forms';
import imagesModule from './images';
import lighthouseModule from './lighthouse';
import webVitalsModule from './web-vitals';

const modules: CrawlModule[] = [
    documentModule,
    formsModule,
    imagesModule,
    lighthouseModule,
    webVitalsModule,
];

export default modules;
