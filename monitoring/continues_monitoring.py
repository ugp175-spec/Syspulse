
import psutil
import time
import json

from datetime import datetime

from monitoring.config import (
    MONITORING_INTERVAL,
    logger
)

from monitoring.uploader import send_metrics

from monitoring.device import get_device_info

from monitoring.colle.process import get_process_metrics

from monitoring.storage import save_metrics

from monitoring.validator import validate_metrics


INTERVAL = MONITORING_INTERVAL


def get_disk_metrics():

    disk_data = []

    partitions = psutil.disk_partitions(all=False)

    for partition in partitions:

        try:

            usage = psutil.disk_usage(partition.mountpoint)

            disk_data.append({
                "device": partition.device,
                "mountpoint": partition.mountpoint,
                "filesystem": partition.fstype,
                "total_gb": round(
                    usage.total / (1024 ** 3), 2
                ),
                "used_gb": round(
                    usage.used / (1024 ** 3), 2
                ),
                "free_gb": round(
                    usage.free / (1024 ** 3), 2
                ),
                "usage_percent": usage.percent
            })

        except (PermissionError, OSError):
            continue

    return disk_data


def collect_system_metrics(
    cpu_per_core,
    upload_mbps,
    download_mbps
):

    cpu_average = (
        round(sum(cpu_per_core) / len(cpu_per_core), 2)
        if cpu_per_core else 0
    )

    memory = psutil.virtual_memory()

    network = psutil.net_io_counters()

    metrics = {

        "timestamp": datetime.now().astimezone().isoformat(),

        "device": get_device_info(),

        "cpu": {
            "overall_usage_percent": cpu_average,
            "per_core_usage_percent": [
                round(value, 2)
                for value in cpu_per_core
            ]
        },

        "memory": {
            "total_gb": round(
                memory.total / (1024 ** 3), 2
            ),
            "used_gb": round(
                memory.used / (1024 ** 3), 2
            ),
            "available_gb": round(
                memory.available / (1024 ** 3), 2
            ),
            "usage_percent": memory.percent
        },

        "disks": get_disk_metrics(),

        "network": {
            "upload_mbps": round(upload_mbps, 3),
            "download_mbps": round(download_mbps, 3),
            "total_bytes_sent": network.bytes_sent,
            "total_bytes_received": network.bytes_recv
        },

        "processes": get_process_metrics()

    }

    return metrics


def main():

    print("===== SYSPULSE MONITORING AGENT =====")

    print("Monitoring interval:", INTERVAL, "seconds")

    print("Press CTRL + C to stop.\n")

    psutil.cpu_percent(
        interval=None,
        percpu=True
    )

    previous_network = psutil.net_io_counters()

    previous_time = time.monotonic()

    logger.info("SysPulse monitoring started")

    try:

        while True:

            time.sleep(INTERVAL)

            try:

                current_time = time.monotonic()

                elapsed_time = current_time - previous_time

                current_network = psutil.net_io_counters()

                upload_mbps = (
                    max(
                        0,
                        current_network.bytes_sent
                        - previous_network.bytes_sent
                    )
                    * 8 / 1_000_000 / elapsed_time
                )

                download_mbps = (
                    max(
                        0,
                        current_network.bytes_recv
                        - previous_network.bytes_recv
                    )
                    * 8 / 1_000_000 / elapsed_time
                )

                previous_network = current_network

                previous_time = current_time

                cpu_per_core = psutil.cpu_percent(
                    interval=None,
                    percpu=True
                )

                metrics = collect_system_metrics(
                    cpu_per_core,
                    upload_mbps,
                    download_mbps
                )

                is_valid, message = validate_metrics(metrics)

                if not is_valid:

                    logger.warning(
                        "Invalid metrics skipped: %s",
                        message
                    )

                    print("Invalid metrics:", message)

                    continue

                print("\n" + "=" * 45)

                print(
                    json.dumps(metrics, indent=4)
                )

                save_metrics(metrics)

                send_metrics(metrics)

            except Exception:

                logger.exception(
                    "Unexpected monitoring error"
                )

                print(
                    "An error occurred. Check logs/monitor.log"
                )

                continue

    except KeyboardInterrupt:

        logger.info("SysPulse monitoring stopped")

        print("\nSysPulse monitoring stopped.")


if __name__ == "__main__":
    main()
