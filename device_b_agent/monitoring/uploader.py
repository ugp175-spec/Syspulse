
import os
import requests

from dotenv import load_dotenv

from monitoring.config import logger, BASE_DIR


# Load secrets from the project root .env file
ENV_FILE = os.path.join(BASE_DIR, ".env")

load_dotenv(ENV_FILE)


API_URL = os.getenv(
    "SYSPULSE_API_URL",
    "http://127.0.0.1:8000/api/v1/metrics"
)

API_KEY = os.getenv("SYSPULSE_API_KEY")


def send_metrics(metrics):

    device_id = metrics.get(
        "device", {}
    ).get("device_id")

    if not API_KEY:

        logger.error("Device API key is missing from .env")

        print("Upload failed: API key is not configured.")

        return False

    if not device_id:

        logger.error("Device ID is missing from metrics")

        print("Upload failed: Device ID is missing.")

        return False

    headers = {
        "x-device-id": device_id,
        "x-api-key": API_KEY
    }

    try:

        response = requests.post(
            API_URL,
            json=metrics,
            headers=headers,
            timeout=2
        )

        response.raise_for_status()

        result = response.json()

        logger.info(
            "Metrics uploaded successfully for device %s",
            device_id
        )

        print("Metrics uploaded successfully.")

        return True

    except requests.exceptions.RequestException as error:

        logger.error(
            "Metrics upload failed: %s",
            error
        )

        print("Backend unavailable or request rejected.")

        return False
