import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import type { CrawlEntry } from '../crawl-types';

// Template placeholder: replace the token in the next line with the crawl log JSON for this page.
const crawlEntry = __CRAWL_ENTRY__ as CrawlEntry;

const url = crawlEntry.url;

__MODULE_TEMPLATES__
