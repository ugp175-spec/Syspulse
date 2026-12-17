
const mongoose = require("mongoose");
const Alert = require("../models/Alert");

// ======================================
// GET ALL ALERTS OF LOGGED-IN USER
// ======================================

async function getAlerts(req, res) {
    const { status, severity, deviceId } = req.query;

    const filter = {
        user: req.userId
    };

    if (status) {
        if (!["active", "resolved"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid alert status"
            });
        }

        filter.status = status;
    }

    if (severity) {
        if (!["warning", "critical"].includes(severity)) {
            return res.status(400).json({
                success: false,
                message: "Invalid alert severity"
            });
        }

        filter.severity = severity;
    }

    if (deviceId) {
        filter.deviceId = deviceId;
    }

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
            message: "Limit must be between 1 and 100"
        });
    }

    const alerts = await Alert.find(filter)
        .sort({ createdAt: -1 })
        .limit(requestedLimit)
        .populate("device", "name hostname os")
        .populate("service", "name url status")
        .lean();

    return res.status(200).json({
        success: true,
        total_alerts: alerts.length,
        alerts
    });
}


// ======================================
// GET ALERT SUMMARY
// ======================================

async function getAlertSummary(req, res) {
    const summary = await Alert.aggregate([
        {
            $match: {
                user: new mongoose.Types.ObjectId(req.userId),
                status: "active"
            }
        },
        {
            $group: {
                _id: "$severity",
                count: {
                    $sum: 1
                }
            }
        }
    ]);

    const result = {
        active: 0,
        warning: 0,
        critical: 0
    };

    summary.forEach(item => {
        result[item._id] = item.count;
        result.active += item.count;
    });

    return res.status(200).json({
        success: true,
        summary: result
    });
}


// ======================================
// RESOLVE ALERT MANUALLY
// ======================================

async function resolveAlert(req, res) {
    const { alertId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(alertId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid alert ID"
        });
    }

    const alert = await Alert.findOneAndUpdate(
        {
            _id: alertId,
            user: req.userId,
            status: "active"
        },
        {
            $set: {
                status: "resolved",
                resolvedAt: new Date()
            }
        },
        {
            new: true
        }
    )
        .populate("device", "name hostname os")
        .populate("service", "name url status")
        .lean();

    if (!alert) {
        return res.status(404).json({
            success: false,
            message: "Active alert not found"
        });
    }

    return res.status(200).json({
        success: true,
        message: "Alert resolved successfully",
        alert
    });
}


module.exports = {
    getAlerts,
    getAlertSummary,
    resolveAlert
};
