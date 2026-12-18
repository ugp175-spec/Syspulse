
const express = require("express");

const router = express.Router();

const {
    claimDevice
} = require("../controllers/devices.controller");

const {
    getDevices,
    getDeviceById,
    getDeviceLatestMetrics,
    getDeviceMetrics,
    getDeviceDiskHistory
} = require("../controllers/metrics.controller");

const {
    authenticateUser
} = require("../middleware/userAuth");

const {
    requireDeviceOwnership
} = require("../middleware/requireDeviceOwnership");


// Claim a device
router.post(
    "/claim",
    authenticateUser,
    claimDevice
);


// List devices belonging to logged-in user
router.get(
    "/",
    authenticateUser,
    getDevices
);


// Get one owned device
router.get(
    "/:deviceId",
    authenticateUser,
    requireDeviceOwnership,
    getDeviceById
);


// Get latest metrics of an owned device
router.get(
    "/:deviceId/metrics/latest",
    authenticateUser,
    requireDeviceOwnership,
    getDeviceLatestMetrics
);


// Get metric history of an owned device
router.get(
    "/:deviceId/metrics",
    authenticateUser,
    requireDeviceOwnership,
    getDeviceMetrics
);

// Get one hour of disk history for an owned device
router.get(
    "/:deviceId/disk-history",
    authenticateUser,
    requireDeviceOwnership,
    getDeviceDiskHistory
);

module.exports = router;
