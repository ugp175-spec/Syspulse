
const dns = require("dns").promises;
const net = require("net");
const ipaddr = require("ipaddr.js");

const BLOCKED_HOSTNAMES = new Set([
    "localhost",
    "metadata.google.internal",
    "metadata.google",
    "instance-data.ec2.internal"
]);

function isPublicIp(address) {
    try {
        let parsed = ipaddr.parse(address);

        if (
            parsed.kind() === "ipv6" &&
            parsed.isIPv4MappedAddress()
        ) {
            parsed = parsed.toIPv4Address();
        }

        return parsed.range() === "unicast";
    } catch {
        return false;
    }
}

async function validateServiceUrl(value) {
    let parsedUrl;

    try {
        parsedUrl = new URL(value);
    } catch {
        throw new Error("Invalid URL");
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Only HTTP and HTTPS URLs are allowed");
    }

    if (parsedUrl.username || parsedUrl.password) {
        throw new Error("URLs containing credentials are not allowed");
    }

    const hostname = parsedUrl.hostname
        .toLowerCase()
        .replace(/^\[|\]$/g, "")
        .replace(/\.$/, "");

    if (
        !hostname ||
        BLOCKED_HOSTNAMES.has(hostname) ||
        hostname.endsWith(".localhost") ||
        hostname.endsWith(".local") ||
        hostname.endsWith(".internal")
    ) {
        throw new Error("Local and internal hostnames are not allowed");
    }

    let addresses;

    // Handle direct IP addresses
    if (net.isIP(hostname)) {
        addresses = [{
            address: hostname,
            family: net.isIP(hostname)
        }];
    } else {
        // Resolve hostname once
        try {
            addresses = await dns.lookup(hostname, {
                all: true,
                verbatim: true
            });
        } catch {
            throw new Error("Hostname could not be resolved");
        }
    }

    if (!addresses.length) {
        throw new Error("Hostname has no valid IP addresses");
    }

    // Reject the entire hostname if even one IP is unsafe
    for (const entry of addresses) {
        if (!isPublicIp(entry.address)) {
            throw new Error(
                "Hostname resolves to a private or reserved IP address"
            );
        }
    }

    return {
        url: parsedUrl,
        hostname,
        addresses
    };
}

module.exports = {
    validateServiceUrl,
    isPublicIp
};
