
const { validateMetrics } = require("../validators/metrics.validator");

// Temporary in-memory storage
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


// Get the latest metric across all devices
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


// Count all stored metric records
function getMetricsCount(req, res) {

    return res.status(200).json({
        success: true,
        total_records: metricsStore.length
    });
}


// Get all unique devices
function getDevices(req, res) {

    const devicesMap = new Map();

    for (const metric of metricsStore) {

        const deviceId = metric.device.device_id;

        const receivedAt = metric.received_at;

        if (!devicesMap.has(deviceId)) {

            devicesMap.set(deviceId, {
                device: metric.device,
                first_seen_in_memory: receivedAt,
                last_seen: receivedAt,
                records_in_memory: 1
            });

        } else {

            const existingDevice = devicesMap.get(deviceId);

            existingDevice.records_in_memory++;

            existingDevice.last_seen = receivedAt;

            existingDevice.device = metric.device;
        }
    }

    const devices = Array.from(devicesMap.values()).map(item => {

        const elapsedSeconds =
            (Date.now() - Date.parse(item.last_seen)) / 1000;

        return {
            ...item,
            reporting_status:
                elapsedSeconds <= 15 ? "recent" : "stale"
        };

    });

    devices.sort(
        (a, b) =>
            Date.parse(b.last_seen) - Date.parse(a.last_seen)
    );

    return res.status(200).json({
        success: true,
        total_devices: devices.length,
        devices: devices
    });
}


// Get information about one device
function getDeviceById(req, res) {

    const deviceId = req.params.deviceId;

    const deviceMetrics = metricsStore.filter(
        metric => metric.device.device_id === deviceId
    );

    if (deviceMetrics.length === 0) {
        return res.status(404).json({
            success: false,
            message: "Device not found"
        });
    }

    const latestMetric =
        deviceMetrics[deviceMetrics.length - 1];

    const firstMetric = deviceMetrics[0];

    return res.status(200).json({
        success: true,

        device: latestMetric.device,

        first_seen_in_memory: firstMetric.received_at,

        last_seen: latestMetric.received_at,

        records_in_memory: deviceMetrics.length,

        latest_metrics: latestMetric
    });
}


// Get latest metric for one device
function getDeviceLatestMetrics(req, res) {

    const deviceId = req.params.deviceId;

    const deviceMetrics = metricsStore.filter(
        metric => metric.device.device_id === deviceId
    );

    if (deviceMetrics.length === 0) {
        return res.status(404).json({
            success: false,
            message: "No metrics found for this device"
        });
    }

    return res.status(200).json({
        success: true,
        data: deviceMetrics[deviceMetrics.length - 1]
    });
}


// Get metric history for one device
function getDeviceMetrics(req, res) {

    const deviceId = req.params.deviceId;

    const requestedLimit =
        req.query.limit === undefined
            ? 50
            : Number(req.query.limit);

    if (
        !Number.isInteger(requestedLimit) ||
        requestedLimit < 1 ||
        requestedLimit > 100
    ) {
        return res.status(400).json({
            success: false,
            message: "Limit must be an integer between 1 and 100"
        });
    }

    const deviceMetrics = metricsStore.filter(
        metric => metric.device.device_id === deviceId
    );

    if (deviceMetrics.length === 0) {
        return res.status(404).json({
            success: false,
            message: "No metrics found for this device"
        });
    }

    const history = deviceMetrics.slice(-requestedLimit);

    return res.status(200).json({
        success: true,
        device_id: deviceId,
        returned_records: history.length,
        data: history
    });
}


module.exports = {
    receiveMetrics,
    getLatestMetrics,
    getMetricsCount,
    getDevices,
    getDeviceById,
    getDeviceLatestMetrics,
    getDeviceMetrics
};
