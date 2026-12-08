
const express = require("express");

const metricsRoutes = require("./routes/metrics.routes");

const app = express();

const PORT = process.env.PORT || 8000;

// Parse incoming JSON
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

// Metrics API routes
app.use("/api/v1/metrics", metricsRoutes);

// Handle unknown routes
app.use((req, res) => {

    res.status(404).json({
        success: false,
        message: "Route not found"
    });

});

// Handle invalid JSON and other errors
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

// Start server
app.listen(PORT, "127.0.0.1", () => {

    console.log("--------------------------------");
    console.log("       SYSPULSE BACKEND");
    console.log("--------------------------------");
    console.log(`Server running at http://127.0.0.1:${PORT}`);
    console.log("Press CTRL + C to stop.");

});
