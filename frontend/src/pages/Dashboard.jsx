
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/useAuth";
import api from "../services/api";
import PerformanceCharts from "../components/PerformanceCharts";
import ProcessAnalytics from "../components/ProcessAnalytics";
import AlertCenter from "../components/AlertCenter";
import "./Dashboard.css";
import ResourceCapacity from "../components/ResourceCapacity";

function formatPercent(value) {
    if (value === null || value === undefined || value === "") {
        return "--";
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(1)}%`
        : "--";
}

function formatMbps(value) {
    if (value === null || value === undefined || value === "") {
        return "--";
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(2)} Mbps`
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

    // Device state
    const [devices, setDevices] = useState([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState("");

    // Latest metrics state
    const [metrics, setMetrics] = useState(null);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [loadingMetrics, setLoadingMetrics] = useState(false);

    // Historical metrics state
    const [history, setHistory] = useState([]);
    const [historyError, setHistoryError] = useState("");

    // Long-term disk history state
    const [diskHistory, setDiskHistory] = useState([]);
    const [diskHistoryError, setDiskHistoryError] = useState("");

    // General UI state
    const [error, setError] = useState("");
    const [metricsError, setMetricsError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);

    // ======================================
    // FETCH ALL USER DEVICES
    // ======================================

    const fetchDevices = useCallback(async () => {
        try {
            const response = await api.get("/devices");

            const deviceList = response.data.devices || [];

            setDevices(deviceList);
            setError("");

            setSelectedDeviceId((currentId) => {
                const currentDeviceExists = deviceList.some(
                    (item) => item.device.device_id === currentId
                );

                if (currentId && currentDeviceExists) {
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

    // ======================================
    // FETCH LATEST DEVICE METRICS
    // ======================================

    const fetchMetrics = useCallback(async () => {
        if (!selectedDeviceId) {
            return;
        }

        try {
            setLoadingMetrics(true);

            const response = await api.get(
                `/devices/${encodeURIComponent(selectedDeviceId)}/metrics/latest`
            );

            setMetrics(response.data.data);
            setMetricsError("");
            setLastUpdated(new Date());
        } catch (err) {
            console.error("Metrics fetch error:", err);

            setMetrics(null);

            setMetricsError(
                err.response?.data?.message ||
                "Unable to load metrics for this device."
            );
        } finally {
            setLoadingMetrics(false);
        }
    }, [selectedDeviceId]);

    // ======================================
    // FETCH HISTORICAL METRICS
    // ======================================

    const fetchHistory = useCallback(async () => {
        if (!selectedDeviceId) {
            return;
        }

        try {
            const response = await api.get(
                `/devices/${encodeURIComponent(selectedDeviceId)}/metrics?limit=50`
            );

            const historyData = response.data.data;

            setHistory(
                Array.isArray(historyData)
                    ? historyData
                    : []
            );

            setHistoryError("");
        } catch (err) {
            console.error("History fetch error:", err);

            if (err.response?.status === 404) {
                setHistory([]);
                setHistoryError("");
                return;
            }

            setHistoryError(
                err.response?.data?.message ||
                "Unable to load historical metrics."
            );
        }
    }, [selectedDeviceId]);

    // ======================================
    // FETCH ONE HOUR OF DISK HISTORY
    // ======================================

    const fetchDiskHistory = useCallback(async () => {
        if (!selectedDeviceId) {
            return;
        }

        try {
            const response = await api.get(
                `/devices/${encodeURIComponent(selectedDeviceId)}/disk-history`
            );

            const historyData = response.data.data;

            setDiskHistory(
                Array.isArray(historyData) ? historyData : []
            );

            setDiskHistoryError("");
        } catch (err) {
            console.error("Disk history fetch error:", err);

            setDiskHistoryError(
                err.response?.data?.message ||
                "Unable to load disk history."
            );
        }
    }, [selectedDeviceId]);

    // ======================================
    // LOAD DEVICES WHEN DASHBOARD OPENS
    // ======================================

    useEffect(() => {
        fetchDevices();
    }, [fetchDevices]);

    // ======================================
    // REFRESH LATEST METRICS EVERY 5 SECONDS
    // ======================================

    useEffect(() => {
        if (!selectedDeviceId) {
            setMetrics(null);
            return undefined;
        }

        fetchMetrics();

        const intervalId = setInterval(() => {
            fetchMetrics();
        }, 5000);

        return () => {
            clearInterval(intervalId);
        };
    }, [selectedDeviceId, fetchMetrics]);

    // ======================================
    // REFRESH HISTORY EVERY 5 SECONDS
    // ======================================

    useEffect(() => {
        if (!selectedDeviceId) {
            setHistory([]);
            return undefined;
        }

        fetchHistory();

        const intervalId = setInterval(() => {
            fetchHistory();
        }, 5000);

        return () => {
            clearInterval(intervalId);
        };
    }, [selectedDeviceId, fetchHistory]);

    // ======================================
    // REFRESH DISK HISTORY EVERY 60 SECONDS
    // ======================================

    useEffect(() => {
        if (!selectedDeviceId) {
            setDiskHistory([]);
            setDiskHistoryError("");
            return undefined;
        }

        setDiskHistory([]);
        setDiskHistoryError("");

        fetchDiskHistory();

        const intervalId = setInterval(() => {
            fetchDiskHistory();
        }, 60000);

        return () => {
            clearInterval(intervalId);
        };
    }, [selectedDeviceId, fetchDiskHistory]);

    // ======================================
    // SELECTED DEVICE INFORMATION
    // ======================================

    const selectedDevice = devices.find(
        (item) => item.device.device_id === selectedDeviceId
    );

    // ======================================
    // EXTRACT LATEST METRIC VALUES
    // ======================================

    const cpuValue = metrics?.cpu?.overall_usage_percent;

    const memoryValue = metrics?.memory?.usage_percent;

    const diskValue = getDiskUsage(metrics?.disks);

    const network = metrics?.network || {};

    const uploadValue = network.upload_mbps;

    const downloadValue = network.download_mbps;

    // ======================================
    // MANUAL REFRESH
    // ======================================

    const handleRefresh = () => {
        fetchDevices();
        fetchMetrics();
        fetchHistory();
        fetchDiskHistory();
    };

    // ======================================
    // DASHBOARD UI
    // ======================================

    return (
        <div className="dashboard-layout">

            {/* SIDEBAR */}

            <aside className="dashboard-sidebar">

                <div className="dashboard-logo">
                    <span className="logo-symbol">S</span>
                    <span>SysPulse</span>
                </div>

                <div className="sidebar-section">

                    <p className="sidebar-label">
                        WORKSPACE
                    </p>

                    <div className="sidebar-link active">
                        <span>[=]</span>
                        Overview
                    </div>

                    <div className="sidebar-link">
                        <span>[PC]</span>
                        My Devices
                    </div>

                    <div className="sidebar-link">
                        <span>[~]</span>
                        Monitoring
                    </div>

                </div>

                <div className="sidebar-bottom">

                    <p>System Monitoring Platform</p>

                    <button
                        className="logout-button"
                        onClick={logout}
                    >
                        Sign out
                    </button>

                </div>

            </aside>

            {/* MAIN DASHBOARD CONTENT */}

            <main className="dashboard-main">

                {/* HEADER */}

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
                        onClick={handleRefresh}
                    >
                        Refresh
                    </button>

                </header>

                {/* SUMMARY CARDS */}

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
                            {
                                devices.filter(
                                    (item) =>
                                        item.reporting_status === "recent"
                                ).length
                            }
                        </h2>

                        <span>
                            Reported within the last 15 seconds
                        </span>

                    </div>

                    <div className="summary-card">

                        <p>Metric records</p>

                        <h2>
                            {
                                devices.reduce(
                                    (total, item) =>
                                        total +
                                        (item.records_in_database || 0),
                                    0
                                )
                            }
                        </h2>

                        <span>
                            Stored monitoring records
                        </span>

                    </div>

                </section>

                {/* DEVICE SELECTION */}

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
                                    className={`device-item ${selectedDeviceId ===
                                            item.device.device_id
                                            ? "selected"
                                            : ""
                                        }`}
                                    onClick={() =>
                                        setSelectedDeviceId(
                                            item.device.device_id
                                        )
                                    }
                                >

                                    <span className="device-icon">
                                        PC
                                    </span>

                                    <span className="device-info">

                                        <strong>
                                            {
                                                item.device.name ||
                                                item.device.hostname ||
                                                "Unnamed device"
                                            }
                                        </strong>

                                        <small>
                                            {item.device.os || "Unknown OS"}
                                        </small>

                                    </span>

                                    <span
                                        className={`status-dot ${item.reporting_status === "recent"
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

                {/* ALERT CENTER */}

                <AlertCenter />

                {/* SELECTED DEVICE PERFORMANCE */}

                {selectedDevice && (

                    <section className="dashboard-panel metrics-section">

                        <div className="panel-heading">

                            <div>

                                <h2>System performance</h2>

                                <p>
                                    {
                                        selectedDevice.device.name ||
                                        selectedDevice.device.hostname
                                    }
                                </p>

                            </div>

                            <span className="live-label">
                                <span />
                                AUTO REFRESH - 5 SEC
                            </span>

                        </div>

                        {loadingMetrics && !metrics ? (

                            <p className="dashboard-message">
                                Loading system metrics...
                            </p>

                        ) : metricsError ? (

                            <div className="empty-state">

                                <h3>No metrics available</h3>

                                <p>{metricsError}</p>

                                <p>
                                    Check that the Python monitoring agent
                                    is running and reporting to the backend.
                                </p>

                            </div>

                        ) : metrics ? (

                            <>

                                {/* LATEST METRIC CARDS */}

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
                                        value={formatMbps(downloadValue)}
                                        description={`Upload: ${formatMbps(uploadValue)}`}
                                    />

                                </div>

                                {/* LAST UPDATED */}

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

                {/* HISTORICAL PERFORMANCE CHARTS */}

                {selectedDevice && (

                    <section className="dashboard-panel">

                        {historyError && (

                            <p className="dashboard-error">
                                {historyError}
                            </p>

                        )}

                        <PerformanceCharts history={history} />

                    </section>

                )}

                {/* PROCESS ANALYTICS */}

                {selectedDevice && metrics && (

                    <section className="dashboard-panel">

                        <ProcessAnalytics
                            processes={metrics.processes}
                        />

                    </section>

                )}

                {/* RESOURCE CAPACITY INTELLIGENCE */}

                {selectedDevice && metrics && (
                    <section className="dashboard-panel">

                        {diskHistoryError && (
                            <p className="dashboard-error">
                                {diskHistoryError}
                            </p>
                        )}

                        <ResourceCapacity
                            metrics={metrics}
                            history={history}
                            diskHistory={diskHistory}
                        />

                    </section>
                )}

            </main>

        </div>
    );
}

export default Dashboard;
