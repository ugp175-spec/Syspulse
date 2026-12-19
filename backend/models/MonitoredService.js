
const mongoose = require("mongoose");

const monitoredServiceSchema = new mongoose.Schema(
    {
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        url: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2048
        },

        method: {
            type: String,
            enum: ["GET", "HEAD"],
            default: "GET"
        },

        intervalSeconds: {
            type: Number,
            default: 30,
            min: 30
        },

        timeoutMs: {
            type: Number,
            default: 10000,
            min: 1000,
            max: 30000
        },

        status: {
            type: String,
            enum: ["pending", "online", "offline"],
            default: "pending",
            index: true
        },

        lastCheckedAt: {
            type: Date,
            default: null
        },

        lastSuccessAt: {
            type: Date,
            default: null
        },

        lastResponseTimeMs: {
            type: Number,
            default: null
        },

        lastStatusCode: {
            type: Number,
            default: null
        },

        consecutiveFailures: {
            type: Number,
            default: 0
        },

        consecutiveSlowChecks: {
            type: Number,
            default: 0
        },

        consecutiveHealthyChecks: {
            type: Number,
            default: 0
        },

        // Latest DNS monitoring result
        dns: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        // Latest SSL certificate result
        ssl: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    {
        timestamps: true
    }
);

monitoredServiceSchema.index({
    owner: 1,
    createdAt: -1
});

monitoredServiceSchema.index(
    { owner: 1, url: 1 },
    { unique: true }
);

module.exports = mongoose.model(
    "MonitoredService",
    monitoredServiceSchema
);
