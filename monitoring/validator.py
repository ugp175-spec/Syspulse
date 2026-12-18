
import math


def validate_metrics(metrics):

    if not isinstance(metrics, dict):
        return False, "Metrics must be a dictionary"

    required_fields = [
        "timestamp",
        "device",
        "cpu",
        "memory",
        "disks",
        "network",
        "processes"
    ]

    for field in required_fields:
        if field not in metrics:
            return False, f"Missing field: {field}"

    if not isinstance(metrics["device"], dict):
        return False, "Device information must be a dictionary"

    if not metrics["device"].get("device_id"):
        return False, "Missing device ID"

    if not isinstance(metrics["cpu"], dict):
        return False, "CPU information must be a dictionary"

    if not is_valid_percentage(
        metrics["cpu"].get("overall_usage_percent")
    ):
        return False, "Invalid CPU usage percentage"

    if not isinstance(metrics["memory"], dict):
        return False, "Memory information must be a dictionary"

    if not is_valid_percentage(
        metrics["memory"].get("usage_percent")
    ):
        return False, "Invalid memory usage percentage"

    if not isinstance(metrics["disks"], list):
        return False, "Disk information must be a list"

    if not isinstance(metrics["network"], dict):
        return False, "Network information must be a dictionary"

    for field in ["upload_mbps", "download_mbps"]:
        if not is_valid_non_negative_number(
            metrics["network"].get(field)
        ):
            return False, f"Invalid network value: {field}"

    processes = metrics["processes"]

    if not isinstance(processes, dict):
        return False, "Processes must be a dictionary"

    for category in ["top_cpu", "top_memory"]:

        if category not in processes:
            return False, f"Missing process category: {category}"

        if not isinstance(processes[category], list):
            return False, f"{category} must be a list"

        for process in processes[category]:

            if not isinstance(process, dict):
                return False, "Invalid process entry"

            if (
                not isinstance(process.get("pid"), int)
                or isinstance(process.get("pid"), bool)
                or process["pid"] < 0
            ):
                return False, "Invalid process ID"

            if (
                not isinstance(process.get("name"), str)
                or not process["name"].strip()
            ):
                return False, "Invalid process name"

            if not is_valid_non_negative_number(
                process.get("cpu_percent")
            ):
                return False, "Invalid process CPU usage"

            if not is_valid_percentage(
                process.get("memory_percent")
            ):
                return False, "Invalid process memory usage"

            if not is_valid_non_negative_number(
                process.get("memory_mb")
            ):
                return False, "Invalid process memory in MB"

    return True, "Metrics are valid"


def is_valid_percentage(value):

    return (
        is_valid_non_negative_number(value)
        and value <= 100
    )


def is_valid_non_negative_number(value):

    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value >= 0
    )
