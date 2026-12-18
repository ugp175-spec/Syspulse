
const mongoose = require("mongoose");

const metricSchema = new mongoose.Schema(
    {
        timestamp: {
            type: String,
            required: true
        },

        device: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        cpu: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        memory: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        disks: {
            type: [mongoose.Schema.Types.Mixed],
            required: true
        },

        network: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        // Supports both the old process array and new analytics object
        processes: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        received_at: {
            type: Date,
            default: Date.now
        }
    }
);

// Find metric history for a particular device efficiently
metricSchema.index({
    "device.device_id": 1,
    received_at: -1
});

module.exports = mongoose.model("Metric", metricSchema);
