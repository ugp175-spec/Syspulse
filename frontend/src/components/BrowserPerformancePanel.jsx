import { useCallback, useEffect, useState } from "react";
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

function formatMs(value) {
    return Number.isFinite(value) ? `${value.toFixed(0)} ms` : "--";
}

function formatCls(value) {
    return Number.isFinite(value) ? value.toFixed(3) : "--";
}

function formatBytes(value) {
    if (!Number.isFinite(value)) return "--";
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(value) {
    if (!value) return "--";

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "--" : date.toLocaleString();
}

function BrowserPerformancePanel({ serviceId, service }) {
    const [checks, setChecks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchBrowserPerformance = useCallback(async () => {
        try {
            const response = await api.get(
                `/monitored-services/${serviceId}/browser-performance`,
                { params: { limit: 50 } }
            );

            setChecks(response.data.checks || []);
            setError("");
        } catch (err) {
            console.error("Browser performance fetch error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load browser performance data."
            );
        } finally {
            setLoading(false);
        }
    }, [serviceId]);

    useEffect(() => {
        fetchBrowserPerformance();

        const intervalId = setInterval(fetchBrowserPerformance, 30000);

        return () => clearInterval(intervalId);
    }, [fetchBrowserPerformance]);

    const latestCheck = checks[0];
    const latestMetrics = latestCheck?.metrics || {};
    const latestResources = latestCheck?.resources || {};

    const chartData = [...checks]
        .filter((check) => check.metrics)
        .reverse()
        .map((check) => ({
            time: new Date(check.checkedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
            }),
            fcp: check.metrics.fcp,
            lcp: check.metrics.lcp,
            ttfb: check.metrics.ttfb
        }))
        .filter((item) =>
            Number.isFinite(item.fcp) ||
            Number.isFinite(item.lcp) ||
            Number.isFinite(item.ttfb)
        );

    return (
        <section className="browser-performance-section">

            <div className="browser-performance-heading">
                <div>
                    <p className="dashboard-eyebrow">
                        REAL BROWSER MEASUREMENTS
                    </p>
                    <h2>Browser Performance</h2>
                    <p>
                        Page loading, rendering, and resource performance
                        collected by automated browser checks.
                    </p>
                </div>

                <span className={`browser-monitoring-badge ${
                    service?.browserMonitoringEnabled ? "enabled" : "disabled"
                }`}>
                    {service?.browserMonitoringEnabled
                        ? "Monitoring enabled"
                        : "Monitoring disabled"}
                </span>
            </div>

            {loading ? (
                <p className="browser-performance-message">
                    Loading browser performance data...
                </p>
            ) : error ? (
                <p className="browser-performance-error">{error}</p>
            ) : checks.length === 0 ? (
                <p className="browser-performance-message">
                    No browser checks have been recorded yet.
                </p>
            ) : (
                <>
                    <div className="browser-metrics-grid">

                        <div className="browser-metric-card">
                            <span>FIRST CONTENTFUL PAINT</span>
                            <strong>{formatMs(latestMetrics.fcp)}</strong>
                            <small>FCP</small>
                        </div>

                        <div className="browser-metric-card">
                            <span>LARGEST CONTENTFUL PAINT</span>
                            <strong>{formatMs(latestMetrics.lcp)}</strong>
                            <small>LCP</small>
                        </div>

                        <div className="browser-metric-card">
                            <span>CUMULATIVE LAYOUT SHIFT</span>
                            <strong>{formatCls(latestMetrics.cls)}</strong>
                            <small>CLS</small>
                        </div>

                        <div className="browser-metric-card">
                            <span>TIME TO FIRST BYTE</span>
                            <strong>{formatMs(latestMetrics.ttfb)}</strong>
                            <small>TTFB</small>
                        </div>

                    </div>

                    <div className="browser-resource-summary">
                        <div>
                            <span>Page load time</span>
                            <strong>{formatMs(latestMetrics.pageLoadTime)}</strong>
                        </div>

                        <div>
                            <span>DOM content loaded</span>
                            <strong>{formatMs(latestMetrics.domContentLoaded)}</strong>
                        </div>

                        <div>
                            <span>Resources loaded</span>
                            <strong>{latestResources.count ?? "--"}</strong>
                        </div>

                        <div>
                            <span>Transferred data</span>
                            <strong>
                                {formatBytes(latestResources.totalTransferSizeBytes)}
                            </strong>
                        </div>
                    </div>

                    <div className="browser-performance-panel">

                        <div className="browser-panel-heading">
                            <div>
                                <h3>Page loading trends</h3>
                                <p>
                                    Historical FCP, LCP, and TTFB measurements.
                                </p>
                            </div>
                        </div>

                        {chartData.length === 0 ? (
                            <p className="browser-performance-message">
                                Not enough timing data to display a chart.
                            </p>
                        ) : (
                            <div className="browser-performance-chart">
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
                                            formatter={(value, name) => [
                                                formatMs(value),
                                                name.toUpperCase()
                                            ]}
                                        />

                                        <Line
                                            type="monotone"
                                            dataKey="fcp"
                                            name="FCP"
                                            stroke="#38bdf8"
                                            strokeWidth={2}
                                            dot={false}
                                            connectNulls
                                        />

                                        <Line
                                            type="monotone"
                                            dataKey="lcp"
                                            name="LCP"
                                            stroke="#2dd4bf"
                                            strokeWidth={2}
                                            dot={false}
                                            connectNulls
                                        />

                                        <Line
                                            type="monotone"
                                            dataKey="ttfb"
                                            name="TTFB"
                                            stroke="#fbbf24"
                                            strokeWidth={2}
                                            dot={false}
                                            connectNulls
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        )}

                    </div>

                    <div className="browser-performance-panel">

                        <div className="browser-panel-heading">
                            <div>
                                <h3>Recent browser checks</h3>
                                <p>
                                    Latest {checks.length} stored browser measurements.
                                </p>
                            </div>
                        </div>

                        <div className="history-table-wrapper">
                            <table className="history-table browser-history-table">
                                <thead>
                                    <tr>
                                        <th>CHECKED AT</th>
                                        <th>STATUS</th>
                                        <th>HTTP</th>
                                        <th>FCP</th>
                                        <th>LCP</th>
                                        <th>CLS</th>
                                        <th>RESOURCES</th>
                                        <th>PAGE TITLE</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {checks.map((check) => (
                                        <tr key={check._id}>
                                            <td>{formatDate(check.checkedAt)}</td>

                                            <td>
                                                <span className={`browser-check-status ${check.status}`}>
                                                    {check.status}
                                                </span>
                                            </td>

                                            <td>{check.statusCode ?? "--"}</td>
                                            <td>{formatMs(check.metrics?.fcp)}</td>
                                            <td>{formatMs(check.metrics?.lcp)}</td>
                                            <td>{formatCls(check.metrics?.cls)}</td>
                                            <td>{check.resources?.count ?? "--"}</td>
                                            <td className="browser-page-title">
                                                {check.pageTitle || check.error || "--"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                    </div>

                    <p className="browser-last-checked">
                        Latest browser check: {formatDate(latestCheck?.checkedAt)}
                    </p>
                </>
            )}

        </section>
    );
}

export default BrowserPerformancePanel;