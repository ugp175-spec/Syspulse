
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
            timeout=5
        )

        response.raise_for_status()

        logger.info(
            "Metrics uploaded successfully for device %s",
            device_id
        )

        print("Metrics uploaded successfully.")

        return True

    except requests.exceptions.HTTPError as error:

        response = error.response

        status_code = (
            response.status_code
            if response is not None
            else "Unknown"
        )

        response_text = (
            response.text[:1000]
            if response is not None
            else str(error)
        )

        logger.error(
            "Metrics upload failed. Status: %s, Response: %s",
            status_code,
            response_text
        )

        print("Upload rejected. Status:", status_code)

        if response is not None:
            print("Response:", response_text)

        return False

    except requests.exceptions.RequestException as error:

        logger.error(
            "Metrics upload connection failed: %s",
            error
        )

        print("Upload connection error:", str(error))

        return False
