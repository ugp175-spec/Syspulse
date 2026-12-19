require("dotenv").config();

const mongoose = require("mongoose");
const MonitoredService = require("../models/MonitoredService");

async function enableBrowserMonitoring() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        const service = await MonitoredService.findById(
            "6b237c3ed0e3e2a61ed03f5d"
        );

        if (!service) {
            throw new Error("Example Website service not found.");
        }

        service.browserMonitoringEnabled = true;
        service.browserMonitoringIntervalSeconds = 300;

        await service.save();

        console.log("\n========== BROWSER MONITORING ENABLED ==========");

        console.log({
            name: service.name,
            url: service.url,
            enabled: service.browserMonitoringEnabled,
            intervalSeconds: service.browserMonitoringIntervalSeconds
        });

    } catch (error) {
        console.error("[ERROR]", error.message);
        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
}

enableBrowserMonitoring();
