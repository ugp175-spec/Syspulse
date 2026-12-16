
const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        device: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Device",
            required: true
        },

        deviceId: {
            type: String,
            required: true,
            trim: true
        },

        metricType: {
            type: String,
            enum: ["cpu", "memory", "disk", "device_offline"],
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

// Only one active alert per device and metric source.
alertSchema.index(
    {
        device: 1,
        metricType: 1,
        sourceKey: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: "active"
        }
    }
);

// Efficiently retrieve a user's recent alerts.
alertSchema.index({
    user: 1,
    createdAt: -1
});

module.exports = mongoose.model("Alert", alertSchema);
