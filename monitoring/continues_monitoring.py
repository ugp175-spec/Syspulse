import psutil
import time
import socket
import platform
import json

from datetime import datetime


INTERVAL = 3

OUTPUT_FILE = "monitoring/metrics.jsonl"

def get_disk_metrics() :
    disk_data = []

    partitions = psutil.disk_partitions(all=False)

    for partition in partitions:

        try:
            usage = psutil.disk_usage(partition.mountpoint)

            disk_data.append({
                "device": partition.device,
                "mountpoint": partition.mountpoint,
                "filesystem": partition.fstype,
                "total_gb": round(usage.total / (1024 ** 3), 2),
                "used_gb": round(usage.used / (1024 ** 3), 2),
                "free_gb": round(usage.free / (1024 ** 3), 2),
                "usage_percent": usage.percent
            })

        except (PermissionError, OSError):
            continue

    return disk_data

def collect_system_metrics(cpu_per_core,upload_mbps,download_mbps):

    cpu_average = round(sum(cpu_per_core) / len(cpu_per_core), 2) if cpu_per_core else 0 
    #cpu average usage across all cores

    memory = psutil.virtual_memory()

    # Network information
    network = psutil.net_io_counters()

    # Device information
    hostname = socket.gethostname()

    metrics = {

        "timestamp": datetime.now().astimezone().isoformat(),

        "device": {
            "hostname": hostname,
            "operating_system": platform.system(),
            "os_version": platform.release(),
            "logical_cpu_cores": psutil.cpu_count(logical=True)
        },

        "cpu": {
            "overall_usage_percent": cpu_average,
            "per_core_usage_percent": [
                round(value, 2) for value in cpu_per_core
            ]
        },

        "memory": {
            "total_gb": round(memory.total / (1024 ** 3), 2),
            "used_gb": round(memory.used / (1024 ** 3), 2),
            "available_gb": round(memory.available / (1024 ** 3), 2),
            "usage_percent": memory.percent
        },

        "disks": get_disk_metrics(),

        "network": {
            "upload_mbps": round(upload_mbps, 3),
            "download_mbps": round(download_mbps, 3),
            "total_bytes_sent": network.bytes_sent,
            "total_bytes_received": network.bytes_recv
        }
    }

    return metrics


def main():

    print("===== SYSPULSE CONTINUOUS MONITOR =====")
    print("Monitoring interval:", INTERVAL, "seconds")
    print("Press CTRL + C to stop.\n")

    # Initialize CPU measurement
    psutil.cpu_percent(interval=None, percpu=True)

    # Get initial network counters
    previous_network = psutil.net_io_counters()
    previous_time = time.monotonic()

    try:

        while True:

            time.sleep(INTERVAL)

            # Measure elapsed time
            current_time = time.monotonic()
            elapsed_time = current_time - previous_time

            # Get current network counters
            current_network = psutil.net_io_counters()

            # Calculate network speed
            upload_mbps = (
                (current_network.bytes_sent - previous_network.bytes_sent)
                * 8 / 1_000_000 / elapsed_time
            )

            download_mbps = (
                (current_network.bytes_recv - previous_network.bytes_recv)
                * 8 / 1_000_000 / elapsed_time
            )

            # Update previous readings
            previous_network = current_network
            previous_time = current_time

            # Collect CPU usage per core
            cpu_per_core = psutil.cpu_percent(
                interval=None,
                percpu=True
            )

            # Collect all system metrics
            metrics = collect_system_metrics(
                cpu_per_core,
                upload_mbps,
                download_mbps
            )

            # Display metrics
            print("\n" + "=" * 45)
            print(json.dumps(metrics, indent=4))

            # Save one JSON record per line
            with open(OUTPUT_FILE, "a", encoding="utf-8") as file:
                file.write(json.dumps(metrics) + "\n")

    except KeyboardInterrupt:

        print("\nSysPulse monitoring stopped.")


if __name__ == "__main__":
    main()
