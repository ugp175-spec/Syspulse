
const express = require("express");

const router = express.Router();

const {
    createMonitoredService,
    updateMonitoredService,
    getMonitoredServices,
    getMonitoredServiceById,
    deleteMonitoredService,
    getServiceHistory,
    getServiceStats
} = require("../controllers/monitoredServices.controller");

const {
    getBrowserPerformanceHistory
} = require("../controllers/browserPerformance.controller");

const {
    authenticateUser
} = require("../middleware/userAuth");

// All routes require user authentication
router.use(authenticateUser);


// ======================================
// CREATE A SERVICE
// ======================================

router.post("/", createMonitoredService);


// ======================================
// GET ALL USER SERVICES
// ======================================

router.get("/", getMonitoredServices);


// ======================================
// UPDATE A SERVICE
// ======================================

router.put("/:serviceId", updateMonitoredService);


// ======================================
// GET SERVICE MONITORING HISTORY
// ======================================

router.get(
    "/:serviceId/history",
    getServiceHistory
);


// ======================================
// GET SERVICE UPTIME STATISTICS
// ======================================

router.get(
    "/:serviceId/stats",
    getServiceStats
);


// ======================================
// GET BROWSER PERFORMANCE HISTORY
// ======================================

router.get(
    "/:serviceId/browser-performance",
    getBrowserPerformanceHistory
);


// ======================================
// GET ONE SERVICE
// ======================================

router.get("/:serviceId", getMonitoredServiceById);


// ======================================
// DELETE A SERVICE
// ======================================

router.delete("/:serviceId", deleteMonitoredService);


module.exports = router;
