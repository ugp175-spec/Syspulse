
const http = require("http");
const https = require("https");
const net = require("net");

const MonitoredService = require("../models/MonitoredService");
const ServiceCheck = require("../models/ServiceCheck");

const {
    processServiceAlert,
    processServicePerformanceAlert
} = require("./alert.service");

const {
    validateServiceUrl
} = require("../utils/urlValidator");


// Send a request using only a previously validated IP address
function sendHealthRequest(validation, method, timeoutMs) {
    return new Promise((resolve, reject) => {
        const { url, hostname, addresses } = validation;

        // Use the first validated address
        const selectedAddress = addresses[0];

        const client = url.protocol === "https:" ? https : http;

        const options = {
            protocol: url.protocol,
            hostname,
            port: url.port || undefined,
            path: `${url.pathname}${url.search}`,
            method,
            agent: false,
            rejectUnauthorized: true,

            // Pin DNS resolution to the validated address
            lookup: (requestedHostname, lookupOptions, callback) => {
                if (
                    requestedHostname.toLowerCase() !== hostname.toLowerCase()
                ) {
                    return callback(
                        new Error("Unexpected hostname")
                    );
                }

                if (lookupOptions?.all) {
                    return callback(null, [selectedAddress]);
                }

                callback(
                    null,
                    selectedAddress.address,
                    selectedAddress.family
                );
            },

            // Preserve correct TLS hostname verification
            ...(url.protocol === "https:" &&
                !net.isIP(hostname)
                ? { servername: hostname }
                : {})
        };

        const startTime = Date.now();

        let completed = false;

        const finish = (callback, result) => {
            if (completed) return;

            completed = true;
            clearTimeout(timeout);

            callback(result);
        };

        const request = client.request(options, (response) => {
            const responseTimeMs = Date.now() - startTime;

            // Do not follow redirects
            const isRedirect =
                response.statusCode >= 300 &&
                response.statusCode < 400;

            const result = {
                statusCode: response.statusCode,
                responseTimeMs,
                isRedirect
            };

            // Discard response body
            response.resume();

            finish(resolve, result);
        });

        // Enforce a total deadline until response headers arrive
        const timeout = setTimeout(() => {
            request.destroy(
                new Error("Health check timed out")
            );
        }, timeoutMs);

        request.on("error", (error) => {
            finish(reject, error);
        });

        request.end();
    });
}


// Check one monitored service
async function checkMonitoredService(serviceId) {
    const service = await MonitoredService.findById(serviceId);

    if (!service) {
        return null;
    }

    const checkedAt = new Date();

    let result = {
        status: "offline",
        responseTimeMs: null,
        statusCode: null,
        error: null
    };

    try {
        // Validate DNS again immediately before connecting
        const validation = await validateServiceUrl(service.url);

        const response = await sendHealthRequest(
            validation,
            service.method,
            service.timeoutMs
        );

        const isOnline =
            !response.isRedirect &&
            response.statusCode >= 200 &&
            response.statusCode < 500;

        result = {
            status: isOnline ? "online" : "offline",
            responseTimeMs: response.responseTimeMs,
            statusCode: response.statusCode,
            error: response.isRedirect
                ? "Redirect response blocked"
                : response.statusCode >= 500
                    ? `Server returned HTTP ${response.statusCode}`
                    : null
        };

    } catch (error) {
        result.error = error.message;
    }

    // Store historical result
    await ServiceCheck.create({
        owner: service.owner,
        service: service._id,
        checkedAt,
        status: result.status,
        responseTimeMs: result.responseTimeMs,
        statusCode: result.statusCode,
        method: service.method,
        error: result.error
    });

    // Update latest service status correctly
    const updateQuery = {
        $set: {
            status: result.status,
            lastCheckedAt: checkedAt,
            lastResponseTimeMs: result.responseTimeMs,
            lastStatusCode: result.statusCode
        }
    };

    if (result.status === "online") {
        updateQuery.$set.lastSuccessAt = checkedAt;
        updateQuery.$set.consecutiveFailures = 0;
    } else {
        updateQuery.$inc = {
            consecutiveFailures: 1
        };
    }

    await MonitoredService.updateOne(
        { _id: service._id },
        updateQuery
    );

    // Process API outage and recovery alerts
    await processServiceAlert(service, result);
    await processServicePerformanceAlert(service, result);

    console.log(
        `[SysPulse] ${service.name}: ${result.status.toUpperCase()} | ` +
        `HTTP ${result.statusCode || "N/A"} | ` +
        `${result.responseTimeMs ?? "N/A"} ms`
    );

    return result;
}


module.exports = {
    checkMonitoredService
};
