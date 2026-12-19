const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const MonitoredService = require("../models/MonitoredService");
const BrowserPerformanceCheck = require("../models/BrowserPerformanceCheck");

const {
    runBrowserPerformanceCheck
} = require("../services/browser-performance-runner.service");

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }

    console.log("[PASS]", message);
}

async function runTests() {
    const ownerId = new mongoose.Types.ObjectId();
    const serviceIds = [];

    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing from backend/.env");
        }

        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB connected.");

        console.log("\n========== CREATE TEST SERVICES ==========");

        const successfulService = await MonitoredService.create({
            owner: ownerId,
            name: "SysPulse Browser Persistence Success Test",
            url: "https://example.com",
            method: "GET",
            intervalSeconds: 300,
            timeoutMs: 30000,
            browserMonitoringEnabled: true,
            browserMonitoringIntervalSeconds: 300
        });

        serviceIds.push(successfulService._id);

        const failedService = await MonitoredService.create({
            owner: ownerId,
            name: "SysPulse Browser Persistence Failure Test",
            url: "ftp://browser-persistence-test.invalid",
            method: "GET",
            intervalSeconds: 300,
            timeoutMs: 30000,
            browserMonitoringEnabled: true,
            browserMonitoringIntervalSeconds: 300
        });

        serviceIds.push(failedService._id);

        console.log("[PASS] Temporary test services created.");

        console.log("\n========== TEST 1: SUCCESSFUL CHECK ==========");

        const successfulCheck = await runBrowserPerformanceCheck(
            successfulService._id
        );

        assert(
            successfulCheck !== null,
            "Runner returned a successful check record"
        );

        assert(
            successfulCheck.status === "success",
            "Successful browser status persisted"
        );

        assert(
            successfulCheck.statusCode === 200,
            "HTTP status code persisted"
        );

        assert(
            successfulCheck.owner.toString() === ownerId.toString(),
            "Correct owner ID persisted"
        );

        assert(
            successfulCheck.service.toString() === successfulService._id.toString(),
            "Correct service ID persisted"
        );

        assert(
            successfulCheck.pageTitle === "Example Domain",
            "Page title persisted"
        );

        assert(
            Number.isFinite(successfulCheck.metrics.ttfb),
            "TTFB metric persisted"
        );

        assert(
            Number.isFinite(successfulCheck.metrics.pageLoadTime),
            "Page load time persisted"
        );

        assert(
            Number.isFinite(successfulCheck.metrics.cls),
            "CLS metric persisted"
        );

        assert(
            Number.isFinite(successfulCheck.resources.count),
            "Resource count persisted"
        );

        assert(
            successfulCheck.resources.totalTransferSizeBytes >= 0,
            "Resource transfer size persisted"
        );

        const savedSuccess = await BrowserPerformanceCheck.findById(
            successfulCheck._id
        ).lean();

        assert(
            savedSuccess !== null,
            "Successful check independently retrieved from MongoDB"
        );

        const refreshedSuccessService = await MonitoredService.findById(
            successfulService._id
        );

        assert(
            refreshedSuccessService.lastBrowserCheckedAt instanceof Date,
            "Successful service lastBrowserCheckedAt updated"
        );

        console.log("\n========== TEST 2: FAILED CHECK ==========");

        const failedCheck = await runBrowserPerformanceCheck(
            failedService._id
        );

        assert(
            failedCheck !== null,
            "Runner returned a failed check record"
        );

        assert(
            failedCheck.status === "failed",
            "Failed browser status persisted"
        );

        assert(
            failedCheck.owner.toString() === ownerId.toString(),
            "Failed check owner ID persisted"
        );

        assert(
            failedCheck.service.toString() === failedService._id.toString(),
            "Failed check service ID persisted"
        );

        assert(
            typeof failedCheck.error === "string" &&
            failedCheck.error.length > 0,
            "Failure reason persisted"
        );

        const savedFailure = await BrowserPerformanceCheck.findById(
            failedCheck._id
        ).lean();

        assert(
            savedFailure !== null,
            "Failed check independently retrieved from MongoDB"
        );

        const refreshedFailedService = await MonitoredService.findById(
            failedService._id
        );

        assert(
            refreshedFailedService.lastBrowserCheckedAt instanceof Date,
            "Failed service lastBrowserCheckedAt updated"
        );

        console.log("\n========== TEST 3: RECORD COUNTS ==========");

        const successfulCount = await BrowserPerformanceCheck.countDocuments({
            service: successfulService._id
        });

        const failedCount = await BrowserPerformanceCheck.countDocuments({
            service: failedService._id
        });

        console.log("Successful service records:", successfulCount);
        console.log("Failed service records:", failedCount);

        assert(successfulCount === 1, "Exactly one success record exists");
        assert(failedCount === 1, "Exactly one failure record exists");

        console.log("\n========== FINAL RESULT ==========");
        console.log("All browser persistence tests passed.");

    } catch (error) {
        console.error("\n[FAIL]", error.stack || error);
        process.exitCode = 1;

    } finally {
        console.log("\n========== CLEANUP ==========");

        try {
            if (serviceIds.length > 0) {
                await BrowserPerformanceCheck.deleteMany({
                    service: { $in: serviceIds }
                });

                await MonitoredService.deleteMany({
                    _id: { $in: serviceIds }
                });

                console.log("[PASS] Temporary browser checks deleted.");
                console.log("[PASS] Temporary monitored services deleted.");
            }
        } catch (cleanupError) {
            console.error(
                "[CLEANUP ERROR]",
                cleanupError.message
            );
            process.exitCode = 1;
        }

        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
            console.log("MongoDB disconnected.");
        }
    }
}

runTests();
