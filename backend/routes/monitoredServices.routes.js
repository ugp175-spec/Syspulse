
const express = require("express");

const router = express.Router();

const {
    createMonitoredService,
    getMonitoredServices,
    getMonitoredServiceById,
    deleteMonitoredService,
    getServiceHistory,
    getServiceStats
} = require("../controllers/monitoredServices.controller");

const {
    authenticateUser
} = require("../middleware/userAuth");

// All routes require user authentication
router.use(authenticateUser);

// Add a service
router.post("/", createMonitoredService);

// Get all services
router.get("/", getMonitoredServices);


// Get service monitoring history
router.get(
    "/:serviceId/history",
    getServiceHistory
);

// Get service uptime statistics
router.get(
    "/:serviceId/stats",
    getServiceStats
);

// Get one service
router.get("/:serviceId", getMonitoredServiceById);

// Delete a service
router.delete("/:serviceId", deleteMonitoredService);

module.exports = router;
