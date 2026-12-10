
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const keysFile = path.join(
    __dirname,
    "..",
    "data",
    "device-keys.json"
);


function hashApiKey(apiKey) {

    return crypto
        .createHash("sha256")
        .update(apiKey)
        .digest("hex");

}


function authenticateDevice(req, res, next) {

    try {

        // Read device credentials from request headers
        const deviceId = req.get("x-device-id");
        const apiKey = req.get("x-api-key");

        // Check required headers
        if (!deviceId || !apiKey) {

            return res.status(401).json({
                success: false,
                message: "Device ID and API key are required"
            });

        }

        // Check that device information exists in request body
        const bodyDeviceId = req.body?.device?.device_id;

        if (!bodyDeviceId || bodyDeviceId !== deviceId) {

            return res.status(401).json({
                success: false,
                message: "Device identity mismatch"
            });

        }

        // Check whether the authorised keys file exists
        if (!fs.existsSync(keysFile)) {

            return res.status(401).json({
                success: false,
                message: "Device is not authorised"
            });

        }

        // Read authorised device hashes
        const deviceKeys = JSON.parse(
            fs.readFileSync(keysFile, "utf8")
        );

        const storedHash = deviceKeys[deviceId];

        if (!storedHash) {

            return res.status(401).json({
                success: false,
                message: "Device is not authorised"
            });

        }

        // Hash the submitted key
        const submittedHash = hashApiKey(apiKey);

        const submittedBuffer = Buffer.from(
            submittedHash,
            "hex"
        );

        const storedBuffer = Buffer.from(
            storedHash,
            "hex"
        );

        // Compare hashes safely
        if (
            submittedBuffer.length !== storedBuffer.length ||
            !crypto.timingSafeEqual(
                submittedBuffer,
                storedBuffer
            )
        ) {

            return res.status(401).json({
                success: false,
                message: "Invalid device credentials"
            });

        }

        // Device is authorised
        req.deviceId = deviceId;

        next();

    } catch (error) {

        console.error("Device authentication error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Authentication service error"
        });

    }

}


module.exports = {
    authenticateDevice
};
