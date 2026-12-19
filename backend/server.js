
const path = require("path");
const cors = require("cors");

// Load backend/.env explicitly
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

// Routes
const monitoredServicesRoutes = require("./routes/monitoredServices.routes");
const metricsRoutes = require("./routes/metrics.routes");
const devicesRoutes = require("./routes/devices.routes");
const authRoutes = require("./routes/auth.routes");
const alertsRoutes = require("./routes/alerts.routes");

// Existing schedulers and monitoring services
const {
    startServiceScheduler
} = require("./services/service-scheduler.service");

const {
    startBrowserPerformanceScheduler
} = require("./services/browser-performance-scheduler.service");

const {
    checkOfflineDevices
} = require("./services/offline-alert.service");

// Core dependencies
const express = require("express");
const connectDB = require("./config/database");

const app = express();

const PORT = process.env.PORT || 8000;


// ========================================
// MIDDLEWARE
// ========================================

app.use(
    cors({
        origin: "http://localhost:5173"
    })
);

app.use(express.json({ limit: "1mb" }));


// ========================================
// HOME ROUTE
// ========================================

app.get("/", (req, res) => {
    res.status(200).json({
        message: "Welcome to SysPulse Backend",
        status: "Running"
    });
});


// ========================================
// HEALTH CHECK
// ========================================

app.get("/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "SysPulse server is healthy"
    });
});


// ========================================
// API ROUTES
// ========================================

// Authentication
app.use("/api/v1/auth", authRoutes);

// System metrics
app.use("/api/v1/metrics", metricsRoutes);

// Devices
app.use("/api/v1/devices", devicesRoutes);

// Alerts
app.use("/api/v1/alerts", alertsRoutes);

// Website monitoring
app.use("/api/v1/monitored-services", monitoredServicesRoutes);


// ========================================
// UNKNOWN ROUTES
// ========================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});


// ========================================
// ERROR HANDLING
// ========================================

app.use((err, req, res, next) => {

    if (err instanceof SyntaxError && err.status === 400) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request"
        });
    }

    console.error(err);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});


// ========================================
// START SERVER
// ========================================

const startServer = async () => {

    try {
        // 1. Connect MongoDB first
        await connectDB();

        console.log("[SysPulse] Database connected.");

        // 2. Start normal website availability scheduler
        startServiceScheduler();

        // 3. Start browser performance scheduler
        startBrowserPerformanceScheduler();

        // 4. Start offline device monitoring
        setInterval(() => {
            checkOfflineDevices().catch((error) => {
                console.error(
                    "[SysPulse] Offline device checker failed:",
                    error.message
                );
            });
        }, 10000);

        // 5. Perform initial offline device check
        checkOfflineDevices().catch((error) => {
            console.error(
                "[SysPulse] Initial offline device check failed:",
                error.message
            );
        });

        // 6. Start Express server
        app.listen(PORT, "0.0.0.0", () => {

            console.log("--------------------------------");
            console.log("       SYSPULSE BACKEND");
            console.log("--------------------------------");

            console.log(`Server listening on port ${PORT}`);
            console.log("Network access: enabled");

            console.log("MongoDB: Connected");
            console.log("Auth API: /api/v1/auth");
            console.log("Metrics API: /api/v1/metrics");
            console.log("Devices API: /api/v1/devices");
            console.log("Alerts API: /api/v1/alerts");
            console.log("Website Monitoring API: /api/v1/monitored-services");

            console.log("--------------------------------");
            console.log("Monitoring Services:");
            console.log("System Monitoring: Active");
            console.log("Website Availability: Active");
            console.log("Browser Performance: Active");
            console.log("Offline Device Monitoring: Active");
            console.log("--------------------------------");

            console.log("Press CTRL + C to stop.");
        });

    } catch (error) {
        console.error(
            "[SysPulse] Server startup failed:",
            error.message
        );

        process.exit(1);
    }
};

startServer();
