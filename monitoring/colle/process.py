
import psutil
import time

from monitoring.config import TOP_PROCESSES_LIMIT


def get_process_metrics():

    active_processes = []

    for process in psutil.process_iter():

        try:
            process.cpu_percent(interval=None)
            active_processes.append(process)

        except (
            psutil.NoSuchProcess,
            psutil.AccessDenied,
            psutil.ZombieProcess
        ):
            continue

    time.sleep(0.1)

    processes = []

    for process in active_processes:

        try:
            with process.oneshot():

                memory_info = process.memory_info()

                process_info = {
                    "pid": process.pid,
                    "name": process.name(),
                    "cpu_percent": round(
                        process.cpu_percent(interval=None), 2
                    ),
                    "memory_percent": round(
                        process.memory_percent(), 2
                    ),
                    "memory_mb": round(
                        memory_info.rss / (1024 * 1024), 2
                    )
                }

                if process.pid != 0:
                    processes.append(process_info)

        except (
            psutil.NoSuchProcess,
            psutil.AccessDenied,
            psutil.ZombieProcess
        ):
            continue

    top_cpu_processes = sorted(
        processes,
        key=lambda process: process["cpu_percent"],
        reverse=True
    )[:TOP_PROCESSES_LIMIT]

    top_memory_processes = sorted(
        processes,
        key=lambda process: process["memory_mb"],
        reverse=True
    )[:TOP_PROCESSES_LIMIT]

    return {
        "top_cpu": top_cpu_processes,
        "top_memory": top_memory_processes
    }
