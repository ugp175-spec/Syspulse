
import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import "./AlertCenter.css";

function formatDate(date) {
    if (!date) return "--";

    const parsedDate = new Date(date);

    return Number.isNaN(parsedDate.getTime())
        ? "--"
        : parsedDate.toLocaleString();
}

function AlertCenter() {
    const [activeAlerts, setActiveAlerts] = useState([]);
    const [resolvedAlerts, setResolvedAlerts] = useState([]);
    const [summary, setSummary] = useState({
        active: 0,
        warning: 0,
        critical: 0
    });

    const [selectedTab, setSelectedTab] = useState("active");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [resolvingId, setResolvingId] = useState("");

    const fetchAlerts = useCallback(async () => {
        try {
            const [activeResponse, resolvedResponse, summaryResponse] =
                await Promise.all([
                    api.get("/alerts?status=active&limit=100"),
                    api.get("/alerts?status=resolved&limit=20"),
                    api.get("/alerts/summary")
                ]);

            setActiveAlerts(activeResponse.data.alerts || []);
            setResolvedAlerts(resolvedResponse.data.alerts || []);

            setSummary(
                summaryResponse.data.summary || {
                    active: 0,
                    warning: 0,
                    critical: 0
                }
            );

            setError("");
        } catch (err) {
            console.error("Alert fetch error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load alerts."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAlerts();

        const intervalId = setInterval(fetchAlerts, 10000);

        return () => clearInterval(intervalId);
    }, [fetchAlerts]);

    const handleResolve = async (alertId) => {
        try {
            setResolvingId(alertId);

            await api.patch(`/alerts/${alertId}/resolve`);

            await fetchAlerts();
        } catch (err) {
            console.error("Resolve alert error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to resolve this alert."
            );
        } finally {
            setResolvingId("");
        }
    };

    const displayedAlerts =
        selectedTab === "active"
            ? activeAlerts
            : resolvedAlerts;

    return (
        <section className="dashboard-panel alert-center">

            <div className="alert-heading">
                <div>
                    <h2>Alert Center</h2>
                    <p>Monitor and manage system alerts.</p>
                </div>

                <button
                    className="alert-refresh-button"
                    onClick={fetchAlerts}
                >
                    Refresh
                </button>
            </div>

            <div className="alert-summary-grid">

                <div className="alert-summary-card">
                    <span>Active alerts</span>
                    <strong>{summary.active}</strong>
                </div>

                <div className="alert-summary-card warning-card">
                    <span>Warnings</span>
                    <strong>{summary.warning}</strong>
                </div>

                <div className="alert-summary-card critical-card">
                    <span>Critical</span>
                    <strong>{summary.critical}</strong>
                </div>

            </div>

            <div className="alert-tabs">

                <button
                    className={
                        selectedTab === "active" ? "selected" : ""
                    }
                    onClick={() => setSelectedTab("active")}
                >
                    Active ({activeAlerts.length})
                </button>

                <button
                    className={
                        selectedTab === "resolved" ? "selected" : ""
                    }
                    onClick={() => setSelectedTab("resolved")}
                >
                    Resolved ({resolvedAlerts.length})
                </button>

            </div>

            {error && (
                <p className="alert-error">{error}</p>
            )}

            {loading ? (

                <p className="alert-empty">
                    Loading alerts...
                </p>

            ) : displayedAlerts.length === 0 ? (

                <div className="alert-empty">
                    <h3>
                        {selectedTab === "active"
                            ? "No active alerts"
                            : "No resolved alerts"}
                    </h3>

                    <p>
                        {selectedTab === "active"
                            ? "Your monitored devices are looking good."
                            : "Resolved alerts will appear here."}
                    </p>
                </div>

            ) : (

                <div className="alert-list">

                    {displayedAlerts.map((alert) => (

                        <article
                            className="alert-item"
                            key={alert._id}
                        >

                            <div className="alert-item-main">

                                <div className="alert-item-title">
                                    <h3>{alert.title}</h3>

                                    <span
                                        className={`alert-severity ${
                                            alert.severity
                                        }`}
                                    >
                                        {alert.severity}
                                    </span>
                                </div>

                                <p className="alert-message">
                                    {alert.message}
                                </p>

                                <div className="alert-metadata">

                                    {alert.service ? (
                                        <span>
                                            Service: {alert.service.name}
                                        </span>
                                    ) : (
                                        <span>
                                            Device:{" "}
                                            {alert.device?.name ||
                                                alert.device?.hostname ||
                                                alert.deviceId ||
                                                "Unknown"}
                                        </span>
                                    )}

                                    <span>
                                        Type: {alert.metricType}
                                    </span>

                                    <span>
                                        {formatDate(alert.createdAt)}
                                    </span>

                                </div>

                            </div>

                            {alert.status === "active" && (

                                <button
                                    className="resolve-alert-button"
                                    onClick={() =>
                                        handleResolve(alert._id)
                                    }
                                    disabled={resolvingId === alert._id}
                                >
                                    {resolvingId === alert._id
                                        ? "Resolving..."
                                        : "Resolve"}
                                </button>

                            )}

                        </article>

                    ))}

                </div>

            )}

        </section>
    );
}

export default AlertCenter;
