
import os
import logging

BASE_DIR = os.path.dirname(
    os.path.dirname(os.path.abspath(__file__))
)

MONITORING_INTERVAL = 3

OUTPUT_FILE = os.path.join(
    BASE_DIR,
    "monitoring",
    "metrics.jsonl"
)

DEVICE_FILE = os.path.join(
    BASE_DIR,
    "monitoring",
    "device.json"
)

LOG_DIR = os.path.join(BASE_DIR, "logs")

LOG_FILE = os.path.join(
    LOG_DIR,
    "monitor.log"
)

TOP_PROCESSES_LIMIT = 5

os.makedirs(LOG_DIR, exist_ok=True)

logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger("SysPulse")
