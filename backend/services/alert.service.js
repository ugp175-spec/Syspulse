
const Alert = require("../models/Alert");
const Device = require("../models/Device");

const THRESHOLDS = {
    cpu: {
        warning: 80,
        critical: 90,
        recovery: 75,
        criticalRecovery: 85
    },

    memory: {
        warning: 80,
        critical: 90,
        recovery: 75,
        criticalRecovery: 85
    },

    disk: {
        warning: 85,
        critical: 95,
        recovery: 80,
        criticalRecovery: 90
    }
};

function getSeverity(value, thresholds, existingAlert) {
    if (value >= thresholds.critical) {
        return "critical";
    }

    if (value >= thresholds.warning) {
        return "warning";
    }

    if (
        existingAlert?.severity === "critical" &&
        value >= thresholds.criticalRecovery
    ) {
        return "critical";
    }

    if (
        existingAlert &&
        value >= thresholds.recovery
    ) {
        return "warning";
    }

    return null;
}

async function processMetricAlert({
    device,
    metricType,
    sourceKey,
    value
}) {
    if (!Number.isFinite(value)) {
        return;
    }

    const thresholds = THRESHOLDS[metricType];

    if (!thresholds) {
        return;
    }

    const existingAlert = await Alert.findOne({
        device: device._id,
        metricType,
        sourceKey,
        status: "active"
    });

    const severity = getSeverity(
        value,
        thresholds,
        existingAlert
    );

    if (!severity) {
        if (existingAlert) {
            await Alert.findByIdAndUpdate(existingAlert._id, {
                $set: {
                    status: "resolved",
                    resolvedAt: new Date(),
                    value
                }
            });
        }

        return;
    }

    const threshold = severity === "critical"
        ? thresholds.critical
        : thresholds.warning;

    const title = `${metricType.toUpperCase()} ${severity.toUpperCase()}`;

    const message =
        `${metricType.toUpperCase()} usage is ${value.toFixed(1)}%. ` +
        `The ${severity} threshold is ${threshold}%.`;

    if (existingAlert) {
        await Alert.findByIdAndUpdate(existingAlert._id, {
            $set: {
                severity,
                title,
                message,
                value,
                threshold,
                lastTriggeredAt: new Date()
            }
        });

        return;
    }

    try {
        await Alert.create({
            user: device.owner,
            device: device._id,
            deviceId: device.deviceId,
            metricType,
            sourceKey,
            severity,
            title,
            message,
            value,
            threshold
        });
    } catch (error) {
        // Another incoming report may have created this alert
        // at almost the same time.
        if (error.code !== 11000) {
            throw error;
        }
    }
}

async function processMetricAlerts(deviceId, metrics) {
    const device = await Device.findOne({
        deviceId
    })
        .select("_id owner deviceId")
        .lean();

    // Don't create alerts for devices that haven't been claimed.
    if (!device) {
        return;
    }

    const checks = [];

    const cpuUsage = metrics.cpu?.overall_usage_percent;

    if (Number.isFinite(cpuUsage)) {
        checks.push(
            processMetricAlert({
                device,
                metricType: "cpu",
                sourceKey: "overall",
                value: cpuUsage
            })
        );
    }

    const memoryUsage = metrics.memory?.usage_percent;

    if (Number.isFinite(memoryUsage)) {
        checks.push(
            processMetricAlert({
                device,
                metricType: "memory",
                sourceKey: "overall",
                value: memoryUsage
            })
        );
    }

    if (Array.isArray(metrics.disks)) {
        metrics.disks.forEach((disk, index) => {
            const diskUsage = disk.usage_percent;

            if (!Number.isFinite(diskUsage)) {
                return;
            }

            const sourceKey =
                disk.mountpoint ||
                disk.device ||
                `disk-${index}`;

            checks.push(
                processMetricAlert({
                    device,
                    metricType: "disk",
                    sourceKey,
                    value: diskUsage
                })
            );
        });
    }

    await Promise.all(checks);
}

async function processServiceAlert(service, result) {

    const sourceKey = "availability";

    const existingAlert = await Alert.findOne({
        service: service._id,
        metricType: "service_offline",
        sourceKey,
        status: "active"
    });

    // ======================================
    // SERVICE RECOVERED
    // ======================================

    if (result.status === "online") {

        if (existingAlert) {
            await Alert.findByIdAndUpdate(existingAlert._id, {
                $set: {
                    status: "resolved",
                    resolvedAt: new Date(),
                    message: `${service.name} is back online.`
                }
            });

            console.log(
                `[SysPulse] Recovery alert: ${service.name}`
            );
        }

        return;
    }

    // ======================================
    // SERVICE OFFLINE
    // ======================================

    const title = `API OFFLINE: ${service.name}`;

    const message =
        `${service.name} is unavailable. ` +
        `HTTP status: ${result.statusCode || "N/A"}. ` +
        `Error: ${result.error || "Server unavailable"}.`;

    // Update existing alert instead of creating duplicates
    if (existingAlert) {

        await Alert.findByIdAndUpdate(existingAlert._id, {
            $set: {
                message,
                lastTriggeredAt: new Date()
            }
        });

        return;
    }

    // Create a new alert
    try {

        await Alert.create({
            user: service.owner,
            service: service._id,
            metricType: "service_offline",
            sourceKey,
            severity: "critical",
            title,
            message
        });

        console.log(
            `[SysPulse] API outage alert created: ${service.name}`
        );

    } catch (error) {

        // Handle simultaneous checks creating the same alert
        if (error.code !== 11000) {
            throw error;
        }
    }
}


module.exports = {
    processMetricAlerts,
    processServiceAlert
};
