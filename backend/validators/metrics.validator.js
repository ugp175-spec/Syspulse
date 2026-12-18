
function isNumber(value) {
    return (
        typeof value === "number" &&
        Number.isFinite(value)
    );
}

function isNonNegativeNumber(value) {
    return isNumber(value) && value >= 0;
}

function isPercentage(value) {
    return (
        isNonNegativeNumber(value) &&
        value <= 100
    );
}

// Validate one process record
function validateProcess(process) {
    return (
        process &&
        typeof process === "object" &&
        !Array.isArray(process) &&
        Number.isInteger(process.pid) &&
        typeof process.name === "string" &&
        process.name.trim().length > 0 &&
        isNonNegativeNumber(process.cpu_percent) &&
        isPercentage(process.memory_percent) &&
        (
            process.memory_mb === undefined ||
            isNonNegativeNumber(process.memory_mb)
        )
    );
}

function validateMetrics(metrics) {

    if (
        !metrics ||
        typeof metrics !== "object" ||
        Array.isArray(metrics)
    ) {
        return {
            valid: false,
            message: "Metrics must be a JSON object"
        };
    }

    const requiredFields = [
        "timestamp",
        "device",
        "cpu",
        "memory",
        "disks",
        "network",
        "processes"
    ];

    for (const field of requiredFields) {
        if (!(field in metrics)) {
            return {
                valid: false,
                message: `Missing field: ${field}`
            };
        }
    }

    // Validate timestamp
    if (
        typeof metrics.timestamp !== "string" ||
        Number.isNaN(Date.parse(metrics.timestamp))
    ) {
        return {
            valid: false,
            message: "Invalid timestamp"
        };
    }

    // Validate device
    if (
        !metrics.device ||
        typeof metrics.device !== "object" ||
        Array.isArray(metrics.device) ||
        typeof metrics.device.device_id !== "string" ||
        !metrics.device.device_id.trim()
    ) {
        return {
            valid: false,
            message: "Invalid device information"
        };
    }

    // Validate CPU
    if (
        !metrics.cpu ||
        typeof metrics.cpu !== "object" ||
        Array.isArray(metrics.cpu) ||
        !isPercentage(metrics.cpu.overall_usage_percent)
    ) {
        return {
            valid: false,
            message: "Invalid CPU usage"
        };
    }

    // Validate memory
    if (
        !metrics.memory ||
        typeof metrics.memory !== "object" ||
        Array.isArray(metrics.memory) ||
        !isPercentage(metrics.memory.usage_percent)
    ) {
        return {
            valid: false,
            message: "Invalid memory usage"
        };
    }

    // Validate disks
    if (!Array.isArray(metrics.disks)) {
        return {
            valid: false,
            message: "Disks must be an array"
        };
    }

    // Validate network
    if (
        !metrics.network ||
        typeof metrics.network !== "object" ||
        Array.isArray(metrics.network) ||
        !isNonNegativeNumber(metrics.network.upload_mbps) ||
        !isNonNegativeNumber(metrics.network.download_mbps)
    ) {
        return {
            valid: false,
            message: "Invalid network information"
        };
    }

    // Validate processes
    const processes = metrics.processes;

    // Support the previous array structure
    if (Array.isArray(processes)) {

        for (const process of processes) {
            if (!validateProcess(process)) {
                return {
                    valid: false,
                    message: "Invalid process information"
                };
            }
        }

    } 
    // Support the new top CPU / top memory structure
    else if (
        processes &&
        typeof processes === "object"
    ) {

        if (
            !Array.isArray(processes.top_cpu) ||
            !Array.isArray(processes.top_memory)
        ) {
            return {
                valid: false,
                message: "Processes must contain top_cpu and top_memory arrays"
            };
        }

        for (const process of processes.top_cpu) {
            if (!validateProcess(process)) {
                return {
                    valid: false,
                    message: "Invalid top CPU process information"
                };
            }
        }

        for (const process of processes.top_memory) {
            if (!validateProcess(process)) {
                return {
                    valid: false,
                    message: "Invalid top memory process information"
                };
            }
        }

    } else {
        return {
            valid: false,
            message: "Invalid processes information"
        };
    }

    return {
        valid: true,
        message: "Metrics are valid"
    };
}

module.exports = {
    validateMetrics
};
