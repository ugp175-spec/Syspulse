
import "./ProcessAnalytics.css";

function formatPercent(value) {
    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(1)}%`
        : "--";
}

function formatMemory(value) {
    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(1)} MB`
        : "--";
}

function ProcessTable({ title, processes, type }) {
    return (
        <div className="process-panel">

            <div className="process-panel-heading">
                <div>
                    <h3>{title}</h3>
                    <p>Top {processes.length} processes</p>
                </div>

                <span className={`process-type ${type}`}>
                    {type === "cpu" ? "CPU" : "RAM"}
                </span>
            </div>

            {processes.length === 0 ? (
                <div className="process-empty">
                    No process information available.
                </div>
            ) : (
                <div className="process-table-wrapper">
                    <table className="process-table">
                        <thead>
                            <tr>
                                <th>Process</th>
                                <th>PID</th>
                                <th>{type === "cpu" ? "CPU" : "Memory"}</th>
                                <th>RAM</th>
                            </tr>
                        </thead>

                        <tbody>
                            {processes.map((process, index) => (
                                <tr key={`${process.pid}-${index}`}>
                                    <td className="process-name">
                                        {process.name}
                                    </td>

                                    <td>{process.pid}</td>

                                    <td>
                                        {type === "cpu"
                                            ? formatPercent(process.cpu_percent)
                                            : formatPercent(process.memory_percent)}
                                    </td>

                                    <td>
                                        {formatMemory(process.memory_mb)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function ProcessAnalytics({ processes }) {
    const topCpu = Array.isArray(processes?.top_cpu)
        ? processes.top_cpu
        : [];

    const topMemory = Array.isArray(processes?.top_memory)
        ? processes.top_memory
        : [];

    return (
        <section className="process-analytics">

            <div className="process-section-heading">
                <div>
                    <h2>Process Analytics</h2>
                    <p>
                        Identify applications consuming your system resources.
                    </p>
                </div>

                <span className="process-live-indicator">
                    LIVE DATA
                </span>
            </div>

            <div className="process-grid">

                <ProcessTable
                    title="Top CPU Processes"
                    processes={topCpu}
                    type="cpu"
                />

                <ProcessTable
                    title="Top Memory Processes"
                    processes={topMemory}
                    type="memory"
                />

            </div>

        </section>
    );
}

export default ProcessAnalytics;
