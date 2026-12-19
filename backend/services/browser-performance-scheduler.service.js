const MonitoredService = require("../models/MonitoredService");

const {
    runBrowserPerformanceCheck
} = require("./browser-performance-runner.service");

const SCHEDULER_INTERVAL_MS = 15000;

let schedulerInterval = null;
let schedulerRunning = false;

const scheduledChecks = new Set();

async function processDueBrowserChecks() {
    if (schedulerRunning) {
        return;
    }

    schedulerRunning = true;

    try {
        const now = Date.now();

        const services = await MonitoredService.find({
            browserMonitoringEnabled: true
        }).select(
            "_id browserMonitoringIntervalSeconds lastBrowserCheckedAt"
        );

        for (const service of services) {
            const serviceId = String(service._id);

            if (scheduledChecks.has(serviceId)) {
                continue;
            }

            const intervalMs =
                service.browserMonitoringIntervalSeconds * 1000;

            const lastChecked = service.lastBrowserCheckedAt
                ? service.lastBrowserCheckedAt.getTime()
                : 0;

            if (now - lastChecked < intervalMs) {
                continue;
            }

            scheduledChecks.add(serviceId);

            runBrowserPerformanceCheck(service._id)
                .catch(error => {
                    console.error(
                        "[SysPulse Browser Scheduler] Check error:",
                        error.message
                    );
                })
                .finally(() => {
                    scheduledChecks.delete(serviceId);
                });
        }

    } catch (error) {
        console.error(
            "[SysPulse Browser Scheduler] Scheduler error:",
            error.message
        );
    } finally {
        schedulerRunning = false;
    }
}

function startBrowserPerformanceScheduler() {
    if (schedulerInterval) {
        console.log(
            "[SysPulse Browser Scheduler] Already running"
        );
        return;
    }

    console.log(
        "[SysPulse Browser Scheduler] Started"
    );

    schedulerInterval = setInterval(
        processDueBrowserChecks,
        SCHEDULER_INTERVAL_MS
    );

    processDueBrowserChecks();
}

function stopBrowserPerformanceScheduler() {
    if (schedulerInterval) {
        clearInterval(schedulerInterval);
        schedulerInterval = null;
    }

    console.log(
        "[SysPulse Browser Scheduler] Stopped"
    );
}

module.exports = {
    startBrowserPerformanceScheduler,
    stopBrowserPerformanceScheduler
};
