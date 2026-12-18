
const mongoose = require("mongoose");
const MonitoredService = require("../models/MonitoredService");
const {
    validateServiceUrl
} = require("../utils/urlValidator");

const ServiceCheck = require("../models/ServiceCheck");


// ======================================
// CREATE A MONITORED SERVICE
// ======================================

async function createMonitoredService(req, res) {
    try {
        const {
            name,
            url,
            method = "GET",
            intervalSeconds = 30,
            timeoutMs = 10000
        } = req.body;

        if (
            typeof name !== "string" ||
            typeof url !== "string" ||
            !name.trim() ||
            !url.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Service name and URL are required"
            });
        }

        if (name.trim().length > 100 || url.trim().length > 2048) {
            return res.status(400).json({
                success: false,
                message: "Service name or URL is too long"
            });
        }

        try {
            await validateServiceUrl(url.trim());
        } catch (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError.message
            });
        }

        if (!["GET", "HEAD"].includes(method)) {
            return res.status(400).json({
                success: false,
                message: "Method must be GET or HEAD"
            });
        }

        if (
            !Number.isInteger(intervalSeconds) ||
            intervalSeconds < 30
        ) {
            return res.status(400).json({
                success: false,
                message: "Monitoring interval must be at least 30 seconds"
            });
        }

        if (
            !Number.isInteger(timeoutMs) ||
            timeoutMs < 1000 ||
            timeoutMs > 30000
        ) {
            return res.status(400).json({
                success: false,
                message: "Timeout must be between 1000 and 30000 ms"
            });
        }

        const service = await MonitoredService.create({
            owner: req.userId,
            name: name.trim(),
            url: url.trim(),
            method,
            intervalSeconds,
            timeoutMs
        });

        return res.status(201).json({
            success: true,
            message: "Service added successfully",
            service
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You are already monitoring this URL"
            });
        }

        console.error("Create monitored service error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not create monitored service"
        });
    }
}


// ======================================
// GET ALL USER SERVICES
// ======================================

async function getMonitoredServices(req, res) {
    try {
        const services = await MonitoredService.find({
            owner: req.userId
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: services.length,
            services
        });

    } catch (error) {
        console.error("Get monitored services error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not fetch monitored services"
        });
    }
}


// ======================================
// GET ONE MONITORED SERVICE
// ======================================

async function getMonitoredServiceById(req, res) {
    try {
        const { serviceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID"
            });
        }

        const service = await MonitoredService.findOne({
            _id: serviceId,
            owner: req.userId
        });

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Monitored service not found"
            });
        }

        return res.status(200).json({
            success: true,
            service
        });

    } catch (error) {
        console.error("Get monitored service error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not fetch monitored service"
        });
    }
}


// ======================================
// DELETE A MONITORED SERVICE
// ======================================

async function deleteMonitoredService(req, res) {
    try {
        const { serviceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID"
            });
        }

        const service = await MonitoredService.findOneAndDelete({
            _id: serviceId,
            owner: req.userId
        });

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Monitored service not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Monitored service deleted successfully"
        });

    } catch (error) {
        console.error("Delete monitored service error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not delete monitored service"
        });
    }
}


// ======================================
// GET SERVICE CHECK HISTORY
// ======================================

async function getServiceHistory(req, res) {
    try {
        const { serviceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID"
            });
        }

        const service = await MonitoredService.findOne({
            _id: serviceId,
            owner: req.userId
        });

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Monitored service not found"
            });
        }

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 50, 1),
            200
        );

        const history = await ServiceCheck.find({
            service: serviceId,
            owner: req.userId
        })
            .sort({ checkedAt: -1 })
            .limit(limit)
            .lean();

        return res.status(200).json({
            success: true,
            count: history.length,
            history
        });

    } catch (error) {
        console.error("Service history error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not fetch service history"
        });
    }
}


// ======================================
// GET UPTIME AND PERFORMANCE STATISTICS
// ======================================

async function getServiceStats(req, res) {
    try {
        const { serviceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID"
            });
        }

        const service = await MonitoredService.findOne({
            _id: serviceId,
            owner: req.userId
        }).lean();

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Monitored service not found"
            });
        }

        const hours = Math.min(
            Math.max(parseInt(req.query.hours, 10) || 24, 1),
            720
        );

        const startTime = new Date(
            Date.now() - hours * 60 * 60 * 1000
        );

        const stats = await ServiceCheck.aggregate([
            {
                $match: {
                    service: service._id,
                    owner: service.owner,
                    checkedAt: { $gte: startTime }
                }
            },
            {
                $group: {
                    _id: null,

                    totalChecks: {
                        $sum: 1
                    },

                    successfulChecks: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "online"] },
                                1,
                                0
                            ]
                        }
                    },

                    failedChecks: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "offline"] },
                                1,
                                0
                            ]
                        }
                    },

                    averageResponseTimeMs: {
                        $avg: "$responseTimeMs"
                    },

                    minimumResponseTimeMs: {
                        $min: "$responseTimeMs"
                    },

                    maximumResponseTimeMs: {
                        $max: "$responseTimeMs"
                    },

                    // HEALTHY: response time below 1000 ms
                    healthyChecks: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "online"] },
                                        { $lt: ["$responseTimeMs", 1000] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    },

                    // WARNING: response time from 1000 to 1999 ms
                    warningChecks: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "online"] },
                                        { $gte: ["$responseTimeMs", 1000] },
                                        { $lt: ["$responseTimeMs", 2000] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    },

                    // CRITICAL: response time 2000 ms or above
                    criticalChecks: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "online"] },
                                        { $gte: ["$responseTimeMs", 2000] }
                                    ]
                                },
                                1,
                                0
                            ]
                        }
                    }
                }
            }
        ]);

        const data = stats[0] || {
            totalChecks: 0,
            successfulChecks: 0,
            failedChecks: 0,
            averageResponseTimeMs: null,
            minimumResponseTimeMs: null,
            maximumResponseTimeMs: null,
            healthyChecks: 0,
            warningChecks: 0,
            criticalChecks: 0
        };

        const uptimePercentage = data.totalChecks > 0
            ? Number(
                (
                    data.successfulChecks /
                    data.totalChecks *
                    100
                ).toFixed(2)
            )
            : null;

        return res.status(200).json({
            success: true,
            periodHours: hours,
            uptimePercentage,
            statistics: data
        });

    } catch (error) {
        console.error("Service statistics error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not fetch service statistics"
        });
    }
}


// ======================================
// EXPORT CONTROLLER FUNCTIONS
// ======================================

module.exports = {
    createMonitoredService,
    getMonitoredServices,
    getMonitoredServiceById,
    deleteMonitoredService,
    getServiceHistory,
    getServiceStats
};
