
import "./ResourceCapacity.css";

const MIN_HISTORY_HOURS = 1;
const MIN_SAMPLES = 10;

// ======================================
// RESOURCE PRESSURE STATUS
// ======================================

function getPressure(value) {
    const percentage = Number(value);

    if (!Number.isFinite(percentage)) {
        return {
            label: "Unavailable",
            className: "capacity-neutral"
        };
    }

    if (percentage >= 90) {
        return {
            label: "Critical",
            className: "capacity-critical"
        };
    }

    if (percentage >= 80) {
        return {
            label: "Warning",
            className: "capacity-warning"
        };
    }

    return {
        label: "Healthy",
        className: "capacity-healthy"
    };
}

// ======================================
// DISK STORAGE GROWTH ESTIMATION
// ======================================

function estimateDiskGrowth(history, currentDisk) {
    const key = `${currentDisk.device || ""}-${currentDisk.mountpoint || ""}`;

    const samples = history
        .map((record) => {
            const disk = (record.disks || []).find(
                (item) =>
                    `${item.device || ""}-${item.mountpoint || ""}` === key
            );

            if (!disk) return null;

            const timestamp = record.timestamp || record.received_at;
            const time = new Date(timestamp).getTime();
            const used = Number(disk.used_gb);

            if (!Number.isFinite(time) || !Number.isFinite(used)) {
                return null;
            }

            return { time, used };
        })
        .filter(Boolean)
        .sort((a, b) => a.time - b.time);

    if (samples.length < MIN_SAMPLES) {
        return {
            growthPerDay: null,
            daysUntilFull: null,
            message: "Collect more historical data"
        };
    }

    const first = samples[0];
    const latest = samples[samples.length - 1];

    const elapsedHours = (latest.time - first.time) / 3600000;

    if (elapsedHours < MIN_HISTORY_HOURS) {
        return {
            growthPerDay: null,
            daysUntilFull: null,
            message: "Waiting for at least 1 hour of history"
        };
    }

    // Linear regression

    const startTime = first.time;

    const points = samples.map((sample) => ({
        x: (sample.time - startTime) / 86400000,
        y: sample.used
    }));

    const meanX =
        points.reduce((sum, point) => sum + point.x, 0) / points.length;

    const meanY =
        points.reduce((sum, point) => sum + point.y, 0) / points.length;

    let numerator = 0;
    let denominator = 0;

    points.forEach((point) => {
        numerator += (point.x - meanX) * (point.y - meanY);
        denominator += (point.x - meanX) ** 2;
    });

    if (denominator === 0) {
        return {
            growthPerDay: null,
            daysUntilFull: null,
            message: "Insufficient time variation"
        };
    }

    const growthPerDay = numerator / denominator;

    if (!Number.isFinite(growthPerDay) || growthPerDay <= 0) {
        return {
            growthPerDay: Number.isFinite(growthPerDay)
                ? growthPerDay
                : null,
            daysUntilFull: null,
            message: "No increasing storage trend"
        };
    }

    const freeSpace = Number(currentDisk.free_gb);

    if (!Number.isFinite(freeSpace) || freeSpace < 0) {
        return {
            growthPerDay,
            daysUntilFull: null,
            message: "Disk capacity information unavailable"
        };
    }

    return {
        growthPerDay,
        daysUntilFull: freeSpace / growthPerDay,
        message: null
    };
}

// ======================================
// CPU AND MEMORY TREND ANALYSIS
// ======================================

function analyzeResourceTrend(history, metricType) {
    if (!Array.isArray(history) || history.length < MIN_SAMPLES) {
        return {
            average: null,
            change: null,
            direction: "Insufficient data",
            message: "Collect more historical samples"
        };
    }

    const samples = history
        .map((record) => {
            const value =
                metricType === "cpu"
                    ? Number(record.cpu?.overall_usage_percent)
                    : Number(record.memory?.usage_percent);

            return Number.isFinite(value) ? value : null;
        })
        .filter((value) => value !== null);

    if (samples.length < MIN_SAMPLES) {
        return {
            average: null,
            change: null,
            direction: "Insufficient data",
            message: "Collect more historical samples"
        };
    }

    // Compare the earlier and latest portions of history.

    const windowSize = Math.max(
        5,
        Math.floor(samples.length / 3)
    );

    const firstWindow = samples.slice(0, windowSize);
    const latestWindow = samples.slice(-windowSize);

    const average = (values) =>
        values.reduce((sum, value) => sum + value, 0) / values.length;

    const firstAverage = average(firstWindow);
    const latestAverage = average(latestWindow);
    const overallAverage = average(samples);

    const change = latestAverage - firstAverage;

    let direction = "Stable";

    if (change >= 5) {
        direction = "Increasing";
    } else if (change <= -5) {
        direction = "Decreasing";
    }

    return {
        average: overallAverage,
        change,
        direction,
        message: null
    };
}

// ======================================
// TREND STATUS
// ======================================

function getTrendStatus(direction) {
    if (direction === "Increasing") {
        return {
            label: "Increasing",
            className: "capacity-warning"
        };
    }

    if (direction === "Decreasing") {
        return {
            label: "Decreasing",
            className: "capacity-healthy"
        };
    }

    if (direction === "Stable") {
        return {
            label: "Stable",
            className: "capacity-neutral"
        };
    }

    return {
        label: "Insufficient data",
        className: "capacity-neutral"
    };
}

// ======================================
// CAPACITY CARD
// ======================================

function CapacityCard({ title, value, description, status }) {
    return (
        <div className="capacity-card">

            <div className="capacity-card-heading">
                <p>{title}</p>

                <span className={status.className}>
                    {status.label}
                </span>
            </div>

            <h2>{value}</h2>

            <p className="capacity-description">
                {description}
            </p>

        </div>
    );
}

// ======================================
// RESOURCE TREND CARD
// ======================================

function TrendCard({ title, trend }) {
    const status = getTrendStatus(trend.direction);

    return (
        <div className="capacity-card">

            <div className="capacity-card-heading">
                <p>{title}</p>

                <span className={status.className}>
                    {status.label}
                </span>
            </div>

            <h2>
                {trend.average === null
                    ? "--"
                    : `${trend.average.toFixed(1)}%`}
            </h2>

            <p className="capacity-description">
                Historical average usage
            </p>

            <div className="capacity-forecast-item">

                <span>Change between periods</span>

                <strong>
                    {trend.change === null
                        ? trend.message
                        : `${trend.change > 0 ? "+" : ""}${trend.change.toFixed(1)}%`}
                </strong>

            </div>

        </div>
    );
}

// ======================================
// MAIN RESOURCE CAPACITY COMPONENT
// ======================================

function ResourceCapacity({
    metrics,
    history = [],
    diskHistory = []
}) {
    if (!metrics) return null;

    const cpu = Number(metrics.cpu?.overall_usage_percent);
    const memory = Number(metrics.memory?.usage_percent);

    const disks = metrics.disks || [];

    const cpuStatus = getPressure(cpu);
    const memoryStatus = getPressure(memory);

    // Historical resource trends

    const cpuTrend = analyzeResourceTrend(history, "cpu");
    const memoryTrend = analyzeResourceTrend(history, "memory");

    // Recommendations

    const recommendations = [];

    // CPU recommendations

    if (cpu >= 90) {
        recommendations.push(
            "CPU usage is critically high. Investigate resource-intensive processes."
        );
    } else if (cpu >= 80) {
        recommendations.push(
            "CPU usage is elevated. Monitor high-usage processes."
        );
    }

    if (cpuTrend.direction === "Increasing") {
        recommendations.push(
            "CPU usage is increasing over recent samples. Investigate processes contributing to the upward trend."
        );
    }

    // Memory recommendations

    if (memory >= 90) {
        recommendations.push(
            "Memory usage is critically high. Consider reducing memory consumption."
        );
    } else if (memory >= 80) {
        recommendations.push(
            "Memory usage is elevated. Review memory-intensive processes."
        );
    }

    if (memoryTrend.direction === "Increasing") {
        recommendations.push(
            "Memory consumption is increasing. Check for memory-intensive applications or possible memory leaks."
        );
    }

    // Disk recommendations

    disks.forEach((disk) => {
        const usage = Number(disk.usage_percent);

        if (usage >= 95) {
            recommendations.push(
                `${disk.mountpoint || disk.device}: storage is critically full.`
            );
        } else if (usage >= 85) {
            recommendations.push(
                `${disk.mountpoint || disk.device}: storage is approaching capacity.`
            );
        }
    });

    // ======================================
    // UI
    // ======================================

    return (
        <section className="resource-capacity">

            {/* HEADER */}

            <div className="capacity-heading">

                <div>
                    <h2>Resource Capacity Intelligence</h2>

                    <p>
                        Current resource pressure and historical growth analysis
                    </p>
                </div>

                <span className="capacity-live">
                    LIVE ANALYSIS
                </span>

            </div>

            {/* CURRENT CPU AND MEMORY */}

            <div className="capacity-grid">

                <CapacityCard
                    title="CPU Pressure"
                    value={Number.isFinite(cpu) ? `${cpu.toFixed(1)}%` : "--"}
                    description="Current processor utilization"
                    status={cpuStatus}
                />

                <CapacityCard
                    title="Memory Pressure"
                    value={Number.isFinite(memory)
                        ? `${memory.toFixed(1)}%`
                        : "--"}
                    description="Current physical memory utilization"
                    status={memoryStatus}
                />

            </div>

            {/* HISTORICAL RESOURCE TRENDS */}

            <div className="capacity-disk-section">

                <h3>Resource Trend Analysis</h3>

                <p>
                    Compares earlier and recent historical samples to identify
                    increasing, decreasing or stable resource usage.
                </p>

                <div className="capacity-grid">

                    <TrendCard
                        title="CPU Usage Trend"
                        trend={cpuTrend}
                    />

                    <TrendCard
                        title="Memory Usage Trend"
                        trend={memoryTrend}
                    />

                </div>

            </div>

            {/* DISK FORECAST */}

            <div className="capacity-disk-section">

                <h3>Disk Capacity Forecast</h3>

                <p>
                    Estimates use linear regression across dedicated one-hour
                    disk history. Predictions are displayed only after at
                    least one hour of observations.
                </p>

                {disks.length === 0 ? (

                    <div className="capacity-empty">
                        No disk information available.
                    </div>

                ) : (

                    <div className="capacity-disk-grid">

                        {disks.map((disk, index) => {

                            const estimate = estimateDiskGrowth(
                                diskHistory,
                                disk
                            );

                            const status = getPressure(
                                disk.usage_percent
                            );

                            return (
                                <div
                                    className="capacity-disk-card"
                                    key={`${disk.device}-${disk.mountpoint}-${index}`}
                                >

                                    <div className="capacity-card-heading">

                                        <strong>
                                            {disk.mountpoint || disk.device}
                                        </strong>

                                        <span className={status.className}>
                                            {status.label}
                                        </span>

                                    </div>

                                    <div className="capacity-disk-values">

                                        <span>
                                            Used: {Number(disk.used_gb || 0).toFixed(2)} GB
                                        </span>

                                        <span>
                                            Free: {Number(disk.free_gb || 0).toFixed(2)} GB
                                        </span>

                                    </div>

                                    <div className="capacity-forecast-item">

                                        <span>Daily storage change</span>

                                        <strong>
                                            {estimate.growthPerDay === null
                                                ? "--"
                                                : `${estimate.growthPerDay.toFixed(3)} GB/day`}
                                        </strong>

                                    </div>

                                    <div className="capacity-forecast-item">

                                        <span>Estimated time until full</span>

                                        <strong>
                                            {estimate.daysUntilFull === null
                                                ? estimate.message
                                                : estimate.daysUntilFull > 36500
                                                    ? "Over 100 years"
                                                    : `${Math.ceil(estimate.daysUntilFull)} days`}
                                        </strong>

                                    </div>

                                </div>
                            );
                        })}

                    </div>

                )}

            </div>

            {/* CAPACITY RECOMMENDATIONS */}

            <div className="capacity-recommendations">

                <h3>Capacity Recommendations</h3>

                {recommendations.length === 0 ? (

                    <p className="capacity-all-good">
                        All monitored resources are currently within normal
                        thresholds and no increasing trends were detected.
                    </p>

                ) : (

                    recommendations.map((recommendation, index) => (

                        <div
                            className="capacity-recommendation"
                            key={index}
                        >
                            <span>!</span>

                            <p>{recommendation}</p>

                        </div>

                    ))

                )}

            </div>

        </section>
    );
}

export default ResourceCapacity;
