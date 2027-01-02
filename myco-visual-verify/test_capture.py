"""Exercise the offline command on two selections which display the same total."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class AttributeCapture(unittest.TestCase):
    def test_equal_totals_and_missing_attribute(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "view.html").write_text(
                '<button onclick="document.querySelector(\'line\').dataset.series=\'beta\'">Next</button>'
                '<span>12</span><svg><line x2="20" y2="20" stroke="blue" data-series="alpha" data-empty=""/></svg>',
                encoding="utf-8",
            )
            fields = {
                "total": {"selector": "span", "read": "text"},
                "series": {"selector": "line", "read": "attribute", "attribute": "data-series"},
                "empty": {"selector": "line", "read": "attribute", "attribute": "data-empty"},
            }
            plan = {
                "schema": 1, "channel": "msedge", "inputs": ["view.html"],
                "contexts": [{"id": "small", "width": 360, "height": 720}],
                "cases": [
                    {"id": "before", "page": "view.html", "actions": [], "fields": fields},
                    {"id": "after", "page": "view.html", "actions": [{"selector": "button", "click": True}],
                     "fields": fields},
                ],
            }

            def run(name):
                (root / "plan.json").write_text(json.dumps(plan), encoding="utf-8")
                return subprocess.run(
                    [sys.executable, "-I", "-B", str(Path(__file__).with_name("capture.py")),
                     directory, "plan.json", "work/" + name + ".json"],
                    capture_output=True, text=True, timeout=45,
                )

            good = run("good")
            self.assertEqual(good.returncode, 0, good.stderr)
            report = json.loads((root / "work/good.json").read_bytes())
            self.assertEqual([item["values"] for item in report["observations"]], [
                {"total": "12", "series": "alpha", "empty": ""},
                {"total": "12", "series": "beta", "empty": ""},
            ])
            for attribute, message in [("data-missing", "Missing attribute for reading series"),
                                       ("bad name", "Invalid attribute name")]:
                fields["series"]["attribute"] = attribute
                bad = run("bad")
                self.assertEqual(bad.returncode, 2)
                self.assertIn(message, bad.stderr)
                self.assertFalse((root / "work/bad.json").exists())


if __name__ == "__main__":
    unittest.main()
