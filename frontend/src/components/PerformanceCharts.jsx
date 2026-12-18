
import {
    ResponsiveContainer,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend
} from "recharts";

import "./PerformanceCharts.css";

function formatTime(record) {
    const dateValue = record.timestamp || record.received_at;

    if (!dateValue) return "--";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "--";

    return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function getDiskKey(disk) {
    return `${disk.device || ""}-${disk.mountpoint || ""}`;
}

function getDiskHistory(history) {
    const diskMap = new Map();

    history.forEach((record) => {
        (record.disks || []).forEach((disk) => {
            const key = getDiskKey(disk);

            if (!diskMap.has(key)) {
                diskMap.set(key, {
                    key,
                    name: disk.mountpoint || disk.device || "Disk"
                });
            }
        });
    });

    return Array.from(diskMap.values());
}

function getDiskChartData(history, diskKey) {
    return history.map((record) => {
        const disk = (record.disks || []).find(
            (item) => getDiskKey(item) === diskKey
        );

        return {
            time: formatTime(record),
            usage: disk ? Number(disk.usage_percent || 0) : null
        };
    });
}

function formatGB(value) {
    return `${Number(value || 0).toFixed(2)} GB`;
}

function getDiskStatus(percent) {
    if (percent >= 95) {
        return { label: "Critical", className: "disk-critical" };
    }

    if (percent >= 85) {
        return { label: "Warning", className: "disk-warning" };
    }

    return { label: "Healthy", className: "disk-healthy" };
}

function PerformanceCharts({ history = [] }) {
    const chartData = history.map((record) => ({
        time: formatTime(record),
        cpu: Number(record.cpu?.overall_usage_percent ?? 0),
        memory: Number(record.memory?.usage_percent ?? 0),
        upload: Number(record.network?.upload_mbps ?? 0),
        download: Number(record.network?.download_mbps ?? 0)
    }));

    const disks = getDiskHistory(history);

    const latestRecord = history[history.length - 1];

    const latestDisks = latestRecord?.disks || [];

    const diskGrowth = disks.map((diskInfo) => {
        const records = history
            .map((record) => {
                const disk = (record.disks || []).find(
                    (item) => getDiskKey(item) === diskInfo.key
                );

                return disk ? Number(disk.used_gb || 0) : null;
            })
            .filter((value) => value !== null);

        const first = records[0] ?? 0;
        const latest = records[records.length - 1] ?? 0;

        return {
            ...diskInfo,
            first,
            latest,
            change: latest - first
        };
    });

    if (chartData.length === 0) {
        return (
            <section className="charts-section">
                <div className="charts-heading">
                    <div>
                        <h2>Performance History</h2>
                        <p>Historical system performance</p>
                    </div>
                </div>

                <div className="chart-empty">
                    No historical metrics available yet.
                    Keep your monitoring agent running to collect data.
                </div>
            </section>
        );
    }

    return (
        <section className="charts-section">
            <div className="charts-heading">
                <div>
                    <h2>Performance History</h2>
                    <p>Last {chartData.length} monitoring records</p>
                </div>

                <span className="live-indicator">
                    <span className="live-dot"></span>
                    Live updates
                </span>
            </div>

            <div className="charts-grid">

                <div className="chart-card">
                    <div className="chart-title">
                        <h3>CPU Usage</h3>
                        <span>Percentage (%)</span>
                    </div>

                    <ResponsiveContainer width="100%" height={260}>
                        <LineChart data={chartData}>
                            <CartesianGrid stroke="#263746" strokeDasharray="3 3" />
                            <XAxis dataKey="time" stroke="#8295a8" minTickGap={30} />
                            <YAxis stroke="#8295a8" domain={[0, 100]} unit="%" />
                            <Tooltip />
                            <Line
                                type="monotone"
                                dataKey="cpu"
                                name="CPU Usage"
                                stroke="#38bdf8"
                                strokeWidth={2}
                                dot={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                <div className="chart-card">
                    <div className="chart-title">
                        <h3>Memory Usage</h3>
                        <span>Percentage (%)</span>
                    </div>

                    <ResponsiveContainer width="100%" height={260}>
                        <LineChart data={chartData}>
                            <CartesianGrid stroke="#263746" strokeDasharray="3 3" />
                            <XAxis dataKey="time" stroke="#8295a8" minTickGap={30} />
                            <YAxis stroke="#8295a8" domain={[0, 100]} unit="%" />
                            <Tooltip />
                            <Line
                                type="monotone"
                                dataKey="memory"
                                name="Memory Usage"
                                stroke="#a78bfa"
                                strokeWidth={2}
                                dot={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                <div className="chart-card chart-card-wide">
                    <div className="chart-title">
                        <h3>Network Traffic</h3>
                        <span>Megabits per second (Mbps)</span>
                    </div>

                    <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={chartData}>
                            <CartesianGrid stroke="#263746" strokeDasharray="3 3" />
                            <XAxis dataKey="time" stroke="#8295a8" minTickGap={30} />
                            <YAxis stroke="#8295a8" />
                            <Tooltip />
                            <Legend />
                            <Line
                                type="monotone"
                                dataKey="upload"
                                name="Upload"
                                stroke="#34d399"
                                strokeWidth={2}
                                dot={false}
                            />
                            <Line
                                type="monotone"
                                dataKey="download"
                                name="Download"
                                stroke="#fb923c"
                                strokeWidth={2}
                                dot={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

            </div>

            <div className="disk-analytics">
                <div className="disk-section-heading">
                    <div>
                        <h2>Disk Capacity Analysis</h2>
                        <p>Storage usage and historical changes</p>
                    </div>
                </div>

                <div className="disk-capacity-grid">
                    {latestDisks.map((disk, index) => {
                        const status = getDiskStatus(
                            Number(disk.usage_percent || 0)
                        );

                        return (
                            <div
                                className="disk-capacity-card"
                                key={getDiskKey(disk) || index}
                            >
                                <div className="disk-card-heading">
                                    <h3>{disk.mountpoint || disk.device}</h3>
                                    <span className={status.className}>
                                        {status.label}
                                    </span>
                                </div>

                                <div className="disk-usage-value">
                                    {Number(disk.usage_percent || 0).toFixed(1)}%
                                </div>

                                <div className="disk-progress-track">
                                    <div
                                        className={`disk-progress-fill ${status.className}`}
                                        style={{
                                            width: `${Math.min(
                                                100,
                                                Math.max(
                                                    0,
                                                    Number(disk.usage_percent || 0)
                                                )
                                            )}%`
                                        }}
                                    />
                                </div>

                                <div className="disk-storage-details">
                                    <span>Used: {formatGB(disk.used_gb)}</span>
                                    <span>Free: {formatGB(disk.free_gb)}</span>
                                </div>

                                <div className="disk-total">
                                    Total capacity: {formatGB(disk.total_gb)}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {disks.length > 0 && (
                    <div className="disk-trends">
                        <h3>Disk Usage Trends</h3>

                        <div className="disk-trend-grid">
                            {disks.map((disk) => (
                                <div className="chart-card" key={disk.key}>
                                    <div className="chart-title">
                                        <h3>{disk.name}</h3>
                                        <span>Usage (%)</span>
                                    </div>

                                    <ResponsiveContainer width="100%" height={230}>
                                        <LineChart
                                            data={getDiskChartData(
                                                history,
                                                disk.key
                                            )}
                                        >
                                            <CartesianGrid
                                                stroke="#263746"
                                                strokeDasharray="3 3"
                                            />
                                            <XAxis
                                                dataKey="time"
                                                stroke="#8295a8"
                                                minTickGap={30}
                                            />
                                            <YAxis
                                                stroke="#8295a8"
                                                domain={[0, 100]}
                                                unit="%"
                                            />
                                            <Tooltip />
                                            <Line
                                                type="monotone"
                                                dataKey="usage"
                                                name="Disk Usage"
                                                stroke="#fbbf24"
                                                strokeWidth={2}
                                                dot={false}
                                                connectNulls
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="disk-growth">
                    <h3>Storage Growth During Recorded Period</h3>

                    <p className="disk-growth-note">
                        Change in used storage between the first and latest
                        available records. This is not a long-term growth forecast.
                    </p>

                    <div className="disk-growth-grid">
                        {diskGrowth.map((disk) => (
                            <div className="disk-growth-card" key={disk.key}>
                                <span>{disk.name}</span>
                                <strong>
                                    {disk.change > 0 ? "+" : ""}
                                    {disk.change.toFixed(2)} GB
                                </strong>
                                <small>
                                    First: {formatGB(disk.first)} · Latest:{" "}
                                    {formatGB(disk.latest)}
                                </small>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

export default PerformanceCharts;
