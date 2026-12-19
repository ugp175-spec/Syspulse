
const mongoose = require("mongoose");
const MonitoredService = require("../models/MonitoredService");
const ServiceCheck = require("../models/ServiceCheck");

const {
    validateServiceUrl
} = require("../utils/urlValidator");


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
            timeoutMs = 10000,
            browserMonitoringEnabled = false,
            browserMonitoringIntervalSeconds = 300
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

        if (
            name.trim().length > 100 ||
            url.trim().length > 2048
        ) {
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

        if (typeof browserMonitoringEnabled !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Browser monitoring enabled must be true or false"
            });
        }

        if (
            !Number.isInteger(browserMonitoringIntervalSeconds) ||
            browserMonitoringIntervalSeconds < 300
        ) {
            return res.status(400).json({
                success: false,
                message: "Browser monitoring interval must be at least 300 seconds"
            });
        }

        const service = await MonitoredService.create({
            owner: req.userId,
            name: name.trim(),
            url: url.trim(),
            method,
            intervalSeconds,
            timeoutMs,
            browserMonitoringEnabled,
            browserMonitoringIntervalSeconds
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
// UPDATE A MONITORED SERVICE
// ======================================

async function updateMonitoredService(req, res) {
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

        const {
            name,
            url,
            method,
            intervalSeconds,
            timeoutMs,
            browserMonitoringEnabled,
            browserMonitoringIntervalSeconds
        } = req.body;

        // Update service name
        if (name !== undefined) {
            if (
                typeof name !== "string" ||
                !name.trim() ||
                name.trim().length > 100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Service name must contain 1-100 characters"
                });
            }

            service.name = name.trim();
        }

        // Update and validate URL
        if (url !== undefined) {
            if (
                typeof url !== "string" ||
                !url.trim() ||
                url.trim().length > 2048
            ) {
                return res.status(400).json({
                    success: false,
                    message: "A valid service URL is required"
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

            service.url = url.trim();

            // Reset current uptime and security status.
            service.status = "pending";
            service.lastCheckedAt = null;
            service.lastSuccessAt = null;
            service.lastResponseTimeMs = null;
            service.lastStatusCode = null;
            service.consecutiveFailures = 0;
            service.consecutiveSlowChecks = 0;
            service.consecutiveHealthyChecks = 0;
            service.dns = null;
            service.ssl = null;
        }

        // Update HTTP method
        if (method !== undefined) {
            if (!["GET", "HEAD"].includes(method)) {
                return res.status(400).json({
                    success: false,
                    message: "Method must be GET or HEAD"
                });
            }

            service.method = method;
        }

        // Update normal monitoring interval
        if (intervalSeconds !== undefined) {
            if (
                !Number.isInteger(intervalSeconds) ||
                intervalSeconds < 30
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Monitoring interval must be at least 30 seconds"
                });
            }

            service.intervalSeconds = intervalSeconds;
        }

        // Update request timeout
        if (timeoutMs !== undefined) {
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

            service.timeoutMs = timeoutMs;
        }

        // Enable or disable browser monitoring
        if (browserMonitoringEnabled !== undefined) {
            if (typeof browserMonitoringEnabled !== "boolean") {
                return res.status(400).json({
                    success: false,
                    message: "Browser monitoring enabled must be true or false"
                });
            }

            service.browserMonitoringEnabled =
                browserMonitoringEnabled;
        }

        // Update browser monitoring interval
        if (browserMonitoringIntervalSeconds !== undefined) {
            if (
                !Number.isInteger(browserMonitoringIntervalSeconds) ||
                browserMonitoringIntervalSeconds < 300
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Browser monitoring interval must be at least 300 seconds"
                });
            }

            service.browserMonitoringIntervalSeconds =
                browserMonitoringIntervalSeconds;
        }

        // Make an enabled service eligible for a fresh browser check.
        if (
            url !== undefined ||
            browserMonitoringEnabled !== undefined ||
            browserMonitoringIntervalSeconds !== undefined
        ) {
            service.lastBrowserCheckedAt = null;
        }

        await service.save();

        return res.status(200).json({
            success: true,
            message: "Service updated successfully",
            service
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You are already monitoring this URL"
            });
        }

        console.error("Update monitored service error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not update monitored service"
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
    updateMonitoredService,
    getMonitoredServices,
    getMonitoredServiceById,
    deleteMonitoredService,
    getServiceHistory,
    getServiceStats
};
