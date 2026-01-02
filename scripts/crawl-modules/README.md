# Crawl Modules

Create small, focused modules that capture data from each crawled page. Modules run sequentially for every request and their outputs are stored under `modules` in `logs/crawl-log.json`.

## Module shape

```ts
import type { CrawlModule } from './types';

const myModule: CrawlModule = {
    name: 'my-module',
    async run({ page, request, log }) {
        // Use Playwright's page API to collect data.
        const value = await page.title();

        return { value, url: request.url };
    },
};

export default myModule;
```

## Registering a module

Add the module to the list in `scripts/crawl-modules/index.ts`.

```ts
import myModule from './my-module';

const modules = [documentModule, myModule];
```

## Output structure

Each crawl entry includes:

```json
{
  "url": "https://example.com",
  "modules": {
    "document": { "title": "Example", "headings": ["Heading"] },
    "my-module": { "value": "Example", "url": "https://example.com" }
  }
}
```
