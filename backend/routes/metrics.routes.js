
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


// Device authentication is required before accepting metrics
router.post(
    "/",
    authenticateDevice,
    receiveMetrics
);


// These read endpoints are retained from Day 5
router.get("/latest", getLatestMetrics);

router.get("/count", getMetricsCount);


module.exports = router;
