
const Metric = require("../models/Metric");
const Device = require("../models/Device");
const { validateMetrics } = require("../validators/metrics.validator");
const { processMetricAlerts } = require("../services/alert.service");
const {
    resolveDeviceOfflineAlert
} = require("../services/offline-alert.service");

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

    // Process CPU, memory and disk alerts
    await processMetricAlerts(req.deviceId, savedMetric);

    // Update registered device information
    await Device.findOneAndUpdate(
        { deviceId: req.deviceId },
        {
            $set: {
                hostname: savedMetric.device.hostname || "",
                os:
                    savedMetric.device.operating_system ||
                    savedMetric.device.os ||
                    "",
                lastSeen: savedMetric.received_at
            }
        }
    );

    await resolveDeviceOfflineAlert(req.deviceId);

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

    const ownedDevices = await Device.find({
        owner: req.userId
    }).select("deviceId").lean();

    const ownedIds = ownedDevices.map(device => device.deviceId);

    if (deviceId && !ownedIds.includes(deviceId)) {
        return res.status(404).json({
            success: false,
            message: "Device not found"
        });
    }

    if (ownedIds.length === 0) {
        return res.status(404).json({
            success: false,
            message: "No devices registered"
        });
    }

    const filter = deviceId
        ? { "device.device_id": deviceId }
        : { "device.device_id": { $in: ownedIds } };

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

    const ownedDevices = await Device.find({
        owner: req.userId
    }).select("deviceId").lean();

    const ownedIds = ownedDevices.map(device => device.deviceId);

    const totalRecords = ownedIds.length === 0
        ? 0
        : await Metric.countDocuments({
            "device.device_id": { $in: ownedIds }
        });

    return res.status(200).json({
        success: true,
        total_records: totalRecords
    });
}


// ======================================
// GET ALL UNIQUE DEVICES
// ======================================

async function getDevices(req, res) {

    const ownedDevices = await Device.find({
        owner: req.userId
    }).lean();

    const deviceIds = ownedDevices.map(device => device.deviceId);

    const metricsData = deviceIds.length === 0
        ? []
        : await Metric.aggregate([
            {
                $match: {
                    "device.device_id": { $in: deviceIds }
                }
            },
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
            }
        ]);

    const metricsMap = new Map(
        metricsData.map(item => [item._id, item])
    );

    const devices = ownedDevices.map(ownedDevice => {

        const metrics = metricsMap.get(ownedDevice.deviceId);

        const lastSeen = metrics?.last_seen ||
            ownedDevice.lastSeen;

        const elapsedSeconds = lastSeen
            ? (Date.now() - new Date(lastSeen).getTime()) / 1000
            : null;

        return {
            device: {
                device_id: ownedDevice.deviceId,
                name: ownedDevice.name,
                hostname: ownedDevice.hostname,
                os: ownedDevice.os
            },

            first_seen: metrics?.first_seen || null,
            last_seen: lastSeen || null,

            records_in_database:
                metrics?.records_in_database || 0,

            reporting_status:
                elapsedSeconds === null
                    ? "never reported"
                    : elapsedSeconds <= 15
                        ? "recent"
                        : "stale"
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

    history.reverse();

    return res.status(200).json({
        success: true,
        device_id: deviceId,
        returned_records: history.length,
        data: history
    });
}


async function getDeviceDiskHistory(req, res) {
    const deviceId = req.params.deviceId;

    // Retrieve the last 1 hour of disk history
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const history = await Metric.find({
        "device.device_id": deviceId,
        received_at: { $gte: oneHourAgo }
    })
        .select("timestamp received_at disks")
        .sort({ received_at: 1 })
        .lean();

    return res.status(200).json({
        success: true,
        device_id: deviceId,
        returned_records: history.length,
        period: "1 hour",
        data: history
    });
}



// ======================================
// EXPORT CONTROLLERS
// ======================================

module.exports = {
    receiveMetrics,
    getLatestMetrics,
    getMetricsCount,
    getDevices,
    getDeviceById,
    getDeviceLatestMetrics,
    getDeviceMetrics,
    getDeviceDiskHistory
};