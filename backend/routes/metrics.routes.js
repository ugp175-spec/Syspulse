
const express = require("express");

const router = express.Router();

const {
    receiveMetrics,
    getLatestMetrics,
    getMetricsCount
} = require("../controllers/metrics.controller");

// Receive monitoring data
router.post("/", receiveMetrics);

// Get latest monitoring data
router.get("/latest", getLatestMetrics);

// Get total records
router.get("/count", getMetricsCount);

module.exports = router;
