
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

function PerformanceCharts({ history = [] }) {
    const chartData = history.map((record) => ({
        time: formatTime(record),
        cpu: Number(record.cpu?.overall_usage_percent ?? 0),
        memory: Number(record.memory?.usage_percent ?? 0),
        upload: Number(record.network?.upload_mbps ?? 0),
        download: Number(record.network?.download_mbps ?? 0)
    }));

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
                            <Tooltip
                                contentStyle={{
                                    background: "#101e2b",
                                    border: "1px solid #304456",
                                    borderRadius: "8px",
                                    color: "#ffffff"
                                }}
                            />
                            <Line
                                type="monotone"
                                dataKey="cpu"
                                name="CPU Usage"
                                stroke="#38bdf8"
                                strokeWidth={2}
                                dot={false}
                                activeDot={{ r: 5 }}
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
                            <Tooltip
                                contentStyle={{
                                    background: "#101e2b",
                                    border: "1px solid #304456",
                                    borderRadius: "8px",
                                    color: "#ffffff"
                                }}
                            />
                            <Line
                                type="monotone"
                                dataKey="memory"
                                name="Memory Usage"
                                stroke="#a78bfa"
                                strokeWidth={2}
                                dot={false}
                                activeDot={{ r: 5 }}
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
                            <XAxis
                                dataKey="time"
                                stroke="#8295a8"
                                minTickGap={30}
                            />
                            <YAxis stroke="#8295a8" />
                            <Tooltip
                                contentStyle={{
                                    background: "#101e2b",
                                    border: "1px solid #304456",
                                    borderRadius: "8px",
                                    color: "#ffffff"
                                }}
                            />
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
        </section>
    );
}

export default PerformanceCharts;
