
const Device = require("../models/Device");

const requireDeviceOwnership = async (req, res, next) => {
    try {
        const device = await Device.findOne({
            deviceId: req.params.deviceId,
            owner: req.userId
        });

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device not found or access denied"
            });
        }

        req.ownedDevice = device;

        next();

    } catch (error) {
        console.error("Device ownership error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not verify device ownership"
        });
    }
};

module.exports = { requireDeviceOwnership };
