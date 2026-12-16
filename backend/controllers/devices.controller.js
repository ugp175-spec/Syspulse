
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const Device = require("../models/Device");
const Metric = require("../models/Metric");

const keysFile = path.join(
    __dirname,
    "..",
    "data",
    "device-keys.json"
);

function verifyDeviceKey(deviceId, apiKey) {
    if (!fs.existsSync(keysFile)) {
        return false;
    }

    const deviceKeys = JSON.parse(
        fs.readFileSync(keysFile, "utf8")
    );

    const storedHash = deviceKeys[deviceId];

    if (!storedHash) {
        return false;
    }

    const submittedHash = crypto
        .createHash("sha256")
        .update(apiKey)
        .digest("hex");

    const submittedBuffer = Buffer.from(
        submittedHash,
        "hex"
    );

    const storedBuffer = Buffer.from(
        storedHash,
        "hex"
    );

    return (
        submittedBuffer.length === storedBuffer.length &&
        crypto.timingSafeEqual(
            submittedBuffer,
            storedBuffer
        )
    );
}


// Claim a device for the logged-in user
async function claimDevice(req, res) {
    try {
        const { deviceId, apiKey, name } = req.body;

        if (!deviceId || !apiKey || !name) {
            return res.status(400).json({
                success: false,
                message: "Device ID, API key and name are required"
            });
        }

        const normalizedDeviceId = deviceId.trim();
        const normalizedName = name.trim();

        if (!normalizedDeviceId || !normalizedName) {
            return res.status(400).json({
                success: false,
                message: "Device ID and name cannot be empty"
            });
        }

        // Check if another user has already claimed it
        const existingDevice = await Device.findOne({
            deviceId: normalizedDeviceId
        });

        if (existingDevice) {
            return res.status(409).json({
                success: false,
                message: "Device is already claimed"
            });
        }

        // Verify the device API key
        const isValidKey = verifyDeviceKey(
            normalizedDeviceId,
            apiKey
        );

        if (!isValidKey) {
            return res.status(401).json({
                success: false,
                message: "Invalid device ID or API key"
            });
        }

        // Get the latest device information reported by the agent
        const latestMetric = await Metric.findOne({
            "device.device_id": normalizedDeviceId
        })
            .sort({ received_at: -1 })
            .lean();

        const deviceInfo = latestMetric?.device || {};

        // Create the ownership record
       const device = await Device.create({
            deviceId: normalizedDeviceId,
            owner: req.userId,
            name: normalizedName,
            hostname: deviceInfo.hostname || "",
            os: deviceInfo.operating_system || deviceInfo.os || "",
            lastSeen: latestMetric?.received_at || null
        });

        return res.status(201).json({
            success: true,
            message: "Device claimed successfully",
            device: {
                deviceId: device.deviceId,
                name: device.name,
                hostname: device.hostname,
                os: device.os,
                lastSeen: device.lastSeen
            }
        });

    } catch (error) {
        // Also handles simultaneous claim attempts
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Device is already claimed"
            });
        }

        console.error("Device claim error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not claim device"
        });
    }
}


module.exports = {
    claimDevice
};
