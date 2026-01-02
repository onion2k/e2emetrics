import type { Page } from 'playwright';
import type { Request } from 'crawlee';
import type { CrawlConfig } from '../crawl-config';

export type ModuleLogger = {
    info: (message: string) => void;
    warning?: (message: string) => void;
    error?: (message: string) => void;
};

export type CrawlModuleContext = {
    request: Request;
    page: Page;
    baseUrl: string;
    log: ModuleLogger;
    config: CrawlConfig;
};

export type CrawlModuleResult = Record<string, unknown>;

export type CrawlModule = {
    name: string;
    run: (context: CrawlModuleContext) => Promise<CrawlModuleResult>;
};
