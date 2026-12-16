
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/useAuth";
import api from "../services/api";
import "./Dashboard.css";

function formatPercent(value) {
    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(1)}%`
        : "--";
}

function getDiskUsage(disks) {
    if (!Array.isArray(disks) || disks.length === 0) {
        return null;
    }

    const values = disks
        .map((disk) => Number(disk.usage_percent))
        .filter(Number.isFinite);

    if (values.length === 0) {
        return null;
    }

    return (
        values.reduce((sum, value) => sum + value, 0) /
        values.length
    );
}

function MetricCard({ title, value, description }) {
    return (
        <div className="metric-card">
            <p className="metric-title">{title}</p>
            <h2>{value}</h2>
            <p className="metric-description">{description}</p>
        </div>
    );
}

function Dashboard() {
    const { logout } = useAuth();

    const [devices, setDevices] = useState([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState("");

    const [metrics, setMetrics] = useState(null);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [loadingMetrics, setLoadingMetrics] = useState(false);

    const [error, setError] = useState("");
    const [metricsError, setMetricsError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);

    // Fetch all devices owned by the logged-in user
    const fetchDevices = useCallback(async () => {
        try {
            const response = await api.get("/devices");

            const deviceList = response.data.devices || [];

            setError("");
            setDevices(deviceList);

            setSelectedDeviceId((currentId) => {
                if (
                    currentId &&
                    deviceList.some(
                        (item) => item.device.device_id === currentId
                    )
                ) {
                    return currentId;
                }

                return deviceList[0]?.device.device_id || "";
            });
        } catch (err) {
            console.error("Device fetch error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load your devices."
            );
        } finally {
            setLoadingDevices(false);
        }
    }, []);

    // Fetch latest metrics for the selected device
    const fetchMetrics = useCallback(async (signal) => {
        try {
            const response = await api.get(
                `/devices/${encodeURIComponent(selectedDeviceId)}/metrics/latest`,
                { signal }
            );

            if (signal?.aborted) return;

            

            setMetrics(response.data.data);
            setMetricsError("");
            setLastUpdated(new Date());
        } catch (err) {
            if (signal?.aborted) return;

            console.error("Metrics fetch error:", err);

            setMetrics(null);

            setMetricsError(
                err.response?.data?.message ||
                "Unable to load metrics for this device."
            );
        } finally {
            if (!signal?.aborted) {
                setLoadingMetrics(false);
            }
        }
    }, [selectedDeviceId]);

    // Load devices when dashboard opens
    useEffect(() => {
        fetchDevices();
    }, [fetchDevices]);

    // Load and refresh metrics every 5 seconds
    useEffect(() => {
        if (!selectedDeviceId) {
            return undefined;
        }

        const controller = new AbortController();

        fetchMetrics(controller.signal);

        const intervalId = setInterval(() => {
            fetchMetrics(controller.signal);
        }, 5000);

        return () => {
            controller.abort();
            clearInterval(intervalId);
        };
    }, [selectedDeviceId, fetchMetrics]);

    // Find the selected device
    const selectedDevice = devices.find(
        (item) => item.device.device_id === selectedDeviceId
    );

    // Ensure metrics belong to the currently selected device
    const currentMetrics =
        metrics?.device?.device_id === selectedDeviceId
            ? metrics
            : null;

    // Extract metric values
    const cpuValue = currentMetrics?.cpu?.overall_usage_percent;
    const memoryValue = currentMetrics?.memory?.usage_percent;
    const os = currentMetrics?.os?.operating_system || "Unknown OS";
    const diskValue = getDiskUsage(currentMetrics?.disks);

    const network = currentMetrics?.network || {};
    const uploadValue = network.upload_mbps;
    const downloadValue = network.download_mbps;

    return (
        <div className="dashboard-layout">

            {/* Sidebar */}
            <aside className="dashboard-sidebar">

                <div className="dashboard-logo">
                    <span className="logo-symbol">S</span>
                    <span>SysPulse</span>
                </div>

                <div className="sidebar-section">
                    <p className="sidebar-label">WORKSPACE</p>

                    <div className="sidebar-link active">
                        <span>▪</span>
                        Overview
                    </div>

                    <div className="sidebar-link">
                        <span>▣</span>
                        My Devices
                    </div>

                    <div className="sidebar-link">
                        <span>◷</span>
                        Monitoring
                    </div>
                </div>

                <div className="sidebar-bottom">
                    <p>System Monitoring Platform</p>

                    <button
                        className="logout-button"
                        onClick={logout}
                    >
                        ↪ Sign out
                    </button>
                </div>

            </aside>

            {/* Main content */}
            <main className="dashboard-main">

                <header className="dashboard-header">
                    <div>
                        <p className="dashboard-eyebrow">
                            SYSTEM OVERVIEW
                        </p>

                        <h1>Dashboard</h1>

                        <p className="dashboard-subtitle">
                            Monitor your connected systems in real time.
                        </p>
                    </div>

                    <button
                        className="refresh-button"
                        onClick={() => {
                            setLoadingDevices(true);
                            setLoadingMetrics(Boolean(selectedDeviceId));

                            fetchDevices();

                            if (selectedDeviceId) {
                                fetchMetrics();
                            }
                        }}
                    >
                        ↻ Refresh
                    </button>
                </header>

                {/* Device summary */}
                <section className="summary-grid">

                    <div className="summary-card">
                        <p>Total devices</p>

                        <h2>
                            {loadingDevices ? "..." : devices.length}
                        </h2>

                        <span>
                            Devices registered to your account
                        </span>
                    </div>

                    <div className="summary-card">
                        <p>Recently reporting</p>

                        <h2>
                            {devices.filter(
                                (item) =>
                                    item.reporting_status === "recent"
                            ).length}
                        </h2>

                        <span>
                            Reported within the last 15 seconds
                        </span>
                    </div>

                    <div className="summary-card">
                        <p>Metric records</p>

                        <h2>
                            {devices.reduce(
                                (total, item) =>
                                    total + (item.records_in_database || 0),
                                0
                            )}
                        </h2>

                        <span>
                            Stored monitoring records
                        </span>
                    </div>

                </section>

                {/* Device selection */}
                <section className="dashboard-panel">

                    <div className="panel-heading">
                        <div>
                            <h2>Your devices</h2>

                            <p>
                                Select a device to inspect its metrics.
                            </p>
                        </div>
                    </div>

                    {loadingDevices ? (
                        <p className="dashboard-message">
                            Loading your devices...
                        </p>
                    ) : error ? (
                        <p className="dashboard-error">
                            {error}
                        </p>
                    ) : devices.length === 0 ? (
                        <div className="empty-state">
                            <h3>No devices registered</h3>

                            <p>
                                Claim a device using its device ID and API
                                key to start monitoring it.
                            </p>
                        </div>
                    ) : (
                        <div className="device-list">

                            {devices.map((item) => (
                                <button
                                    key={item.device.device_id}
                                    className={`device-item ${
                                        selectedDeviceId ===
                                        item.device.device_id
                                            ? "selected"
                                            : ""
                                    }`}
                                    onClick={() => {
                                        setLoadingMetrics(true);
                                        setMetricsError("");
                                        setLastUpdated(null);

                                        setSelectedDeviceId(
                                            item.device.device_id
                                        );
                                    }}
                                >
                                    <span className="device-icon">
                                        ▣
                                    </span>

                                    <span className="device-info">
                                        <strong>
                                            {item.device.name ||
                                                item.device.hostname ||
                                                "Unnamed device"}
                                        </strong>

                                        <small>
                                            {item.device.os || "Unknown OS"}
                                        </small>
                                    </span>

                                    <span
                                        className={`status-dot ${
                                            item.reporting_status === "recent"
                                                ? "online"
                                                : "offline"
                                        }`}
                                    />

                                    <span className="device-status">
                                        {item.reporting_status}
                                    </span>
                                </button>
                            ))}

                        </div>
                    )}

                </section>

                {/* Selected device metrics */}
                {selectedDevice && (
                    <section className="dashboard-panel metrics-section">

                        <div className="panel-heading">
                            <div>
                                <h2>System performance</h2>

                                <p>
                                    {selectedDevice.device.name ||
                                        selectedDevice.device.hostname}
                                </p>
                            </div>

                            <span className="live-label">
                                <span />
                                AUTO REFRESH · 5 SEC
                            </span>
                        </div>

                        {loadingMetrics && !currentMetrics ? (
                            <p className="dashboard-message">
                                Loading system metrics...
                            </p>
                        ) : metricsError ? (
                            <div className="empty-state">
                                <h3>No metrics available</h3>

                                <p>{metricsError}</p>

                                <p>
                                    Check that the Python monitoring agent is
                                    running and reporting to the backend.
                                </p>
                            </div>
                        ) : currentMetrics ? (
                            <>
                                <div className="metrics-grid">

                                    <MetricCard
                                        title="CPU USAGE"
                                        value={formatPercent(cpuValue)}
                                        description="Average processor utilization"
                                    />

                                    <MetricCard
                                        title="MEMORY USAGE"
                                        value={formatPercent(memoryValue)}
                                        description="Physical memory utilization"
                                    />

                                    <MetricCard
                                        title="DISK USAGE"
                                        value={formatPercent(diskValue)}
                                        description="Average across reported disks"
                                    />

                                    <MetricCard
                                        title="NETWORK DOWNLOAD"
                                        value={
                                            Number.isFinite(Number(downloadValue))
                                                ? `${Number(downloadValue).toFixed(2)} Mbps`
                                                : "--"
                                        }
                                        description={
                                            Number.isFinite(Number(uploadValue))
                                                ? `Upload: ${Number(uploadValue).toFixed(2)} Mbps`
                                                : "Download throughput"
                                        }
                                    />

                                </div>

                                <div className="metrics-footer">
                                    Last updated:{" "}
                                    {lastUpdated?.toLocaleTimeString() || "--"}
                                </div>
                            </>
                        ) : (
                            <p className="dashboard-message">
                                Waiting for the first metrics report...
                            </p>
                        )}

                    </section>
                )}

            </main>
        </div>
    );
}

export default Dashboard;
