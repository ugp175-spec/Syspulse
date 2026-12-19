
const mongoose = require("mongoose");

const serviceCheckSchema = new mongoose.Schema(
    {
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        service: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MonitoredService",
            required: true,
            index: true
        },

        checkedAt: {
            type: Date,
            default: Date.now,
            required: true
        },

        status: {
            type: String,
            enum: ["online", "offline"],
            required: true
        },

        responseTimeMs: {
            type: Number,
            default: null,
            min: 0
        },

        statusCode: {
            type: Number,
            default: null
        },

        method: {
            type: String,
            enum: ["GET", "HEAD"],
            required: true
        },

        error: {
            type: String,
            default: null
        },

        // DNS monitoring information
        dns: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        // SSL certificate information
        ssl: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Retrieve a service's history in newest-first order
serviceCheckSchema.index({
    service: 1,
    checkedAt: -1
});

// Retrieve a user's monitoring history
serviceCheckSchema.index({
    owner: 1,
    checkedAt: -1
});

module.exports = mongoose.model(
    "ServiceCheck",
    serviceCheckSchema
);
