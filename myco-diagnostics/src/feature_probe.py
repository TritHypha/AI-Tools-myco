"""Optional feature observations for trusted Python workloads. No global hooks or output."""
from contextlib import contextmanager


class Feature:
    def __init__(self, path, eligible, reason=""):
        if not isinstance(path, str) or not path or type(eligible) is not bool:
            raise ValueError("Expected feature and boolean eligibility")
        self.row = dict(path=path, mode="normal", eligible=eligible, reason=reason,
                        entered=False, completed=False, used=None if eligible else False,
                        traceComplete=False)

    @contextmanager
    def run(self):
        if not self.row["eligible"] or self.row["entered"]:
            raise ValueError("Ineligible or repeated feature attempt")
        self.row["entered"] = True
        yield
        self.row["completed"] = True

    def finish(self, used):
        if type(used) is not bool or used and not self.row["completed"]:
            raise ValueError("Invalid contribution")
        self.row.update(used=used, traceComplete=True)
        return self.row.copy()
