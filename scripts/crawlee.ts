import { PlaywrightCrawler } from 'crawlee';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import crawlModules from './crawl-modules';
import crawlConfig, { type CrawlConfig } from './crawl-config';
import type { CrawlModule, CrawlModuleResult } from './crawl-modules/types';

// Create an instance of the PlaywrightCrawler class - a crawler
// that automatically loads the URLs in headless Chrome / Playwright.
const multiPartTlds = new Set([
    'co.uk',
    'org.uk',
    'gov.uk',
    'ac.uk',
    'co.jp',
    'com.au',
    'net.au',
]);

function ensureDir(dir: string) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function slugifySpecName(value: string) {
    const parsed = new URL(value);
    const normalized = `${parsed.pathname}${parsed.search}` || '/';
    const slug = normalized
        .replace(/^\/+/, '')
        .replace(/\/+$/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-');
    return slug.length ? slug : 'home';
}

function slugifyLogName(value: string) {
    return value
        .toLowerCase()
        .replace(/https?:\/\//g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

type CrawlLogEntry = {
    url: string;
    modules: Record<string, CrawlModuleResult>;
};

function appendLog(logFilePath: string, entry: CrawlLogEntry) {
    ensureDir(path.dirname(logFilePath));
    let current: typeof entry[] = [];
    if (fs.existsSync(logFilePath)) {
        try {
            const raw = fs.readFileSync(logFilePath, 'utf8');
            current = raw ? JSON.parse(raw) : [];
        } catch (error) {
            current = [];
        }
    }

    current.push(entry);
    fs.writeFileSync(logFilePath, JSON.stringify(current, null, 2), 'utf8');
}

function getBaseDomain(hostname: string) {
    const parts = hostname.split('.').filter(Boolean);
    if (parts.length <= 2) {
        return hostname;
    }

    const lastTwo = parts.slice(-2).join('.');
    if (multiPartTlds.has(lastTwo) && parts.length >= 3) {
        return parts.slice(-3).join('.');
    }

    return lastTwo;
}

function isSameTopLevelDomain(url: string, baseDomain: string) {
    try {
        const hostname = new URL(url).hostname;
        return hostname === baseDomain || hostname.endsWith(`.${baseDomain}`);
    } catch (error) {
        return false;
    }
}

async function runModules(modules: CrawlModule[], context: Parameters<CrawlModule['run']>[0]) {
    const results: Record<string, CrawlModuleResult> = {};

    for (const module of modules) {
        try {
            results[module.name] = await module.run(context);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            context.log.warning?.(
                `Module ${module.name} failed on ${context.request.url}: ${message}`,
            );
        }
    }

    return results;
}

function getLogFilePath(baseUrl: string) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const urlSlug = slugifyLogName(baseUrl);
    const fileName = `crawl-log-${urlSlug}-${timestamp}.json`;
    return path.join(process.cwd(), 'logs', fileName);
}

function getSpecOutputDir() {
    return path.join(process.cwd(), 'e2e', 'generated');
}

function getTemplatePath() {
    return path.join(process.cwd(), 'scripts', 'templates', 'crawl-entry.spec.ts');
}

function getModuleTemplatePath(name: string) {
    return path.join(process.cwd(), 'scripts', 'templates', 'crawl-modules', `${name}.spec.ts`);
}

type ModuleTemplateDefinition = {
    name: string;
    path: string;
    shouldInclude: (entry: CrawlLogEntry) => boolean;
};

function getModuleTemplateDefinitions(): ModuleTemplateDefinition[] {
    return [
        {
            name: 'document',
            path: getModuleTemplatePath('document'),
            shouldInclude: (entry) => {
                const moduleData = entry.modules['document'] as
                    | { title?: string; headings?: string[] }
                    | undefined;
                const title = moduleData?.title ?? '';
                const headings = moduleData?.headings ?? [];
                return Boolean(title) || headings.length > 0;
            },
        },
        {
            name: 'forms',
            path: getModuleTemplatePath('forms'),
            shouldInclude: (entry) => {
                const moduleData = entry.modules['forms'] as
                    | { forms?: Array<unknown> }
                    | undefined;
                const forms = moduleData?.forms ?? [];
                return forms.length > 0;
            },
        },
        {
            name: 'images',
            path: getModuleTemplatePath('images'),
            shouldInclude: (entry) => {
                const moduleData = entry.modules['images'] as
                    | { images?: Array<unknown> }
                    | undefined;
                const images = moduleData?.images ?? [];
                return images.length > 0;
            },
        },
        {
            name: 'lighthouse',
            path: getModuleTemplatePath('lighthouse'),
            shouldInclude: (entry) => {
                const moduleData = entry.modules['lighthouse'] as
                    | { enabled?: boolean }
                    | undefined;
                return moduleData?.enabled !== false;
            },
        },
        {
            name: 'web-vitals',
            path: getModuleTemplatePath('web-vitals'),
            shouldInclude: (entry) => {
                const moduleData = entry.modules['webVitals'] as
                    | { enabled?: boolean }
                    | undefined;
                return moduleData?.enabled !== false;
            },
        },
    ];
}

type LoadedModuleTemplate = ModuleTemplateDefinition & {
    template: string;
};

function writeSpec({
    baseTemplate,
    moduleTemplates,
    outputDir,
    entry,
}: {
    baseTemplate: string;
    moduleTemplates: LoadedModuleTemplate[];
    outputDir: string;
    entry: CrawlLogEntry;
}) {
    const token = '__CRAWL_ENTRY__';
    const modulesToken = '__MODULE_TEMPLATES__';
    if (!baseTemplate.includes(token)) {
        throw new Error('Template missing __CRAWL_ENTRY__ token.');
    }
    if (!baseTemplate.includes(modulesToken)) {
        throw new Error('Template missing __MODULE_TEMPLATES__ token.');
    }
    const slug = slugifySpecName(entry.url);
    const filePath = path.join(outputDir, `${slug}.spec.ts`);
    const serialized = JSON.stringify(entry, null, 2);
    const moduleContents = moduleTemplates
        .filter((definition) => definition.shouldInclude(entry))
        .map((definition) => definition.template.trimEnd())
        .join('\n\n');
    const contents = baseTemplate
        .split(token)
        .join(serialized)
        .split(modulesToken)
        .join(moduleContents);
    fs.writeFileSync(filePath, contents, 'utf8');
}

function isCrawlConfig(value: unknown): value is CrawlConfig {
    if (!value || typeof value !== 'object') {
        return false;
    }

    const config = value as CrawlConfig;
    return (
        typeof config.baseUrl === 'string' &&
        (typeof config.startUrls === 'undefined' ||
            (Array.isArray(config.startUrls) && config.startUrls.every((url) => typeof url === 'string'))) &&
        typeof config.minDelayMs === 'number' &&
        typeof config.maxDelayMs === 'number' &&
        typeof config.maxRequestsPerCrawl === 'number' &&
        (typeof config.generateSpecs === 'undefined' || typeof config.generateSpecs === 'boolean') &&
        (typeof config.lighthouse === 'undefined' ||
            (typeof config.lighthouse === 'object' &&
                (typeof config.lighthouse.enabled === 'undefined' ||
                    typeof config.lighthouse.enabled === 'boolean') &&
                (typeof config.lighthouse.thresholds === 'undefined' ||
                    (typeof config.lighthouse.thresholds === 'object' &&
                        (typeof config.lighthouse.thresholds.performance === 'undefined' ||
                            typeof config.lighthouse.thresholds.performance === 'number') &&
                        (typeof config.lighthouse.thresholds.accessibility === 'undefined' ||
                            typeof config.lighthouse.thresholds.accessibility === 'number') &&
                        (typeof config.lighthouse.thresholds.bestPractices === 'undefined' ||
                            typeof config.lighthouse.thresholds.bestPractices === 'number') &&
                        (typeof config.lighthouse.thresholds.seo === 'undefined' ||
                            typeof config.lighthouse.thresholds.seo === 'number'))))) &&
        (typeof config.webVitals === 'undefined' ||
            (typeof config.webVitals === 'object' &&
                (typeof config.webVitals.enabled === 'undefined' ||
                    typeof config.webVitals.enabled === 'boolean') &&
                (typeof config.webVitals.thresholds === 'undefined' ||
                    (typeof config.webVitals.thresholds === 'object' &&
                        (typeof config.webVitals.thresholds.lcp === 'undefined' ||
                            typeof config.webVitals.thresholds.lcp === 'number') &&
                        (typeof config.webVitals.thresholds.cls === 'undefined' ||
                            typeof config.webVitals.thresholds.cls === 'number') &&
                        (typeof config.webVitals.thresholds.inp === 'undefined' ||
                            typeof config.webVitals.thresholds.inp === 'number')))))
    );
}

function getConfigPath(args: string[]) {
    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index];
        if (arg === '--config' || arg === '-c') {
            const nextArg = args[index + 1];
            if (!nextArg) {
                throw new Error('Missing path after --config or -c.');
            }
            return nextArg;
        }
    }

    return null;
}

async function loadConfig(configPath: string | null) {
    if (!configPath) {
        return crawlConfig;
    }

    const resolvedPath = path.resolve(process.cwd(), configPath);
    if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Config file not found at ${resolvedPath}`);
    }

        const imported = await import(pathToFileURL(resolvedPath).href);
        const candidate = (imported as { default?: CrawlConfig }).default ?? imported;
    if (!isCrawlConfig(candidate)) {
        throw new Error(`Invalid crawl config in ${resolvedPath}`);
    }

        return candidate;
}

async function run() {
    const configPath = getConfigPath(process.argv.slice(2));
    const config = await loadConfig(configPath);
    const { baseUrl, startUrls, minDelayMs, maxDelayMs, maxRequestsPerCrawl } = config;
    const generateSpecs = config.generateSpecs ?? true;
    const logFilePath = getLogFilePath(baseUrl);
    const specOutputDir = generateSpecs ? getSpecOutputDir() : null;
    const templatePath = generateSpecs ? getTemplatePath() : null;
    const moduleTemplateDefinitions = generateSpecs ? getModuleTemplateDefinitions() : [];
    let template: string | null = null;
    let moduleTemplates: LoadedModuleTemplate[] = [];

    if (generateSpecs) {
        if (!templatePath || !fs.existsSync(templatePath)) {
            throw new Error(`Template not found at ${templatePath}`);
        }
        for (const definition of moduleTemplateDefinitions) {
            if (!fs.existsSync(definition.path)) {
                throw new Error(`Module template not found at ${definition.path}`);
            }
        }
        if (specOutputDir) {
            ensureDir(specOutputDir);
        }
        template = fs.readFileSync(templatePath, 'utf8');
        moduleTemplates = moduleTemplateDefinitions.map((definition) => ({
            ...definition,
            template: fs.readFileSync(definition.path, 'utf8'),
        }));
    }

    const crawler = new PlaywrightCrawler({
        launchContext: {
            // Here you can set options that are passed to the playwright .launch() function.
            launchOptions: {
                headless: true,
            },
        },

        // Stop crawling after several pages
        maxRequestsPerCrawl,

        // This function will be called for each URL to crawl.
        // Here you can write the Playwright scripts you are familiar with,
        // with the exception that browsers and pages are automatically managed by Crawlee.
        // The function accepts a single parameter, which is an object with a lot of properties,
        // the most important being:
        // - request: an instance of the Request class with information such as URL and HTTP method
        // - page: Playwright's Page object (see https://playwright.dev/docs/api/class-page)
        async requestHandler({ request, page, enqueueLinks, log }) {
            log.info(`Processing ${request.url}...`);

            const delayMs = minDelayMs + Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1));
            await page.waitForTimeout(delayMs);

            await page.waitForLoadState('domcontentloaded');

            const hrefs = await page.$$eval('a[href]', (anchors) =>
                anchors
                    .map((anchor) => anchor.getAttribute('href'))
                    .filter((href): href is string => Boolean(href)),
            );

            const baseDomain = getBaseDomain(new URL(baseUrl).hostname);
            const urls = [...new Set(hrefs.map((href) => new URL(href, request.url).toString()))]
                .filter((url) => isSameTopLevelDomain(url, baseDomain));

            log.info(`Found ${urls.length} links on ${request.url}.`);

            const infos = await enqueueLinks({
                urls,
                strategy: 'all',
            });

            const modules = await runModules(crawlModules, {
                request,
                page,
                baseUrl,
                log,
                config,
            });

            const entry: CrawlLogEntry = {
                url: request.url,
                modules,
            };

            appendLog(logFilePath, entry);
            if (generateSpecs && template && specOutputDir) {
                writeSpec({
                    baseTemplate: template,
                    moduleTemplates,
                    outputDir: specOutputDir,
                    entry,
                });
            }

            if (infos.processedRequests.length === 0) log.info(`${request.url} has no new links.`);
        },

        // This function is called if the page processing failed more than maxRequestRetries+1 times.
        failedRequestHandler({ request, log }) {
            log.info(`Request ${request.url} failed too many times.`);
        },
    });

    const seedUrls = startUrls && startUrls.length > 0 ? startUrls : [baseUrl];
    await crawler.addRequests(seedUrls);

    // Run the crawler and wait for it to finish.
    await crawler.run();

    console.log('Crawler finished.');
}

run().catch((error) => {
    console.error('Crawler failed.', error);
    process.exitCode = 1;
});
