
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";

import api from "../services/api";
import { useAuth } from "../context/useAuth";
import "./ServiceDetails.css";
import BrowserPerformancePanel from "../components/BrowserPerformancePanel";

function formatDate(value) {
    if (!value) return "--";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "--"
        : date.toLocaleString();
}

function formatTime(value) {
    if (!value) return "--";

    return new Date(value).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatMs(value) {
    return Number.isFinite(value) ? `${value.toFixed(0)} ms` : "--";
}

function ServiceDetails() {
    const { serviceId } = useParams();
    const { logout } = useAuth();

    const [service, setService] = useState(null);
    const [statistics, setStatistics] = useState(null);
    const [history, setHistory] = useState([]);
    const [hours, setHours] = useState(24);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchDetails = useCallback(async () => {
        try {
            const [serviceResponse, statsResponse, historyResponse] =
                await Promise.all([
                    api.get(`/monitored-services/${serviceId}`),
                    api.get(
                        `/monitored-services/${serviceId}/stats`,
                        { params: { hours } }
                    ),
                    api.get(
                        `/monitored-services/${serviceId}/history`,
                        { params: { limit: 100 } }
                    )
                ]);

            setService(serviceResponse.data.service);
            setStatistics(statsResponse.data);
            setHistory(historyResponse.data.history || []);
            setError("");
        } catch (err) {
            console.error("Service details error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load service details."
            );
        } finally {
            setLoading(false);
        }
    }, [serviceId, hours]);

    useEffect(() => {
        fetchDetails();

        const intervalId = setInterval(fetchDetails, 30000);

        return () => clearInterval(intervalId);
    }, [fetchDetails]);

    // API history is newest-first; charts read oldest-first.
    const chartData = [...history]
        .filter((item) => Number.isFinite(item.responseTimeMs))
        .reverse()
        .map((item) => ({
            time: formatTime(item.checkedAt),
            responseTime: item.responseTimeMs
        }));

    const stats = statistics?.statistics;

    if (loading) {
        return (
            <div className="service-details-loading">
                Loading service details...
            </div>
        );
    }

    if (error && !service) {
        return (
            <div className="service-details-loading">
                <p>{error}</p>
                <Link to="/services">Back to API Monitoring</Link>
            </div>
        );
    }

    if (!service) {
        return (
            <div className="service-details-loading">
                Service not found.
                <Link to="/services">Back to API Monitoring</Link>
            </div>
        );
    }

    return (
        <div className="service-details-layout">

            <aside className="service-details-sidebar">

                <div className="api-monitor-logo">
                    <span className="logo-symbol">S</span>
                    <span>SysPulse</span>
                </div>

                <p className="sidebar-label">WORKSPACE</p>

                <Link to="/dashboard" className="sidebar-link">
                    Overview
                </Link>

                <Link to="/services" className="sidebar-link active">
                    API Monitoring
                </Link>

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

            <main className="service-details-main">

                <Link to="/services" className="back-link">
                    ← Back to API Monitoring
                </Link>

                <header className="service-details-header">

                    <div>
                        <p className="dashboard-eyebrow">
                            SERVICE OBSERVABILITY
                        </p>

                        <h1>{service.name}</h1>

                        <p className="service-details-url">
                            {service.url}
                        </p>
                    </div>

                    <span
                        className={`service-status-badge ${service.status}`}
                    >
                        {service.status}
                    </span>

                </header>

                {error && (
                    <p className="details-error">{error}</p>
                )}

                {/* TIME FILTER */}

                <section className="details-filter">

                    <span>Analytics period</span>

                    <select
                        value={hours}
                        onChange={(event) =>
                            setHours(Number(event.target.value))
                        }
                    >
                        <option value={24}>Last 24 hours</option>
                        <option value={168}>Last 7 days</option>
                        <option value={720}>Last 30 days</option>
                    </select>

                    <button
                        className="refresh-button"
                        onClick={fetchDetails}
                    >
                        Refresh
                    </button>

                </section>


                {/* DNS AND SSL SECURITY MONITORING */}

                <section className="security-monitoring-grid">

                    {/* DNS MONITORING */}

                    <div className="security-monitoring-card">

                        <div className="security-card-heading">
                            <div>
                                <h2>DNS Monitoring</h2>
                                <p>Domain resolution and lookup performance</p>
                            </div>

                            <span className={`security-status ${service.dns?.status || "pending"}`}>
                                {service.dns?.status || "Pending"}
                            </span>
                        </div>

                        <div className="security-info-row">
                            <span>DNS lookup time</span>
                            <strong>
                                {formatMs(service.dns?.lookupTimeMs)}
                            </strong>
                        </div>

                        <div className="security-info-row">
                            <span>Resolved addresses</span>
                            <strong>
                                {service.dns?.addresses?.length ?? 0}
                            </strong>
                        </div>

                        <div className="security-address-list">
                            <span>IP addresses</span>

                            {service.dns?.addresses?.length > 0 ? (
                                service.dns.addresses.map((address, index) => (
                                    <code key={`${address}-${index}`}>
                                        {address}
                                    </code>
                                ))
                            ) : (
                                <p>No DNS addresses available.</p>
                            )}
                        </div>

                        {service.dns?.error && (
                            <p className="security-error">
                                {service.dns.error}
                            </p>
                        )}

                    </div>


                    {/* SSL MONITORING */}

                    <div className="security-monitoring-card">

                        <div className="security-card-heading">
                            <div>
                                <h2>SSL Certificate</h2>
                                <p>Certificate validity and expiration</p>
                            </div>

                            <span className={`security-status ${service.ssl?.status || "pending"}`}>
                                {service.ssl?.status || "Pending"}
                            </span>
                        </div>

                        {service.ssl?.status === "not_applicable" ? (

                            <p className="security-empty">
                                SSL monitoring is not applicable to HTTP services.
                            </p>

                        ) : (

                            <>
                                <div className="security-info-row">
                                    <span>Certificate validity</span>
                                    <strong className={
                                        service.ssl?.valid ? "online-text" : "offline-text"
                                    }>
                                        {service.ssl?.valid ? "Valid" : "Not verified"}
                                    </strong>
                                </div>

                                <div className="security-info-row">
                                    <span>Days remaining</span>
                                    <strong className={
                                        service.ssl?.daysRemaining <= 7
                                            ? "offline-text"
                                            : service.ssl?.daysRemaining <= 30
                                                ? "warning-text"
                                                : "online-text"
                                    }>
                                        {Number.isFinite(service.ssl?.daysRemaining)
                                            ? `${service.ssl.daysRemaining} days`
                                            : "--"}
                                    </strong>
                                </div>

                                <div className="security-info-row">
                                    <span>Certificate issuer</span>
                                    <strong>
                                        {service.ssl?.issuer || "--"}
                                    </strong>
                                </div>

                                <div className="security-info-row">
                                    <span>Valid until</span>
                                    <strong>
                                        {formatDate(service.ssl?.validTo)}
                                    </strong>
                                </div>

                                <div className="security-info-row">
                                    <span>Subject</span>
                                    <strong>
                                        {service.ssl?.subject || "--"}
                                    </strong>
                                </div>

                                {service.ssl?.error && (
                                    <p className="security-error">
                                        {service.ssl.error}
                                    </p>
                                )}
                            </>

                        )}

                    </div>

                </section>

                                {/* BROWSER PERFORMANCE MONITORING */}

                <BrowserPerformancePanel
                    serviceId={serviceId}
                    service={service}
                />


                {/* GENERAL STATISTICS */}

                <section className="details-stats-grid">

                    <div className="details-stat-card">
                        <span>UPTIME</span>
                        <strong className="online-text">
                            {statistics?.uptimePercentage == null
                                ? "N/A"
                                : `${statistics.uptimePercentage}%`}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>TOTAL CHECKS</span>
                        <strong>{stats?.totalChecks ?? 0}</strong>
                    </div>

                    <div className="details-stat-card">
                        <span>SUCCESSFUL CHECKS</span>
                        <strong className="online-text">
                            {stats?.successfulChecks ?? 0}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>FAILED CHECKS</span>
                        <strong className="offline-text">
                            {stats?.failedChecks ?? 0}
                        </strong>
                    </div>

                </section>

                {/* PERFORMANCE CHECKS */}

                <section className="details-stats-grid details-performance-grid">

                    <div className="details-stat-card">
                        <span>HEALTHY CHECKS</span>
                        <strong className="online-text">
                            {stats?.healthyChecks ?? 0}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>WARNING CHECKS</span>
                        <strong className="warning-text">
                            {stats?.warningChecks ?? 0}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>CRITICAL CHECKS</span>
                        <strong className="offline-text">
                            {stats?.criticalChecks ?? 0}
                        </strong>
                    </div>

                </section>

                {/* RESPONSE TIME */}

                <section className="details-panel">

                    <div className="details-panel-heading">
                        <div>
                            <h2>Response time</h2>
                            <p>
                                Response time recorded during health checks.
                            </p>
                        </div>
                    </div>

                    {chartData.length === 0 ? (

                        <p className="details-empty">
                            No response-time data available yet.
                            Wait for a few health checks.
                        </p>

                    ) : (

                        <div className="response-chart">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                    data={chartData}
                                    margin={{
                                        top: 10,
                                        right: 20,
                                        left: 5,
                                        bottom: 5
                                    }}
                                >
                                    <CartesianGrid
                                        stroke="#263444"
                                        strokeDasharray="4 4"
                                    />

                                    <XAxis
                                        dataKey="time"
                                        stroke="#91a0b2"
                                        tick={{ fontSize: 11 }}
                                    />

                                    <YAxis
                                        stroke="#91a0b2"
                                        tick={{ fontSize: 11 }}
                                        unit=" ms"
                                    />

                                    <Tooltip
                                        contentStyle={{
                                            background: "#111923",
                                            border: "1px solid #304052",
                                            borderRadius: "8px",
                                            color: "#e8edf5"
                                        }}
                                        formatter={(value) => [
                                            `${value.toFixed(0)} ms`,
                                            "Response time"
                                        ]}
                                    />

                                    <Line
                                        type="monotone"
                                        dataKey="responseTime"
                                        stroke="#2dd4bf"
                                        strokeWidth={2}
                                        dot={false}
                                        activeDot={{ r: 5 }}
                                    />

                                </LineChart>
                            </ResponsiveContainer>
                        </div>

                    )}

                </section>

                {/* RESPONSE TIME SUMMARY */}

                <section className="details-stats-grid">

                    <div className="details-stat-card">
                        <span>AVERAGE RESPONSE</span>
                        <strong>
                            {formatMs(stats?.averageResponseTimeMs)}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>FASTEST RESPONSE</span>
                        <strong>
                            {formatMs(stats?.minimumResponseTimeMs)}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>SLOWEST RESPONSE</span>
                        <strong>
                            {formatMs(stats?.maximumResponseTimeMs)}
                        </strong>
                    </div>

                    <div className="details-stat-card">
                        <span>LAST CHECKED</span>
                        <strong className="last-checked-value">
                            {formatDate(service.lastCheckedAt)}
                        </strong>
                    </div>

                </section>

                {/* HISTORY TABLE */}

                <section className="details-panel">

                    <div className="details-panel-heading">
                        <div>
                            <h2>Check history</h2>
                            <p>
                                Most recent 100 health-check records.
                            </p>
                        </div>
                    </div>

                    {history.length === 0 ? (

                        <p className="details-empty">
                            No health-check history available yet.
                        </p>

                    ) : (

                        <div className="history-table-wrapper">

                            <table className="history-table">

                                <thead>
                                    <tr>
                                        <th>TIME</th>
                                        <th>STATUS</th>
                                        <th>HTTP CODE</th>
                                        <th>RESPONSE</th>
                                        <th>METHOD</th>
                                        <th>ERROR</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {history.map((item) => (

                                        <tr key={item._id}>

                                            <td>
                                                {formatDate(item.checkedAt)}
                                            </td>

                                            <td>
                                                <span
                                                    className={`history-status ${item.status}`}
                                                >
                                                    {item.status}
                                                </span>
                                            </td>

                                            <td>
                                                {item.statusCode ?? "--"}
                                            </td>

                                            <td>
                                                {formatMs(item.responseTimeMs)}
                                            </td>

                                            <td>{item.method}</td>

                                            <td className="history-error">
                                                {item.error || "--"}
                                            </td>

                                        </tr>

                                    ))}
                                </tbody>

                            </table>

                        </div>

                    )}

                </section>

            </main>

        </div>
    );
}

export default ServiceDetails;
