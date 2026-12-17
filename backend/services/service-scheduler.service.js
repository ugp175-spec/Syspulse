
const MonitoredService = require("../models/MonitoredService");

const {
    checkMonitoredService
} = require("./service-checker.service");

const activeChecks = new Set();

const SCHEDULER_INTERVAL = 5000;

async function runScheduledChecks() {
    try {
        const now = Date.now();

        const services = await MonitoredService.find({
            $or: [
                { lastCheckedAt: null },
                { lastCheckedAt: { $exists: false } },
                {
                    $expr: {
                        $lte: [
                            "$lastCheckedAt",
                            {
                                $subtract: [
                                    "$$NOW",
                                    {
                                        $multiply: [
                                            "$intervalSeconds",
                                            1000
                                        ]
                                    }
                                ]
                            }
                        ]
                    }
                }
            ]
        }).select("_id intervalSeconds lastCheckedAt");

        for (const service of services) {
            const serviceId = service._id.toString();

            if (activeChecks.has(serviceId)) {
                continue;
            }

            // Extra due-time check using application time
            if (service.lastCheckedAt) {
                const elapsed =
                    now - service.lastCheckedAt.getTime();

                if (elapsed < service.intervalSeconds * 1000) {
                    continue;
                }
            }

            activeChecks.add(serviceId);

            checkMonitoredService(service._id)
                .catch((error) => {
                    console.error(
                        `[SysPulse] Check failed for ${serviceId}:`,
                        error.message
                    );
                })
                .finally(() => {
                    activeChecks.delete(serviceId);
                });
        }

    } catch (error) {
        console.error(
            "[SysPulse] Scheduler error:",
            error.message
        );
    }
}


function startServiceScheduler() {
    console.log("[SysPulse] Service monitoring scheduler started");

    // Run immediately after startup
    runScheduledChecks();

    // Find due services periodically
    setInterval(
        runScheduledChecks,
        SCHEDULER_INTERVAL
    );
}


module.exports = {
    startServiceScheduler
};
