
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

            process_info = {
                "pid": process.pid,
                "name": process.name(),

                "cpu_percent": round(
                    process.cpu_percent(interval=None), 2
                ),

                "memory_percent": round(
                    process.memory_percent(), 2
                )
            }

            processes.append(process_info)

        except (
            psutil.NoSuchProcess,
            psutil.AccessDenied,
            psutil.ZombieProcess
        ):

            continue

    processes.sort(
        key=lambda process: process["cpu_percent"],
        reverse=True
    )

    return processes[:TOP_PROCESSES_LIMIT]
