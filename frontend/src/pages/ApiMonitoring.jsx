
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import api from "../services/api";
import "./ApiMonitoring.css";

const initialForm = {
    name: "",
    url: "",
    method: "GET",
    intervalSeconds: 30,
    browserMonitoringEnabled: false,
    browserMonitoringIntervalSeconds: 300
};

function formatDate(value) {
    if (!value) return "Not checked yet";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "Not available"
        : date.toLocaleString();
}

function formatResponseTime(value) {
    return Number.isFinite(value) ? `${value} ms` : "--";
}

function ApiMonitoring() {
    const { logout } = useAuth();
    const formRef = useRef(null);

    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [deletingId, setDeletingId] = useState("");
    const [editingId, setEditingId] = useState("");

    const [form, setForm] = useState(initialForm);

    // Fetch monitored services
    const fetchServices = useCallback(async () => {
        try {
            const response = await api.get("/monitored-services");

            setServices(response.data.services || []);
            setError("");
        } catch (err) {
            console.error("Service fetch error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to load monitored services."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    // Initial fetch and automatic refresh
    useEffect(() => {
        fetchServices();

        const intervalId = setInterval(fetchServices, 10000);

        return () => clearInterval(intervalId);
    }, [fetchServices]);

    // Handle form changes
    const handleChange = (event) => {
        const { name, value, type, checked } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox"
                ? checked
                : [
                    "intervalSeconds",
                    "browserMonitoringIntervalSeconds"
                ].includes(name)
                    ? Number(value)
                    : value
        }));
    };

    // Reset form and exit edit mode
    const resetForm = () => {
        setForm(initialForm);
        setEditingId("");
        setError("");
    };

    // Add or update a monitored service
    const handleSubmit = async (event) => {
        event.preventDefault();

        setError("");
        setSuccess("");

        try {
            setSubmitting(true);

            if (editingId) {
                await api.put(
                    `/monitored-services/${editingId}`,
                    form
                );

                setSuccess("Service updated successfully!");
            } else {
                await api.post("/monitored-services", form);

                setSuccess("Service added successfully!");
            }

            resetForm();
            await fetchServices();

        } catch (err) {
            console.error("Save service error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to save this service."
            );
        } finally {
            setSubmitting(false);
        }
    };

    // Load a service into the form for editing
    const handleEdit = (service) => {
        setError("");
        setSuccess("");

        setEditingId(service._id);

        setForm({
            name: service.name || "",
            url: service.url || "",
            method: service.method || "GET",
            intervalSeconds: service.intervalSeconds || 30,
            browserMonitoringEnabled:
                service.browserMonitoringEnabled || false,
            browserMonitoringIntervalSeconds:
                service.browserMonitoringIntervalSeconds || 300
        });

        formRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    };

    // Delete a monitored service
    const handleDelete = async (serviceId) => {
        const confirmed = window.confirm(
            "Are you sure you want to delete this monitored service?"
        );

        if (!confirmed) return;

        try {
            setDeletingId(serviceId);
            setError("");
            setSuccess("");

            await api.delete(`/monitored-services/${serviceId}`);

            if (editingId === serviceId) {
                resetForm();
            }

            setSuccess("Service deleted successfully!");

            await fetchServices();

        } catch (err) {
            console.error("Delete service error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to delete this service."
            );
        } finally {
            setDeletingId("");
        }
    };

    const onlineCount = services.filter(
        (service) => service.status === "online"
    ).length;

    const offlineCount = services.filter(
        (service) => service.status === "offline"
    ).length;

    const browserMonitoringCount = services.filter(
        (service) => service.browserMonitoringEnabled
    ).length;

    return (
        <div className="api-monitor-layout">

            {/* SIDEBAR */}

            <aside className="api-monitor-sidebar">

                <div className="api-monitor-logo">
                    <span className="logo-symbol">S</span>
                    <span>SysPulse</span>
                </div>

                <div className="sidebar-section">

                    <p className="sidebar-label">WORKSPACE</p>

                    <Link to="/dashboard" className="sidebar-link">
                        <span>[=]</span>
                        Overview
                    </Link>

                    <Link to="/dashboard" className="sidebar-link">
                        <span>[PC]</span>
                        My Devices
                    </Link>

                    <Link to="/services" className="sidebar-link active">
                        <span>[API]</span>
                        API Monitoring
                    </Link>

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

            {/* MAIN CONTENT */}

            <main className="api-monitor-main">

                <header className="api-monitor-header">

                    <div>
                        <p className="dashboard-eyebrow">
                            SERVICE OBSERVABILITY
                        </p>

                        <h1>API Monitoring</h1>

                        <p className="dashboard-subtitle">
                            Monitor the availability and performance
                            of your APIs and servers.
                        </p>
                    </div>

                    <button
                        className="refresh-button"
                        onClick={fetchServices}
                    >
                        Refresh
                    </button>

                </header>

                {/* SUMMARY */}

                <section className="service-summary-grid">

                    <div className="service-summary-card">
                        <span>TOTAL SERVICES</span>
                        <strong>{services.length}</strong>
                    </div>

                    <div className="service-summary-card">
                        <span>ONLINE</span>
                        <strong className="online-text">
                            {onlineCount}
                        </strong>
                    </div>

                    <div className="service-summary-card">
                        <span>OFFLINE</span>
                        <strong className="offline-text">
                            {offlineCount}
                        </strong>
                    </div>

                    <div className="service-summary-card">
                        <span>BROWSER MONITORING</span>
                        <strong className="browser-count">
                            {browserMonitoringCount}
                        </strong>
                    </div>

                </section>

                {/* ADD / EDIT SERVICE FORM */}

                <section
                    className="service-panel"
                    ref={formRef}
                >

                    <div className="service-panel-heading">
                        <div>
                            <h2>
                                {editingId
                                    ? "Edit monitored service"
                                    : "Add a monitored service"}
                            </h2>

                            <p>
                                Configure uptime, DNS, SSL and browser
                                performance monitoring.
                            </p>
                        </div>

                        {editingId && (
                            <span className="editing-label">
                                EDITING SERVICE
                            </span>
                        )}
                    </div>

                    <form
                        className="service-form"
                        onSubmit={handleSubmit}
                    >

                        <div className="service-form-group">
                            <label htmlFor="service-name">
                                Service name
                            </label>

                            <input
                                id="service-name"
                                type="text"
                                name="name"
                                placeholder="Example: Payment API"
                                value={form.name}
                                onChange={handleChange}
                                maxLength={100}
                                required
                            />
                        </div>

                        <div className="service-form-group">
                            <label htmlFor="service-url">
                                Health-check URL
                            </label>

                            <input
                                id="service-url"
                                type="url"
                                name="url"
                                placeholder="https://example.com/health"
                                value={form.url}
                                onChange={handleChange}
                                maxLength={2048}
                                required
                            />
                        </div>

                        <div className="service-form-row">

                            <div className="service-form-group">
                                <label htmlFor="service-method">
                                    HTTP method
                                </label>

                                <select
                                    id="service-method"
                                    name="method"
                                    value={form.method}
                                    onChange={handleChange}
                                >
                                    <option value="GET">GET</option>
                                    <option value="HEAD">HEAD</option>
                                </select>
                            </div>

                            <div className="service-form-group">
                                <label htmlFor="service-interval">
                                    Uptime check interval
                                </label>

                                <select
                                    id="service-interval"
                                    name="intervalSeconds"
                                    value={form.intervalSeconds}
                                    onChange={handleChange}
                                >
                                    <option value={30}>30 seconds</option>
                                    <option value={60}>1 minute</option>
                                    <option value={120}>2 minutes</option>
                                    <option value={300}>5 minutes</option>
                                </select>
                            </div>

                        </div>

                        {/* BROWSER MONITORING SETTINGS */}

                        <div className="browser-monitoring-settings">

                            <div className="browser-monitoring-heading">
                                <div>
                                    <h3>Browser Performance Monitoring</h3>

                                    <p>
                                        Measure real browser page-loading
                                        performance using Playwright.
                                    </p>
                                </div>

                                <label className="browser-toggle">
                                    <input
                                        type="checkbox"
                                        name="browserMonitoringEnabled"
                                        checked={
                                            form.browserMonitoringEnabled
                                        }
                                        onChange={handleChange}
                                    />

                                    <span className="browser-toggle-slider" />
                                </label>
                            </div>

                            <div className="browser-monitoring-control">

                                <div>
                                    <label htmlFor="browser-interval">
                                        Browser check interval
                                    </label>

                                    <p>
                                        Browser checks are resource-intensive.
                                        Minimum interval is 5 minutes.
                                    </p>
                                </div>

                                <select
                                    id="browser-interval"
                                    name="browserMonitoringIntervalSeconds"
                                    value={
                                        form.browserMonitoringIntervalSeconds
                                    }
                                    onChange={handleChange}
                                    disabled={
                                        !form.browserMonitoringEnabled
                                    }
                                >
                                    <option value={300}>5 minutes</option>
                                    <option value={600}>10 minutes</option>
                                    <option value={900}>15 minutes</option>
                                    <option value={1800}>30 minutes</option>
                                    <option value={3600}>1 hour</option>
                                </select>

                            </div>

                            <div className="browser-monitoring-info">
                                {form.browserMonitoringEnabled
                                    ? "Browser monitoring is enabled for this service."
                                    : "Browser monitoring is disabled. Uptime, DNS and SSL monitoring remain active."}
                            </div>

                        </div>

                        <div className="service-form-actions">

                            <button
                                type="submit"
                                className="add-service-button"
                                disabled={submitting}
                            >
                                {submitting
                                    ? "Saving..."
                                    : editingId
                                        ? "Save changes"
                                        : "+ Add service"}
                            </button>

                            {editingId && (
                                <button
                                    type="button"
                                    className="cancel-edit-button"
                                    onClick={resetForm}
                                    disabled={submitting}
                                >
                                    Cancel
                                </button>
                            )}

                        </div>

                    </form>

                    {error && (
                        <p className="service-error">{error}</p>
                    )}

                    {success && (
                        <p className="service-success">{success}</p>
                    )}

                </section>

                {/* SERVICE LIST */}

                <section className="service-panel">

                    <div className="service-panel-heading">
                        <div>
                            <h2>Monitored services</h2>

                            <p>
                                Live status of your registered APIs and servers.
                            </p>
                        </div>

                        <span className="auto-refresh-label">
                            AUTO REFRESH - 10 SEC
                        </span>
                    </div>

                    {loading ? (

                        <p className="service-message">
                            Loading monitored services...
                        </p>

                    ) : services.length === 0 ? (

                        <div className="service-empty-state">
                            <h3>No services added yet</h3>

                            <p>
                                Add your first public API or server URL
                                using the form above.
                            </p>
                        </div>

                    ) : (

                        <div className="service-list">

                            {services.map((service) => (

                                <article
                                    className="service-item"
                                    key={service._id}
                                >

                                    <div className="service-item-main">

                                        <div className="service-item-title">

                                            <span
                                                className={`service-status-dot ${service.status}`}
                                            />

                                            <div>
                                                <h3>
                                                    <Link
                                                        to={`/services/${service._id}`}
                                                        className="service-details-link"
                                                    >
                                                        {service.name}
                                                    </Link>
                                                </h3>

                                                <p>{service.url}</p>
                                            </div>

                                        </div>

                                        <span
                                            className={`service-status-badge ${service.status}`}
                                        >
                                            {service.status}
                                        </span>

                                    </div>

                                    <div className="service-details-grid">

                                        <div>
                                            <span>RESPONSE TIME</span>
                                            <strong>
                                                {formatResponseTime(
                                                    service.lastResponseTimeMs
                                                )}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>HTTP STATUS</span>
                                            <strong>
                                                {service.lastStatusCode ?? "--"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>METHOD</span>
                                            <strong>{service.method}</strong>
                                        </div>

                                        <div>
                                            <span>UPTIME INTERVAL</span>
                                            <strong>
                                                {service.intervalSeconds}s
                                            </strong>
                                        </div>

                                    </div>

                                    <div className="service-monitoring-status">

                                        <span>
                                            Browser monitoring:
                                            {" "}
                                            <strong className={
                                                service.browserMonitoringEnabled
                                                    ? "browser-enabled"
                                                    : "browser-disabled"
                                            }>
                                                {service.browserMonitoringEnabled
                                                    ? "Enabled"
                                                    : "Disabled"}
                                            </strong>
                                        </span>

                                        {service.browserMonitoringEnabled && (
                                            <span>
                                                Every{" "}
                                                {service.browserMonitoringIntervalSeconds / 60}
                                                {" "}minutes
                                            </span>
                                        )}

                                    </div>

                                    <div className="service-item-footer">

                                        <span>
                                            Last checked:{" "}
                                            {formatDate(service.lastCheckedAt)}
                                        </span>

                                        <div className="service-action-buttons">

                                            <button
                                                className="edit-service-button"
                                                onClick={() => handleEdit(service)}
                                            >
                                                Edit
                                            </button>

                                            <button
                                                className="delete-service-button"
                                                onClick={() =>
                                                    handleDelete(service._id)
                                                }
                                                disabled={
                                                    deletingId === service._id
                                                }
                                            >
                                                {deletingId === service._id
                                                    ? "Deleting..."
                                                    : "Delete"}
                                            </button>

                                        </div>

                                    </div>

                                </article>

                            ))}

                        </div>

                    )}

                </section>

            </main>

        </div>
    );
}

export default ApiMonitoring;
