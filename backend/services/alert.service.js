
const Alert = require("../models/Alert");
const Device = require("../models/Device");
const MonitoredService = require("../models/MonitoredService");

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

    const title = `API OFFLINE: ${service.name}`;

    const message =
        `${service.name} is unavailable. ` +
        `HTTP status: ${result.statusCode || "N/A"}. ` +
        `Error: ${result.error || "Server unavailable"}.`;

    if (existingAlert) {
        await Alert.findByIdAndUpdate(existingAlert._id, {
            $set: {
                message,
                lastTriggeredAt: new Date()
            }
        });

        return;
    }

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
        if (error.code !== 11000) {
            throw error;
        }
    }
}

async function processServicePerformanceAlert(service, result) {
    const sourceKey = "response_time";
    const WARNING_THRESHOLD = 1000;
    const CRITICAL_THRESHOLD = 2000;
    const REQUIRED_SLOW_CHECKS = 3;
    const REQUIRED_HEALTHY_CHECKS = 2;

    if (result.status !== "online") {
        return;
    }

    const responseTime = result.responseTimeMs;

    if (
        typeof responseTime !== "number" ||
        !Number.isFinite(responseTime)
    ) {
        return;
    }

    const isSlow = responseTime >= WARNING_THRESHOLD;

    const consecutiveSlowChecks = isSlow
        ? (service.consecutiveSlowChecks || 0) + 1
        : 0;

    const consecutiveHealthyChecks = isSlow
        ? 0
        : (service.consecutiveHealthyChecks || 0) + 1;

    await MonitoredService.updateOne(
        { _id: service._id },
        {
            $set: {
                consecutiveSlowChecks,
                consecutiveHealthyChecks
            }
        }
    );

    const existingAlert = await Alert.findOne({
        service: service._id,
        metricType: "service_slow",
        sourceKey,
        status: "active"
    });

    if (!isSlow) {
        if (
            existingAlert &&
            consecutiveHealthyChecks >= REQUIRED_HEALTHY_CHECKS
        ) {
            await Alert.findByIdAndUpdate(existingAlert._id, {
                $set: {
                    status: "resolved",
                    resolvedAt: new Date(),
                    message: `${service.name} response time has recovered.`
                }
            });

            await MonitoredService.updateOne(
                { _id: service._id },
                {
                    $set: {
                        consecutiveHealthyChecks: 0
                    }
                }
            );

            console.log(
                `[SysPulse] API performance recovered: ${service.name}`
            );
        }

        return;
    }

    if (consecutiveSlowChecks < REQUIRED_SLOW_CHECKS) {
        return;
    }

    const severity = responseTime >= CRITICAL_THRESHOLD
        ? "critical"
        : "warning";

    const title = severity === "critical"
        ? `API PERFORMANCE CRITICAL: ${service.name}`
        : `API RESPONSE SLOW: ${service.name}`;

    const message =
        `${service.name} response time is ${responseTime} ms. ` +
        `Threshold: ${WARNING_THRESHOLD} ms.`;

    if (existingAlert) {
        await Alert.findByIdAndUpdate(existingAlert._id, {
            $set: {
                severity,
                title,
                message,
                value: responseTime,
                threshold: WARNING_THRESHOLD,
                lastTriggeredAt: new Date()
            }
        });

        return;
    }

    try {
        await Alert.create({
            user: service.owner,
            service: service._id,
            metricType: "service_slow",
            sourceKey,
            severity,
            title,
            message,
            value: responseTime,
            threshold: WARNING_THRESHOLD
        });

        console.log(
            `[SysPulse] API performance alert created: ${service.name}`
        );

    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }
    }
}

async function processServiceSecurityAlerts(service, result) {

    async function updateSecurityAlert({
        metricType,
        sourceKey,
        severity,
        title,
        message,
        value = null,
        threshold = null
    }) {
        const existingAlert = await Alert.findOne({
            service: service._id,
            metricType,
            sourceKey,
            status: "active"
        });

        if (!severity) {
            if (existingAlert) {
                await Alert.findByIdAndUpdate(existingAlert._id, {
                    $set: {
                        status: "resolved",
                        resolvedAt: new Date(),
                        message
                    }
                });

                console.log(
                    `[SysPulse] Security alert recovered: ${service.name} - ${metricType}`
                );
            }

            return;
        }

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
                user: service.owner,
                service: service._id,
                metricType,
                sourceKey,
                severity,
                title,
                message,
                value,
                threshold
            });

            console.log(
                `[SysPulse] Security alert created: ${service.name} - ${metricType}`
            );

        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }
        }
    }

    // ======================================
    // DNS FAILURE ALERTS
    // ======================================

    const dnsStatus = result.dns?.status;

    if (dnsStatus === "failed") {
        await updateSecurityAlert({
            metricType: "dns_failure",
            sourceKey: "dns",
            severity: "critical",
            title: `DNS FAILURE: ${service.name}`,
            message:
                `DNS resolution failed for ${service.url}. ` +
                `Error: ${result.dns.error || "Unknown DNS error"}`
        });

    } else if (dnsStatus === "resolved") {
        await updateSecurityAlert({
            metricType: "dns_failure",
            sourceKey: "dns",
            severity: null,
            title: "",
            message: `${service.name} DNS resolution has recovered.`
        });
    }

    // ======================================
    // SSL CERTIFICATE ALERTS
    // ======================================

    if (result.ssl?.status === "invalid") {
        await updateSecurityAlert({
            metricType: "ssl_invalid",
            sourceKey: "ssl",
            severity: "critical",
            title: `SSL CERTIFICATE INVALID: ${service.name}`,
            message:
                `The SSL certificate for ${service.url} is invalid. ` +
                `Error: ${result.ssl.error || "Certificate validation failed"}.`
        });

        await updateSecurityAlert({
            metricType: "ssl_expiring",
            sourceKey: "ssl",
            severity: null,
            title: "",
            message:
                `${service.name} SSL expiry alert cleared because the certificate is invalid.`
        });

        return;
    }

    if (result.ssl?.status !== "valid") {
        return;
    }

    await updateSecurityAlert({
        metricType: "ssl_invalid",
        sourceKey: "ssl",
        severity: null,
        title: "",
        message: `${service.name} SSL certificate is valid again.`
    });

    const daysRemaining = result.ssl.daysRemaining;

    if (!Number.isFinite(daysRemaining)) {
        return;
    }

    let severity = null;

    if (daysRemaining <= 7) {
        severity = "critical";
    } else if (daysRemaining <= 30) {
        severity = "warning";
    }

    await updateSecurityAlert({
        metricType: "ssl_expiring",
        sourceKey: "ssl",
        severity,
        title: severity
            ? `SSL CERTIFICATE EXPIRING: ${service.name}`
            : "",
        message: severity
            ? `SSL certificate for ${service.url} expires in ${daysRemaining} days.`
            : `${service.name} SSL certificate expiry is no longer within the warning period.`,
        value: daysRemaining,
        threshold: severity === "critical" ? 7 : 30
    });
}

module.exports = {
    processMetricAlerts,
    processServiceAlert,
    processServicePerformanceAlert,
    processServiceSecurityAlerts
};
