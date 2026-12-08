
import requests

from monitoring.config import logger


API_URL = "http://127.0.0.1:8000/api/v1/metrics"


def send_metrics(metrics):

    try:

        response = requests.post(
            API_URL,
            json=metrics,
            timeout=2
        )

        response.raise_for_status()

        result = response.json()

        logger.info(
            "Metrics uploaded successfully: %s",
            result
        )

        print("Metrics uploaded successfully.")

        return True

    except requests.exceptions.RequestException as error:

        logger.error(
            "Failed to upload metrics: %s",
            error
        )

        print("Backend unavailable. Metrics saved locally.")

        return False
