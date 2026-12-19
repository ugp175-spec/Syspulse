require("dotenv").config();

const mongoose = require("mongoose");
const MonitoredService = require("../models/MonitoredService");
const BrowserPerformanceCheck = require("../models/BrowserPerformanceCheck");

async function verifyHistory() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        const serviceId = "6b237c3ed0e3e2a61ed03f5d";

        const service = await MonitoredService.findById(serviceId).lean();

        const checks = await BrowserPerformanceCheck.find({
            service: serviceId
        })
        .sort({ checkedAt: -1 })
        .limit(5)
        .lean();

        console.log("\n========== SERVICE CONFIGURATION ==========");
        console.log({
            name: service?.name,
            browserMonitoringEnabled: service?.browserMonitoringEnabled,
            lastBrowserCheckedAt: service?.lastBrowserCheckedAt
        });

        console.log("\n========== BROWSER PERFORMANCE HISTORY ==========");

        console.log(
            checks.map(check => ({
                status: check.status,
                statusCode: check.statusCode,
                pageTitle: check.pageTitle,
                checkedAt: check.checkedAt,
                metrics: check.metrics,
                resources: check.resources
            }))
        );

    } catch (error) {
        console.error(error);

    } finally {
        await mongoose.disconnect();
    }
}

verifyHistory();
