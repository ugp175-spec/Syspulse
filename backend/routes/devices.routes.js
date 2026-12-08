
const express = require("express");

const router = express.Router();

const {
    getDevices,
    getDeviceById,
    getDeviceLatestMetrics,
    getDeviceMetrics
} = require("../controllers/metrics.controller");


// List all devices
router.get("/", getDevices);

// Get one device's information
router.get("/:deviceId", getDeviceById);

// Get the latest metrics of one device
router.get(
    "/:deviceId/metrics/latest",
    getDeviceLatestMetrics
);

// Get metric history of one device
router.get(
    "/:deviceId/metrics",
    getDeviceMetrics
);

module.exports = router;
