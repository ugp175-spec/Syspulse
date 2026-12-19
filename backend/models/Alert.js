
const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        // Device alerts use this field.
        device: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Device",
            default: null
        },

        deviceId: {
            type: String,
            trim: true,
            default: null
        },

        // API/server alerts use this field.
        service: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MonitoredService",
            default: null
        },

        metricType: {
            type: String,
            enum: [
                "cpu",
                "memory",
                "disk",
                "device_offline",
                "service_offline",
                "service_slow",
                "ssl_expiring",
                "ssl_invalid",
                "dns_failure"
            ],
            required: true
        },

        sourceKey: {
            type: String,
            default: "overall"
        },

        severity: {
            type: String,
            enum: ["warning", "critical"],
            required: true
        },

        title: {
            type: String,
            required: true
        },

        message: {
            type: String,
            required: true
        },

        value: {
            type: Number,
            default: null
        },

        threshold: {
            type: Number,
            default: null
        },

        status: {
            type: String,
            enum: ["active", "resolved"],
            default: "active",
            index: true
        },

        resolvedAt: {
            type: Date,
            default: null
        },

        lastTriggeredAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// One active alert per device and metric source.
alertSchema.index(
    {
        device: 1,
        metricType: 1,
        sourceKey: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "active",
            device: { $exists: true }
        }
    }
);

// One active alert per monitored service and alert source.
alertSchema.index(
    {
        service: 1,
        metricType: 1,
        sourceKey: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "active",
            service: { $exists: true }
        }
    }
);

// Efficiently retrieve a user's recent alerts.
alertSchema.index({
    user: 1,
    createdAt: -1
});

module.exports = mongoose.model("Alert", alertSchema);
