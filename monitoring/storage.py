
import json
import os

from monitoring.config import OUTPUT_FILE, logger


def save_metrics(metrics):

    os.makedirs(
        os.path.dirname(OUTPUT_FILE),
        exist_ok=True
    )

    with open(
        OUTPUT_FILE,
        "a",
        encoding="utf-8"
    ) as file:

        file.write(
            json.dumps(metrics, allow_nan=False) + "\n"
        )

    logger.info("Metrics saved successfully")
