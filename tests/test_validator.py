
import unittest

from monitoring.validator import validate_metrics


class TestMetricValidator(unittest.TestCase):

    def setUp(self):

        self.valid_metrics = {
            "timestamp": "2026-12-05T11:00:00+05:30",

            "device": {
                "device_id": "test-device-123"
            },

            "cpu": {
                "overall_usage_percent": 45.5
            },

            "memory": {
                "usage_percent": 60.0
            },

            "disks": [],

            "network": {
                "upload_mbps": 2.5,
                "download_mbps": 5.0
            },

            "processes": [
                {
                    "pid": 1234,
                    "name": "chrome.exe",
                    "cpu_percent": 25.0,
                    "memory_percent": 10.0
                }
            ]
        }

    def test_valid_metrics(self):

        valid, message = validate_metrics(
            self.valid_metrics
        )

        self.assertTrue(valid)

    def test_missing_field(self):

        metrics = self.valid_metrics.copy()

        del metrics["cpu"]

        valid, message = validate_metrics(metrics)

        self.assertFalse(valid)

    def test_invalid_cpu(self):

        metrics = self.valid_metrics.copy()

        metrics["cpu"] = {
            "overall_usage_percent": -10
        }

        valid, message = validate_metrics(metrics)

        self.assertFalse(valid)

    def test_invalid_network(self):

        metrics = self.valid_metrics.copy()

        metrics["network"] = {
            "upload_mbps": -5,
            "download_mbps": 2
        }

        valid, message = validate_metrics(metrics)

        self.assertFalse(valid)

    def test_invalid_device_id(self):

        metrics = self.valid_metrics.copy()

        metrics["device"] = {
            "device_id": ""
        }

        valid, message = validate_metrics(metrics)

        self.assertFalse(valid)

    def test_invalid_process(self):

        metrics = self.valid_metrics.copy()

        metrics["processes"] = [
            {
                "pid": "wrong",
                "name": "chrome.exe",
                "cpu_percent": 10,
                "memory_percent": 5
            }
        ]

        valid, message = validate_metrics(metrics)

        self.assertFalse(valid)


if __name__ == "__main__":

    unittest.main()
