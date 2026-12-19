
const http = require("http");
const net = require("net");
const crypto = require("crypto");

const {
    validateServiceUrl
} = require("../utils/urlValidator");

const PROXY_HOST = "127.0.0.1";

const MAX_ACTIVE_CONNECTIONS = 50;
const CONNECTION_TIMEOUT_MS = 15000;
const REQUEST_TIMEOUT_MS = 30000;
const TUNNEL_IDLE_TIMEOUT_MS = 60000;
const SHUTDOWN_RESOURCE_TIMEOUT_MS = 1000;

function sendError(socket, statusCode, message) {
    if (!socket || socket.destroyed) return;

    const body = String(message || "Proxy request failed");

    socket.end(
        `HTTP/1.1 ${statusCode} ${http.STATUS_CODES[statusCode] || "Error"}\r\n` +
        "Connection: close\r\n" +
        "Content-Type: text/plain\r\n" +
        `Content-Length: ${Buffer.byteLength(body)}\r\n` +
        "\r\n" +
        body
    );
}

async function validateDestination(value, expectedProtocol) {
    const validated = await validateServiceUrl(value);

    if (validated.url.protocol !== expectedProtocol) {
        throw new Error("Destination protocol is not allowed");
    }

    const port = Number(
        validated.url.port ||
        (expectedProtocol === "https:" ? 443 : 80)
    );

    const allowedPort = expectedProtocol === "https:" ? 443 : 80;

    if (port !== allowedPort) {
        throw new Error("Destination port is not allowed");
    }

    const selectedAddress = validated.addresses[0];

    if (
        !selectedAddress ||
        !net.isIP(selectedAddress.address)
    ) {
        throw new Error("No valid destination IP address available");
    }

    return {
        url: validated.url,
        hostname: validated.hostname,
        address: selectedAddress.address,
        family: selectedAddress.family,
        port
    };
}

function createBrowserProxy(options = {}) {
    const validateDestinationFn =
        options.validateDestinationFn || validateDestination;

    const requestTimeoutMs =
        Number.isInteger(options.requestTimeoutMs) && options.requestTimeoutMs > 0
            ? options.requestTimeoutMs
            : REQUEST_TIMEOUT_MS;

    const proxyUsername = crypto.randomBytes(16).toString("hex");
    const proxyPassword = crypto.randomBytes(32).toString("hex");

    const expectedAuthorization = Buffer.from(
        "Basic " + Buffer.from(
            `${proxyUsername}:${proxyPassword}`
        ).toString("base64")
    );

    const isAuthorized = authorization => {
        if (typeof authorization !== "string") return false;

        const actual = Buffer.from(authorization);

        return (
            actual.length === expectedAuthorization.length &&
            crypto.timingSafeEqual(actual, expectedAuthorization)
        );
    };
    // Incoming browser connections.
    // This Set alone controls the connection limit.
    const activeClientSockets = new Set();

    // Outgoing HTTP requests.
    const activeRequests = new Set();

    // Outgoing HTTPS tunnel sockets.
    const activeUpstreamSockets = new Set();

    const server = http.createServer(async (req, res) => {
        if (!isAuthorized(req.headers["proxy-authorization"])) {
            res.writeHead(407, {
                "Proxy-Authenticate": 'Basic realm="SysPulse"',
                "Connection": "close"
            });
            res.end("Proxy authentication required");
            return;
        }

        let outgoing;

        try {
            const targetUrl = new URL(req.url);

            if (targetUrl.protocol !== "http:") {
                res.writeHead(400);
                res.end("Only HTTP proxy requests are supported");
                return;
            }

            const destination = await validateDestinationFn(
                targetUrl.href,
                "http:"
            );

            const headers = { ...req.headers };

            delete headers["proxy-authorization"];
            delete headers["proxy-connection"];

            // Never trust the incoming Host header.
            headers.host = destination.url.host;

            outgoing = http.request({
                protocol: "http:",
                hostname: destination.address,
                family: destination.family,
                port: destination.port,
                method: req.method,
                path: `${destination.url.pathname}${destination.url.search}`,
                headers,
                agent: false
            }, response => {
                response.on("error", error => {
                    console.error(
                        "[SysPulse Browser Proxy] HTTP response error:",
                        error.message
                    );

                    if (!res.destroyed) {
                        res.destroy(error);
                    }
                });

                res.writeHead(
                    response.statusCode || 502,
                    response.headers
                );

                response.pipe(res);
            });

            activeRequests.add(outgoing);

            outgoing.setTimeout(requestTimeoutMs, () => {
                outgoing.destroy(
                    new Error("HTTP upstream request timed out")
                );
            });

            outgoing.once("close", () => {
                activeRequests.delete(outgoing);
            });

            outgoing.on("error", error => {
                console.error(
                    "[SysPulse Browser Proxy] HTTP error:",
                    error.message
                );

                if (!res.headersSent) {
                    res.writeHead(502);
                }

                if (!res.destroyed) {
                    res.end("Upstream request failed");
                }
            });

            req.once("aborted", () => {
                outgoing.destroy();
            });

            res.once("close", () => {
                outgoing.destroy();
            });

            req.pipe(outgoing);

        } catch (error) {
            console.error(
                "[SysPulse Browser Proxy] Request blocked:",
                error.message
            );

            if (!res.headersSent && !res.destroyed) {
                res.writeHead(403);
                res.end(
                    "Destination rejected by security validation"
                );
            }
        }
    });

    server.on("connect", async (req, clientSocket, head) => {
        if (!isAuthorized(req.headers["proxy-authorization"])) {
            clientSocket.end(
                "HTTP/1.1 407 Proxy Authentication Required\r\n" +
                'Proxy-Authenticate: Basic realm="SysPulse"' + "\r\n" +
                "Connection: close\r\n" +
                "Content-Length: 0\r\n" +
                "\r\n"
            );
            return;
        }

        let upstreamSocket;
        let cleanedUp = false;

        const cleanup = () => {
            if (cleanedUp) return;
            cleanedUp = true;

            if (upstreamSocket) {
                activeUpstreamSockets.delete(upstreamSocket);

                if (!upstreamSocket.destroyed) {
                    upstreamSocket.destroy();
                }
            }

            if (!clientSocket.destroyed) {
                clientSocket.destroy();
            }
        };

        try {
            // CONNECT must use authority form, not a URL path.
            if (
                typeof req.url !== "string" ||
                /[/?#@]/.test(req.url)
            ) {
                throw new Error("Invalid HTTPS CONNECT authority");
            }

            const targetUrl = new URL(`https://${req.url}`);

            if (
                targetUrl.pathname !== "/" ||
                targetUrl.search ||
                targetUrl.hash ||
                targetUrl.username ||
                targetUrl.password
            ) {
                throw new Error("Invalid HTTPS CONNECT target");
            }

            // If a Host header exists, it must identify the same authority.
            if (req.headers.host) {
                const headerUrl = new URL(
                    `https://${req.headers.host}`
                );

                if (headerUrl.host !== targetUrl.host) {
                    throw new Error("CONNECT Host header mismatch");
                }
            }

            const destination = await validateDestinationFn(
                targetUrl.href,
                "https:"
            );

            if (clientSocket.destroyed) {
                return;
            }

            upstreamSocket = net.connect({
                host: destination.address,
                port: destination.port,
                family: destination.family
            });

            activeUpstreamSockets.add(upstreamSocket);

            clientSocket.setTimeout(CONNECTION_TIMEOUT_MS);
            upstreamSocket.setTimeout(CONNECTION_TIMEOUT_MS);

            clientSocket.once("timeout", cleanup);
            upstreamSocket.once("timeout", cleanup);

            clientSocket.once("error", cleanup);
            clientSocket.once("close", cleanup);
            upstreamSocket.once("close", cleanup);

            upstreamSocket.once("error", error => {
                console.error(
                    "[SysPulse Browser Proxy] HTTPS error:",
                    error.message
                );

                if (!clientSocket.destroyed) {
                    sendError(
                        clientSocket,
                        502,
                        "Upstream connection failed"
                    );
                }

                cleanup();
            });

            upstreamSocket.once("connect", () => {
                if (clientSocket.destroyed) {
                    cleanup();
                    return;
                }

                clientSocket.write(
                    "HTTP/1.1 200 Connection Established\r\n" +
                    "Proxy-Agent: SysPulse\r\n" +
                    "\r\n"
                );

                if (head && head.length) {
                    upstreamSocket.write(head);
                }

                // Allow an established tunnel up to 60 seconds of inactivity.
                clientSocket.setTimeout(TUNNEL_IDLE_TIMEOUT_MS);
                upstreamSocket.setTimeout(TUNNEL_IDLE_TIMEOUT_MS);

                clientSocket.pipe(upstreamSocket);
                upstreamSocket.pipe(clientSocket);
            });

        } catch (error) {
            console.error(
                "[SysPulse Browser Proxy] HTTPS destination blocked:",
                error.message
            );

            if (upstreamSocket) {
                activeUpstreamSockets.delete(upstreamSocket);
                upstreamSocket.destroy();
            }

            sendError(
                clientSocket,
                403,
                "Destination rejected by security validation"
            );
        }
    });

    // Enforce the limit using incoming client sockets only.
    server.on("connection", socket => {
        if (activeClientSockets.size >= MAX_ACTIVE_CONNECTIONS) {
            console.warn(
                "[SysPulse Browser Proxy] Connection limit reached"
            );

            socket.destroy();
            return;
        }

        activeClientSockets.add(socket);

        socket.once("close", () => {
            activeClientSockets.delete(socket);
        });
    });

    return new Promise((resolve, reject) => {
        server.once("error", reject);

        server.listen(0, PROXY_HOST, () => {
            const address = server.address();

            console.log(
                `[SysPulse Browser Proxy] Listening on ${PROXY_HOST}:${address.port}`
            );

            resolve({
                server,
                url: `http://${PROXY_HOST}:${address.port}`,
                port: address.port,
                username: proxyUsername,
                password: proxyPassword,

                // Keep this alias for compatibility with earlier tests.
                activeSockets: activeClientSockets,

                activeClientSockets,
                activeRequests,
                activeUpstreamSockets
            });
        });
    });
}

function destroyAndWait(resource) {
    return new Promise(resolve => {
        if (
            !resource ||
            resource.destroyed === true ||
            resource.closed === true
        ) {
            resolve();
            return;
        }

        let finished = false;

        const finish = () => {
            if (finished) return;
            finished = true;

            clearTimeout(timer);
            resolve();
        };

        const timer = setTimeout(
            finish,
            SHUTDOWN_RESOURCE_TIMEOUT_MS
        );

        if (typeof resource.once === "function") {
            resource.once("close", finish);
        }

        if (typeof resource.destroy === "function") {
            resource.destroy();
        } else {
            finish();
        }
    });
}

async function stopBrowserProxy(proxy) {
    if (!proxy || !proxy.server) return;

    const serverClosePromise = new Promise(resolve => {
        if (!proxy.server.listening) {
            resolve();
            return;
        }

        proxy.server.close(() => resolve());
    });

    const resources = [
        ...(proxy.activeClientSockets || proxy.activeSockets || []),
        ...(proxy.activeRequests || []),
        ...(proxy.activeUpstreamSockets || [])
    ];

    const uniqueResources = [...new Set(resources)];

    await Promise.all([
        serverClosePromise,
        ...uniqueResources.map(destroyAndWait)
    ]);

    if (proxy.activeClientSockets) {
        proxy.activeClientSockets.clear();
    }

    if (proxy.activeRequests) {
        proxy.activeRequests.clear();
    }

    if (proxy.activeUpstreamSockets) {
        proxy.activeUpstreamSockets.clear();
    }

    if (proxy.activeSockets) {
        proxy.activeSockets.clear();
    }
}

module.exports = {
    createBrowserProxy,
    stopBrowserProxy
};
