
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const deviceId = process.argv[2];

if (!deviceId || !deviceId.trim()) {
    console.log("Usage: node scripts/provision-device.js <deviceId>");
    process.exit(1);
}

const dataDirectory = path.join(__dirname, "..", "data");

const keysFile = path.join(
    dataDirectory,
    "device-keys.json"
);

fs.mkdirSync(dataDirectory, { recursive: true });

let deviceKeys = {};

if (fs.existsSync(keysFile)) {
    try {
        deviceKeys = JSON.parse(
            fs.readFileSync(keysFile, "utf8")
        );
    } catch (error) {
        console.error("Could not read device keys file.");
        process.exit(1);
    }
}

// Do not accidentally replace an existing device key
if (deviceKeys[deviceId]) {
    console.log("This device is already authorised.");
    console.log("Use a separate key-rotation process if needed.");
    process.exit(1);
}

// Generate a cryptographically random secret
const apiKey = crypto.randomBytes(32).toString("hex");

// Store only the SHA-256 hash
const keyHash = crypto
    .createHash("sha256")
    .update(apiKey)
    .digest("hex");

deviceKeys[deviceId] = keyHash;

fs.writeFileSync(
    keysFile,
    JSON.stringify(deviceKeys, null, 4),
    "utf8"
);

console.log("--------------------------------");
console.log("DEVICE AUTHORISED");
console.log("--------------------------------");

console.log("Device ID:", deviceId);

console.log("API KEY (copy it now):");
console.log(apiKey);

console.log("--------------------------------");
console.log("Keep this API key secret.");
console.log("It will not be displayed again.");
