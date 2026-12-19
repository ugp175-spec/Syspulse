const { chromium } = require("playwright");

const {
    createBrowserProxy,
    stopBrowserProxy
} = require("./browser-proxy.service");

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_WAIT_AFTER_LOAD = 2500;

async function collectBrowserPerformance(targetUrl, options = {}) {
    let browser;
    let proxy;
    let context;

    const timeout = options.timeout || DEFAULT_TIMEOUT;
    const waitAfterLoad =
        options.waitAfterLoad ?? DEFAULT_WAIT_AFTER_LOAD;

    try {
        if (
            typeof targetUrl !== "string" ||
            !["http:", "https:"].includes(new URL(targetUrl).protocol)
        ) {
            throw new Error("Invalid website URL");
        }

        // Start the validating proxy before launching Chromium.
        proxy = await createBrowserProxy();

        browser = await chromium.launch({
            headless: true,
            proxy: {
                server: proxy.url,
                username: proxy.username,
                password: proxy.password,
                bypass: "<-loopback>"
            },
            args: [
                "--disable-dev-shm-usage",
                "--disable-quic"
            ]
        });

        context = await browser.newContext({
            ignoreHTTPSErrors: false,
            javaScriptEnabled: true,
            viewport: {
                width: 1365,
                height: 768
            }
        });

        const page = await context.newPage();

        page.setDefaultNavigationTimeout(timeout);
        page.setDefaultTimeout(timeout);

        // Initialize Web Vitals observers before page loading.
        await page.addInitScript(() => {
            window.__syspulsePerformance = {
                fcp: null,
                lcp: null,
                cls: 0
            };

            try {
                new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        if (entry.name === "first-contentful-paint") {
                            window.__syspulsePerformance.fcp =
                                entry.startTime;
                        }
                    }
                }).observe({
                    type: "paint",
                    buffered: true
                });

                new PerformanceObserver((list) => {
                    const entries = list.getEntries();

                    if (entries.length > 0) {
                        const lastEntry =
                            entries[entries.length - 1];

                        window.__syspulsePerformance.lcp =
                            lastEntry.startTime;
                    }
                }).observe({
                    type: "largest-contentful-paint",
                    buffered: true
                });

                new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        if (!entry.hadRecentInput) {
                            window.__syspulsePerformance.cls +=
                                entry.value;
                        }
                    }
                }).observe({
                    type: "layout-shift",
                    buffered: true
                });

            } catch (error) {
                // Unsupported performance observers are ignored.
            }
        });

        // The local validating proxy checks every HTTP and HTTPS
        // destination, including redirects and page subresources.
        const navigationResponse = await page.goto(
            targetUrl,
            {
                waitUntil: "load",
                timeout
            }
        );

        if (!navigationResponse) {
            throw new Error(
                "Browser received no navigation response"
            );
        }

        await page.waitForTimeout(waitAfterLoad);

        const performanceData = await page.evaluate(() => {
            const navigation =
                performance.getEntriesByType("navigation")[0];

            const resources =
                performance.getEntriesByType("resource");

            const browserMetrics =
                window.__syspulsePerformance || {};

            const timing = navigation
                ? {
                    ttfb: Math.max(
                        0,
                        navigation.responseStart -
                        navigation.requestStart
                    ),

                    pageLoadTime: Math.max(
                        0,
                        navigation.loadEventEnd -
                        navigation.startTime
                    ),

                    domContentLoaded: Math.max(
                        0,
                        navigation.domContentLoadedEventEnd -
                        navigation.startTime
                    ),

                    domInteractive: Math.max(
                        0,
                        navigation.domInteractive -
                        navigation.startTime
                    )
                }
                : {
                    ttfb: null,
                    pageLoadTime: null,
                    domContentLoaded: null,
                    domInteractive: null
                };

            const totalTransferSize = resources.reduce(
                (total, resource) => {
                    return total + (resource.transferSize || 0);
                },
                0
            );

            const resourceTypes = {};

            for (const resource of resources) {
                const type = resource.initiatorType || "other";

                resourceTypes[type] =
                    (resourceTypes[type] || 0) + 1;
            }

            return {
                fcp: browserMetrics.fcp,
                lcp: browserMetrics.lcp,
                cls: browserMetrics.cls ?? null,

                ...timing,

                resourceCount: resources.length,
                totalTransferSizeBytes: totalTransferSize,
                resourceTypes
            };
        });

        return {
            url: page.url(),

            statusCode: navigationResponse.status(),

            status: navigationResponse.ok()
                ? "success"
                : "http_error",

            title: await page.title(),

            measuredAt: new Date().toISOString(),

            metrics: {
                fcp: performanceData.fcp,
                lcp: performanceData.lcp,
                cls: performanceData.cls,
                ttfb: performanceData.ttfb,
                pageLoadTime: performanceData.pageLoadTime,
                domContentLoaded:
                    performanceData.domContentLoaded,
                domInteractive:
                    performanceData.domInteractive
            },

            resources: {
                count: performanceData.resourceCount,

                totalTransferSizeBytes:
                    performanceData.totalTransferSizeBytes,

                types: performanceData.resourceTypes
            }
        };

    } catch (error) {
        throw new Error(
            `Browser performance monitoring failed: ${error.message}`
        );

    } finally {
        if (context) {
            await context.close().catch(() => {});
        }

        if (browser) {
            await browser.close().catch(() => {});
        }

        if (proxy) {
            await stopBrowserProxy(proxy).catch(error => {
                console.error(
                    "[SysPulse Browser] Proxy shutdown error:",
                    error.message
                );
            });
        }
    }
}

module.exports = {
    collectBrowserPerformance
};
