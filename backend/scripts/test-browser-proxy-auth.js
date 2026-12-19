const http = require("http");
const net = require("net");
const {
    createBrowserProxy,
    stopBrowserProxy
} = require("../services/browser-proxy.service");

function assert(condition, message) {
    if (!condition) throw new Error(message);
    console.log("[PASS]", message);
}

function proxyHttpRequest(proxyPort, target, authorization) {
    return new Promise((resolve, reject) => {
        const headers = {};

        if (authorization) {
            headers["Proxy-Authorization"] = authorization;
        }

        const req = http.request({
            host: "127.0.0.1",
            port: proxyPort,
            method: "GET",
            path: target,
            headers,
            timeout: 5000
        }, res => {
            let body = "";
            res.setEncoding("utf8");
            res.on("data", chunk => body += chunk);
            res.on("end", () => resolve({
                status: res.statusCode,
                body
            }));
        });

        req.on("error", reject);
        req.on("timeout", () => req.destroy(new Error("HTTP test timed out")));
        req.end();
    });
}

function proxyConnectRequest(proxyPort, authorization) {
    return new Promise((resolve, reject) => {
        const headers = {};

        if (authorization) {
            headers["Proxy-Authorization"] = authorization;
        }

        const req = http.request({
            host: "127.0.0.1",
            port: proxyPort,
            method: "CONNECT",
            path: "example.test:443",
            headers: {
                ...headers,
                Host: "example.test:443"
            },
            timeout: 5000
        });

        req.on("connect", (res, socket) => {
            socket.destroy();
            resolve({
                status: res.statusCode,
                connected: true
            });
        });

        req.on("response", res => {
            res.resume();
            res.on("end", () => resolve({
                status: res.statusCode,
                connected: false
            }));
        });

        req.on("error", reject);
        req.on("timeout", () => req.destroy(new Error("CONNECT test timed out")));
        req.end();
    });
}

(async () => {
    let proxy;
    let httpServer;
    let tcpServer;

    let httpHits = 0;
    let tcpHits = 0;

    try {
        httpServer = http.createServer((req, res) => {
            httpHits++;
            res.writeHead(200, { "Content-Type": "text/plain" });
            res.end("Local HTTP test successful");
        });

        await new Promise(resolve => httpServer.listen(0, "127.0.0.1", resolve));

        tcpServer = net.createServer(socket => {
            tcpHits++;
            socket.on("error", () => {});
        });

        await new Promise(resolve => tcpServer.listen(0, "127.0.0.1", resolve));

        const httpPort = httpServer.address().port;
        const tcpPort = tcpServer.address().port;

        proxy = await createBrowserProxy({
            requestTimeoutMs: 3000,

            // Test-only destination resolver.
            // Production validation remains unchanged.
            validateDestinationFn: async (value, expectedProtocol) => {
                const url = new URL(value);

                if (url.protocol !== expectedProtocol) {
                    throw new Error("Unexpected protocol");
                }

                if (expectedProtocol === "http:") {
                    return {
                        url,
                        hostname: url.hostname,
                        address: "127.0.0.1",
                        family: 4,
                        port: httpPort
                    };
                }

                return {
                    url,
                    hostname: url.hostname,
                    address: "127.0.0.1",
                    family: 4,
                    port: tcpPort
                };
            }
        });

        const authorization = "Basic " + Buffer.from(
            `${proxy.username}:${proxy.password}`
        ).toString("base64");

        const wrongAuthorization = "Basic " + Buffer.from(
            "wrong-user:wrong-password"
        ).toString("base64");

        const target = `http://example.test:${httpPort}/`;

        console.log("\n========== HTTP AUTHENTICATION ==========");

        let result = await proxyHttpRequest(proxy.port, target, null);
        console.log("Missing credentials:", result.status);
        assert(result.status === 407, "HTTP request without credentials rejected");
        assert(httpHits === 0, "Unauthenticated HTTP request never reached destination");

        result = await proxyHttpRequest(proxy.port, target, wrongAuthorization);
        console.log("Wrong credentials:", result.status);
        assert(result.status === 407, "HTTP request with incorrect credentials rejected");
        assert(httpHits === 0, "Incorrectly authenticated HTTP request never reached destination");

        result = await proxyHttpRequest(proxy.port, target, authorization);
        console.log("Valid credentials:", result.status);
        assert(result.status === 200, "HTTP request with valid credentials allowed");
        assert(httpHits === 1, "Authenticated HTTP request reached destination");

        console.log("\n========== HTTPS CONNECT AUTHENTICATION ==========");

        result = await proxyConnectRequest(proxy.port, null);
        console.log("Missing credentials:", result.status);
        assert(result.status === 407, "CONNECT without credentials rejected");
        assert(tcpHits === 0, "Unauthenticated CONNECT never reached destination");

        result = await proxyConnectRequest(proxy.port, wrongAuthorization);
        console.log("Wrong credentials:", result.status);
        assert(result.status === 407, "CONNECT with incorrect credentials rejected");
        assert(tcpHits === 0, "Incorrectly authenticated CONNECT never reached destination");

        result = await proxyConnectRequest(proxy.port, authorization);
        console.log("Valid credentials:", result.status);
        assert(result.status === 200 && result.connected, "CONNECT with valid credentials established tunnel");

        await new Promise(resolve => setTimeout(resolve, 200));
        assert(tcpHits === 1, "Authenticated CONNECT reached destination");

        console.log("\n========== FINAL RESULT ==========");
        console.log("All proxy authentication checks passed.");

    } catch (error) {
        console.error("\n[FAIL]", error.message);
        process.exitCode = 1;
    } finally {
        if (proxy) {
            await stopBrowserProxy(proxy);
            console.log("Proxy stopped.");
        }

        if (httpServer) {
            await new Promise(resolve => httpServer.close(resolve));
            console.log("HTTP test server stopped.");
        }

        if (tcpServer) {
            await new Promise(resolve => tcpServer.close(resolve));
            console.log("TCP test server stopped.");
        }
    }
})();
