
const { validateMetrics } = require("../validators/metrics.validator");

// Temporary storage. MongoDB will replace this later.
const metricsStore = [];

const MAX_METRICS = 1000;

// Receive metrics from Python agents
function receiveMetrics(req, res) {

    const metrics = req.body;

    const validation = validateMetrics(metrics);

    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: validation.message
        });
    }

    const record = {
        ...metrics,
        received_at: new Date().toISOString()
    };

    metricsStore.push(record);

    // Keep only the latest 1000 records
    if (metricsStore.length > MAX_METRICS) {
        metricsStore.shift();
    }

    return res.status(201).json({
        success: true,
        message: "Metrics received successfully",
        device_id: metrics.device.device_id,
        total_records: metricsStore.length
    });
}


// Get the latest metric
function getLatestMetrics(req, res) {

    const deviceId = req.query.device_id;

    let filteredMetrics = metricsStore;

    if (deviceId) {
        filteredMetrics = metricsStore.filter(
            metric => metric.device.device_id === deviceId
        );
    }

    if (filteredMetrics.length === 0) {
        return res.status(404).json({
            success: false,
            message: "No metrics found"
        });
    }

    return res.status(200).json({
        success: true,
        data: filteredMetrics[filteredMetrics.length - 1]
    });
}


// Get the number of stored records
function getMetricsCount(req, res) {

    return res.status(200).json({
        success: true,
        total_records: metricsStore.length
    });
}

module.exports = {
    receiveMetrics,
    getLatestMetrics,
    getMetricsCount
};
