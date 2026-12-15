
const Metric = require("../models/Metric");
const { validateMetrics } = require("../validators/metrics.validator");


// ======================================
// RECEIVE METRICS FROM PYTHON AGENT
// ======================================

async function receiveMetrics(req, res) {

    const metrics = req.body;

    const validation = validateMetrics(metrics);

    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: validation.message
        });
    }

    // Ensure authenticated device matches the payload
    if (req.deviceId !== metrics.device.device_id) {
        return res.status(401).json({
            success: false,
            message: "Device identity mismatch"
        });
    }

    const record = {
        ...metrics,
        received_at: new Date()
    };

    // Save metric in MongoDB
    const savedMetric = await Metric.create(record);

    return res.status(201).json({
        success: true,
        message: "Metrics saved successfully",
        device_id: savedMetric.device.device_id,
        metric_id: savedMetric._id
    });
}


// ======================================
// GET LATEST METRICS
// ======================================

async function getLatestMetrics(req, res) {

    const deviceId = req.query.device_id;

    const filter = deviceId
        ? { "device.device_id": deviceId }
        : {};

    const latestMetric = await Metric.findOne(filter)
        .sort({ received_at: -1 })
        .lean();

    if (!latestMetric) {
        return res.status(404).json({
            success: false,
            message: "No metrics found"
        });
    }

    return res.status(200).json({
        success: true,
        data: latestMetric
    });
}


// ======================================
// GET TOTAL METRIC COUNT
// ======================================

async function getMetricsCount(req, res) {

    const totalRecords = await Metric.countDocuments();

    return res.status(200).json({
        success: true,
        total_records: totalRecords
    });
}


// ======================================
// GET ALL UNIQUE DEVICES
// ======================================

async function getDevices(req, res) {

    const devicesData = await Metric.aggregate([

        {
            $sort: {
                received_at: 1
            }
        },

        {
            $group: {
                _id: "$device.device_id",

                device: {
                    $last: "$device"
                },

                first_seen: {
                    $first: "$received_at"
                },

                last_seen: {
                    $last: "$received_at"
                },

                records_in_database: {
                    $sum: 1
                }
            }
        },

        {
            $sort: {
                last_seen: -1
            }
        }

    ]);

    const devices = devicesData.map(item => {

        const elapsedSeconds =
            (Date.now() - new Date(item.last_seen).getTime()) / 1000;

        return {
            device: item.device,
            first_seen: item.first_seen,
            last_seen: item.last_seen,
            records_in_database: item.records_in_database,

            reporting_status:
                elapsedSeconds <= 15 ? "recent" : "stale"
        };
    });

    return res.status(200).json({
        success: true,
        total_devices: devices.length,
        devices
    });
}


// ======================================
// GET ONE DEVICE
// ======================================

async function getDeviceById(req, res) {

    const deviceId = req.params.deviceId;

    const filter = {
        "device.device_id": deviceId
    };

    const [latestMetric, firstMetric, totalRecords] =
        await Promise.all([

            Metric.findOne(filter)
                .sort({ received_at: -1 })
                .lean(),

            Metric.findOne(filter)
                .sort({ received_at: 1 })
                .lean(),

            Metric.countDocuments(filter)

        ]);

    if (!latestMetric) {
        return res.status(404).json({
            success: false,
            message: "Device not found"
        });
    }

    return res.status(200).json({
        success: true,

        device: latestMetric.device,

        first_seen: firstMetric.received_at,

        last_seen: latestMetric.received_at,

        records_in_database: totalRecords,

        latest_metrics: latestMetric
    });
}


// ======================================
// GET LATEST METRICS OF ONE DEVICE
// ======================================

async function getDeviceLatestMetrics(req, res) {

    const deviceId = req.params.deviceId;

    const latestMetric = await Metric.findOne({
        "device.device_id": deviceId
    })
        .sort({ received_at: -1 })
        .lean();

    if (!latestMetric) {
        return res.status(404).json({
            success: false,
            message: "No metrics found for this device"
        });
    }

    return res.status(200).json({
        success: true,
        data: latestMetric
    });
}


// ======================================
// GET DEVICE METRIC HISTORY
// ======================================

async function getDeviceMetrics(req, res) {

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

    const filter = {
        "device.device_id": deviceId
    };

    const history = await Metric.find(filter)
        .sort({ received_at: -1 })
        .limit(requestedLimit)
        .lean();

    if (history.length === 0) {
        return res.status(404).json({
            success: false,
            message: "No metrics found for this device"
        });
    }

    // Return oldest to newest, as before
    history.reverse();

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
