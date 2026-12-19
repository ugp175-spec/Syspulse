
const http = require("http");
const https = require("https");
const net = require("net");

const MonitoredService = require("../models/MonitoredService");
const ServiceCheck = require("../models/ServiceCheck");

const {
    processServiceAlert,
    processServicePerformanceAlert,
    processServiceSecurityAlerts
} = require("./alert.service");

const {
    validateServiceUrl
} = require("../utils/urlValidator");


// Extract SSL certificate information from an HTTPS socket
function getCertificateInfo(socket) {
    if (!socket || typeof socket.getPeerCertificate !== "function") {
        return null;
    }

    const certificate = socket.getPeerCertificate(true);

    if (!certificate || !certificate.valid_to) {
        return null;
    }

    const validFrom = new Date(certificate.valid_from);
    const validTo = new Date(certificate.valid_to);

    if (
        Number.isNaN(validFrom.getTime()) ||
        Number.isNaN(validTo.getTime())
    ) {
        return null;
    }

    const now = Date.now();

    const daysRemaining = Math.ceil(
        (validTo.getTime() - now) / (1000 * 60 * 60 * 24)
    );

    return {
        status: socket.authorized ? "valid" : "invalid",
        valid: socket.authorized,
        validFrom,
        validTo,
        daysRemaining,
        issuer: certificate.issuer?.CN ||
            certificate.issuer?.O ||
            "Unknown",
        subject: certificate.subject?.CN || "Unknown",
        fingerprint: certificate.fingerprint256 || null,
        error: socket.authorizationError
            ? String(socket.authorizationError)
            : null
    };
}


// Send a request using only a previously validated IP address
function sendHealthRequest(validation, method, timeoutMs) {
    return new Promise((resolve, reject) => {
        const { url, hostname, addresses } = validation;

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
                    return callback(new Error("Unexpected hostname"));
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

            // Preserve TLS hostname verification
            ...(url.protocol === "https:" && !net.isIP(hostname)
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

            const isRedirect =
                response.statusCode >= 300 &&
                response.statusCode < 400;

            // Read certificate information from the verified TLS socket
            const ssl = url.protocol === "https:"
                ? getCertificateInfo(response.socket)
                : null;

            const result = {
                statusCode: response.statusCode,
                responseTimeMs,
                isRedirect,
                ssl
            };

            response.resume();

            finish(resolve, result);
        });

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


// Identify errors caused by invalid TLS certificates
function isCertificateError(error) {
    const certificateErrorCodes = [
        "CERT_HAS_EXPIRED",
        "CERT_NOT_YET_VALID",
        "DEPTH_ZERO_SELF_SIGNED_CERT",
        "SELF_SIGNED_CERT_IN_CHAIN",
        "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
        "UNABLE_TO_GET_ISSUER_CERT",
        "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
        "ERR_TLS_CERT_ALTNAME_INVALID",
        "ERR_TLS_CERT_SIGNATURE_ALGORITHM_UNSUPPORTED"
    ];

    return certificateErrorCodes.includes(error.code);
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
        error: null,
        dns: {
            status: "pending",
            lookupTimeMs: null,
            addresses: [],
            error: null
        },
        ssl: service.url.startsWith("https://")
            ? {
                status: "pending",
                valid: false,
                validFrom: null,
                validTo: null,
                daysRemaining: null,
                issuer: null,
                subject: null,
                fingerprint: null,
                error: null
            }
            : {
                status: "not_applicable"
            }
    };

    try {
        // Measure DNS validation and lookup time
        const dnsStartTime = Date.now();

        const validation = await validateServiceUrl(service.url);

        const dnsLookupTimeMs = Date.now() - dnsStartTime;

        result.dns = {
            status: "resolved",
            lookupTimeMs: dnsLookupTimeMs,
            addresses: validation.addresses.map(
                entry => entry.address
            ),
            error: null
        };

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
            ...result,
            status: isOnline ? "online" : "offline",
            responseTimeMs: response.responseTimeMs,
            statusCode: response.statusCode,
            ssl: response.ssl || result.ssl,
            error: response.isRedirect
                ? "Redirect response blocked"
                : response.statusCode >= 500
                    ? `Server returned HTTP ${response.statusCode}`
                    : null
        };

        if (
            service.url.startsWith("https://") &&
            !response.ssl
        ) {
            result.ssl.error = "Certificate information unavailable";
        }

    } catch (error) {
        result.error = error.message;

        if (result.dns.status === "pending") {
            result.dns = {
                status: "failed",
                lookupTimeMs: null,
                addresses: [],
                error: error.message
            };
        }

        if (
            service.url.startsWith("https://") &&
            isCertificateError(error)
        ) {
            result.ssl = {
                ...result.ssl,
                status: "invalid",
                valid: false,
                error: error.message
            };
        }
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
        error: result.error,
        dns: result.dns,
        ssl: result.ssl
    });

    // Update latest service information
    const updateQuery = {
        $set: {
            status: result.status,
            lastCheckedAt: checkedAt,
            lastResponseTimeMs: result.responseTimeMs,
            lastStatusCode: result.statusCode,
            dns: result.dns,
            ssl: result.ssl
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

    // Process existing API outage and performance alerts
    // Process API outage and performance alerts
    await processServiceAlert(service, result);
    await processServicePerformanceAlert(service, result);

    // Process SSL certificate and DNS security alerts
    await processServiceSecurityAlerts(service, result);

    console.log(
        `[SysPulse] ${service.name}: ${result.status.toUpperCase()} | ` +
        `HTTP ${result.statusCode || "N/A"} | ` +
        `${result.responseTimeMs ?? "N/A"} ms | ` +
        `DNS ${result.dns.status} (${result.dns.lookupTimeMs ?? "N/A"} ms) | ` +
        `SSL ${result.ssl.status}`
    );

    return result;
}


module.exports = {
    checkMonitoredService
};
