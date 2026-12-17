
const path = require("path");
const cors = require("cors");
// Load backend/.env explicitly
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const monitoredServicesRoutes = require("./routes/monitoredServices.routes");
const {
    startServiceScheduler
} = require("./services/service-scheduler.service");

const {
    checkOfflineDevices
} = require("./services/offline-alert.service");

const express = require("express");

const connectDB = require("./config/database");

const metricsRoutes = require("./routes/metrics.routes");
const devicesRoutes = require("./routes/devices.routes");
const authRoutes = require("./routes/auth.routes");
const alertsRoutes = require("./routes/alerts.routes");

const app = express();

app.use(
    cors({
        origin: "http://localhost:5173"
    })
);

const PORT = process.env.PORT || 8000;


// Parse JSON requests
app.use(express.json({ limit: "1mb" }));


// Home route
app.get("/", (req, res) => {
    res.status(200).json({
        message: "Welcome to SysPulse Backend",
        status: "Running"
    });
});


// Health check
app.get("/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "SysPulse server is healthy"
    });
});


// Authentication APIs
app.use("/api/v1/auth", authRoutes);


// Metrics APIs
app.use("/api/v1/metrics", metricsRoutes);


// Device APIs
app.use("/api/v1/devices", devicesRoutes);
app.use("/api/v1/alerts", alertsRoutes);
app.use("/api/v1/monitored-services", monitoredServicesRoutes);


// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});


// Error handling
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


// Connect database first, then start server
const startServer = async () => {

    await connectDB();
    startServiceScheduler();

    setInterval(() => {
        checkOfflineDevices().catch((error) => {
            console.error(
                "Offline device checker failed:",
                error.message
            );
        });
    }, 10000);

    // Perform the first check immediately
    checkOfflineDevices().catch((error) => {
        console.error(
            "Initial offline device check failed:",
            error.message
        );
    });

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

        console.log("Press CTRL + C to stop.");
    });

};

startServer();
