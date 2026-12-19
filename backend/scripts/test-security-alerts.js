

const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const Alert = require("../models/Alert");
const MonitoredService = require("../models/MonitoredService");

const {
    processServiceSecurityAlerts
} = require("../services/alert.service");

async function runTests() {
    let testService;

    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB connected.");

        // Create an isolated temporary service.
        testService = await MonitoredService.create({
            owner: new mongoose.Types.ObjectId(),
            name: "SysPulse Security Alert Test",
            url: "https://security-test.invalid",
            method: "GET",
            intervalSeconds: 30,
            timeoutMs: 5000
        });

        const service = testService;

        async function test(name, result) {
            console.log(`\nTesting: ${name}`);

            await processServiceSecurityAlerts(service, result);

            const alerts = await Alert.find({
                service: service._id
            }).lean();

            console.log(
                alerts.map(alert => ({
                    type: alert.metricType,
                    severity: alert.severity,
                    status: alert.status
                }))
            );
        }

        // 1. DNS failure
        await test("DNS failure", {
            dns: {
                status: "failed",
                error: "Simulated DNS failure"
            },
            ssl: {
                status: "pending"
            }
        });

        // 2. DNS recovery
        await test("DNS recovery", {
            dns: {
                status: "resolved",
                lookupTimeMs: 20,
                addresses: ["203.0.113.10"]
            },
            ssl: {
                status: "pending"
            }
        });

        // 3. SSL warning: 20 days remaining
        await test("SSL warning", {
            dns: { status: "resolved" },
            ssl: {
                status: "valid",
                valid: true,
                daysRemaining: 20
            }
        });

        // 4. SSL critical: 5 days remaining
        await test("SSL critical", {
            dns: { status: "resolved" },
            ssl: {
                status: "valid",
                valid: true,
                daysRemaining: 5
            }
        });

        // 5. SSL expiry recovered: 60 days remaining
        await test("SSL expiry recovery", {
            dns: { status: "resolved" },
            ssl: {
                status: "valid",
                valid: true,
                daysRemaining: 60
            }
        });

        // 6. Invalid certificate
        await test("SSL invalid", {
            dns: { status: "resolved" },
            ssl: {
                status: "invalid",
                valid: false,
                error: "Simulated certificate error"
            }
        });

        // 7. Certificate recovered
        await test("SSL recovery", {
            dns: { status: "resolved" },
            ssl: {
                status: "valid",
                valid: true,
                daysRemaining: 60
            }
        });

        console.log("\nAll security alert scenarios executed.");

    } catch (error) {
        console.error("Test failed:", error);

        process.exitCode = 1;

    } finally {
        if (testService) {
            await Alert.deleteMany({
                service: testService._id
            });

            await MonitoredService.deleteOne({
                _id: testService._id
            });

            console.log("\nTemporary test records cleaned up.");
        }

        await mongoose.disconnect();
    }
}

runTests();
