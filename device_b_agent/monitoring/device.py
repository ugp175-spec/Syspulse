
import json
import os
import uuid
import socket
import platform
import psutil

from monitoring.config import DEVICE_FILE


def get_device_id():

    if os.path.exists(DEVICE_FILE):

        try:
            with open(DEVICE_FILE, "r", encoding="utf-8") as file:
                data = json.load(file)

            if data.get("device_id"):
                return data["device_id"]

        except (json.JSONDecodeError, OSError):
            pass

    device_id = str(uuid.uuid4())

    data = {
        "device_id": device_id
    }

    os.makedirs(
        os.path.dirname(DEVICE_FILE),
        exist_ok=True
    )

    with open(DEVICE_FILE, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=4)

    return device_id


def get_device_info():

    return {
        "device_id": get_device_id(),
        "hostname": socket.gethostname(),
        "operating_system": platform.system(),
        "os_version": platform.release(),
        "machine": platform.machine(),
        "logical_cpu_cores": psutil.cpu_count(logical=True)
    }
