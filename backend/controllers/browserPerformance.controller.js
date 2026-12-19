const mongoose = require("mongoose");

const MonitoredService = require("../models/MonitoredService");
const BrowserPerformanceCheck = require("../models/BrowserPerformanceCheck");

async function getBrowserPerformanceHistory(req, res) {
    try {
        const { serviceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID"
            });
        }

        // Verify that this service belongs to the logged-in user.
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

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 50, 1),
            200
        );

        const checks = await BrowserPerformanceCheck.find({
            service: service._id,
            owner: req.userId
        })
            .sort({ checkedAt: -1 })
            .limit(limit)
            .lean();

        return res.status(200).json({
            success: true,
            count: checks.length,
            checks
        });

    } catch (error) {
        console.error(
            "Browser performance history error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Could not fetch browser performance history"
        });
    }
}

module.exports = {
    getBrowserPerformanceHistory
};
