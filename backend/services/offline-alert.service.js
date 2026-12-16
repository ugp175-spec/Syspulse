
const Device = require("../models/Device");
const Alert = require("../models/Alert");

const OFFLINE_THRESHOLD_MS = 15 * 1000;

async function checkOfflineDevices() {
    const offlineTime = new Date(
        Date.now() - OFFLINE_THRESHOLD_MS
    );

    const offlineDevices = await Device.find({
        lastSeen: { $lt: offlineTime },
        owner: { $ne: null }
    }).select("_id owner deviceId name hostname lastSeen").lean();

    for (const device of offlineDevices) {
        const existingAlert = await Alert.findOne({
            device: device._id,
            metricType: "device_offline",
            sourceKey: "connection",
            status: "active"
        });

        if (existingAlert) continue;

        try {
            await Alert.create({
                user: device.owner,
                device: device._id,
                deviceId: device.deviceId,
                metricType: "device_offline",
                sourceKey: "connection",
                severity: "warning",
                title: "DEVICE OFFLINE",
                message: `${device.name || device.hostname || device.deviceId} has stopped sending monitoring data.`,
                value: null,
                threshold: null
            });

            console.log(
                `[ALERT] Device offline: ${device.deviceId}`
            );

        } catch (error) {
            if (error.code !== 11000) {
                console.error(
                    "Offline alert error:",
                    error.message
                );
            }
        }
    }
}

async function resolveDeviceOfflineAlert(deviceId) {
    const device = await Device.findOne({ deviceId })
        .select("_id")
        .lean();

    if (!device) return;

    const result = await Alert.updateOne(
        {
            device: device._id,
            metricType: "device_offline",
            sourceKey: "connection",
            status: "active"
        },
        {
            $set: {
                status: "resolved",
                resolvedAt: new Date()
            }
        }
    );

    if (result.modifiedCount > 0) {
        console.log(
            `[ALERT RESOLVED] Device online: ${deviceId}`
        );
    }
}

module.exports = {
    checkOfflineDevices,
    resolveDeviceOfflineAlert
};
