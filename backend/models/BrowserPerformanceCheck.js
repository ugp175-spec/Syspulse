
const mongoose = require("mongoose");

const browserPerformanceCheckSchema = new mongoose.Schema(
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
            enum: ["success", "http_error", "failed"],
            required: true
        },

        statusCode: {
            type: Number,
            default: null
        },

        pageTitle: {
            type: String,
            default: null,
            maxlength: 500
        },

        url: {
            type: String,
            required: true,
            maxlength: 2048
        },

        metrics: {
            fcp: {
                type: Number,
                default: null,
                min: 0
            },

            lcp: {
                type: Number,
                default: null,
                min: 0
            },

            cls: {
                type: Number,
                default: null,
                min: 0
            },

            ttfb: {
                type: Number,
                default: null,
                min: 0
            },

            pageLoadTime: {
                type: Number,
                default: null,
                min: 0
            },

            domContentLoaded: {
                type: Number,
                default: null,
                min: 0
            },

            domInteractive: {
                type: Number,
                default: null,
                min: 0
            }
        },

        resources: {
            count: {
                type: Number,
                default: 0,
                min: 0
            },

            totalTransferSizeBytes: {
                type: Number,
                default: 0,
                min: 0
            },

            types: {
                type: mongoose.Schema.Types.Mixed,
                default: {}
            }
        },

        error: {
            type: String,
            default: null,
            maxlength: 2000
        }
    },
    {
        timestamps: true
    }
);

// Retrieve a service's browser performance history.
browserPerformanceCheckSchema.index({
    service: 1,
    checkedAt: -1
});

// Retrieve a user's browser monitoring history.
browserPerformanceCheckSchema.index({
    owner: 1,
    checkedAt: -1
});

module.exports = mongoose.model(
    "BrowserPerformanceCheck",
    browserPerformanceCheckSchema
);
