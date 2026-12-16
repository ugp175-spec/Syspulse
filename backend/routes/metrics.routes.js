
const express = require("express");

const router = express.Router();

const {
    receiveMetrics,
    getLatestMetrics,
    getMetricsCount
} = require("../controllers/metrics.controller");

const {
    authenticateDevice
} = require("../middleware/deviceAuth");

const {
    authenticateUser
} = require("../middleware/userAuth");


// Python agent sends metrics using device authentication
router.post(
    "/",
    authenticateDevice,
    receiveMetrics
);


// Dashboard reads metrics using user authentication
router.get(
    "/latest",
    authenticateUser,
    getLatestMetrics
);

router.get(
    "/count",
    authenticateUser,
    getMetricsCount
);

module.exports = router;
