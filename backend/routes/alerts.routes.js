
const express = require("express");

const router = express.Router();

const {
    getAlerts,
    getAlertSummary,
    resolveAlert
} = require("../controllers/alerts.controller");

const {
    authenticateUser
} = require("../middleware/userAuth");

// All alert routes require user authentication
router.use(authenticateUser);

// Get alert summary
router.get("/summary", getAlertSummary);

// Get alerts
router.get("/", getAlerts);

// Resolve an alert
router.patch("/:alertId/resolve", resolveAlert);

module.exports = router;
