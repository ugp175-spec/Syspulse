
const MonitoredService = require("../models/MonitoredService");
const BrowserPerformanceCheck = require("../models/BrowserPerformanceCheck");

const {
    collectBrowserPerformance
} = require("./browser-performance.service");

// Prevent overlapping browser checks for the same website.
const activeBrowserChecks = new Set();

async function runBrowserPerformanceCheck(serviceId) {
    const checkKey = String(serviceId);

    if (activeBrowserChecks.has(checkKey)) {
        console.log(
            `[SysPulse Browser] Check already running for service ${checkKey}`
        );
        return null;
    }

    activeBrowserChecks.add(checkKey);

    try {
        const service = await MonitoredService.findById(serviceId);

        if (!service) {
            throw new Error("Monitored service not found");
        }

        if (!service.browserMonitoringEnabled) {
            console.log(
                `[SysPulse Browser] Browser monitoring disabled for ${service.name}`
            );
            return null;
        }

        console.log(
            `[SysPulse Browser] Starting browser check: ${service.name}`
        );

        try {
            const result = await collectBrowserPerformance(service.url);

            const browserCheck = await BrowserPerformanceCheck.create({
                owner: service.owner,
                service: service._id,
                checkedAt: result.measuredAt
                    ? new Date(result.measuredAt)
                    : new Date(),
                status: result.status,
                statusCode: result.statusCode,
                pageTitle: result.title,
                url: result.url,
                metrics: result.metrics,
                resources: result.resources,
                error: null
            });

            service.lastBrowserCheckedAt = new Date();
            await service.save();

            console.log(
                `[SysPulse Browser] Check completed: ${service.name}`
            );

            return browserCheck;
        } catch (error) {
            const browserCheck = await BrowserPerformanceCheck.create({
                owner: service.owner,
                service: service._id,
                checkedAt: new Date(),
                status: "failed",
                statusCode: null,
                pageTitle: null,
                url: service.url,
                metrics: {},
                resources: {},
                error: String(error.message || error).slice(0, 2000)
            });

            service.lastBrowserCheckedAt = new Date();
            await service.save();

            console.error(
                `[SysPulse Browser] Check failed for ${service.name}:`,
                error.message
            );

            return browserCheck;
        }
    } finally {
        activeBrowserChecks.delete(checkKey);
    }
}

module.exports = {
    runBrowserPerformanceCheck
};
