# Myco Monitor

A foreground check for two ordered CSV tables. Useful for classification, counts, rank forecasts, test matrices and integer identifiers. The default runs once on the CPU. No scheduler, network service or dependency installation is required. The tool reads project data and writes only its local history. Use Python 3.12 or later.

~~~powershell
python -I -B myco-monitor/test_monitor.py
python -I -B myco-monitor/monitor.py PROJECT --plan checks/pairs.json
python -I -B myco-monitor/monitor.py PROJECT --plan checks/pairs.json --watch --interval 60 --cycles 3
~~~

Omit `--cycles` for continuous foreground monitoring. Stop with Ctrl+C. Each new sample starts after the preceding sample completes and the interval elapses. Exit codes 0, 1 and 2 mean pass, review and error. A multi-cycle run returns the highest severity observed. With `--json`, each line includes the current status and history. Check one writer at a time per scope. Between-sample changes may escape detection.

## Prepare a project plan

Write UTF-8 CSV files with matching unique, nonempty IDs in the same order. Select canonical unsigned decimal integers in [0, 4294967295]. Spelling matters. Fractions and approximate values require an appropriate numerical checker first. For this example use left values 0, 2, 3 and right values 0, 3, 1 with identical IDs. Replace the digest placeholders with lowercase SHA-256 of the raw files. Check expectations independently before recording them.

~~~json
{
  "schema": 1, "rows": 3,
  "left": {"file":"checks/candidate.csv","sha256":"LEFT_HASH","key":"id"},
  "right": {"file":"checks/reference.csv","sha256":"RIGHT_HASH","key":"id"},
  "checks": [
    {"left":"x","right":"y","expected":{"count":2,"first":2,"maximum":2,"absolute":3,"signed":-1}}
  ]
}
~~~

Each difference is right minus left. The first discrepancy is one-based or null when all agree. A pass means the **expected** discrepancy profile was reproduced. The files can still disagree. Up to 100,000 rows, 16 checks, 200,000 pairs total, 16 MiB per CSV. `--pins checks/sources.json` also checks a JSON object with a sources array of file and sha256 records, up to 512 files, 16 MiB each and 128 MiB total per sample. Use relative paths with forward slashes. Large runs should use a slower interval.

## Optional device check

Supply both `--gpu-file PATH` and `--gpu-sha256 HEX` for a trusted, reviewed local Python adapter. The file runs as code with user privileges in a fresh interpreter with NumPy available. The digest identifies the reviewed file. It provides no isolation or assurance about its dependencies. The adapter exposes `Plugin()` with api `q32-pairs/v1`, device, calculate(contiguous_uint32_pairs) and close(). Each call returns the five integer metrics. A known control tests both directions and a sum above 32 bits. Each device result must match the CPU. Missing engines, timeouts, mismatches or changed adapter bytes raise a problem. The device identity is reported by the adapter. The monitor does not independently attest hardware execution or measure speedup.

## History and boundaries

The report lives at `.myco-hub/monitor-<scope>/latest.json` inside the selected project. Scope includes the plan path, optional source list path and CPU or device mode. Preserve this ignored directory locally. The report keeps up to 64 state changes, last failure and cumulative recovery count. Once the first pass establishes a baseline, edits to its plan or source list stay flagged. Use a new plan filename for a reviewed revision. Restoring the approved bytes can recover a prior failure. A broken history requires review. This local record is mutable, with no tamper-proofing.

The monitor checks saved files. It does not regenerate the application, infer dependencies, observe all registers or prove a formula. Run the producer and independent reference again after material changes. See [the mathematics and verification workflow](../project-support/MATHS-CHECKS-AND-RECOVERY.md) and [prompt for a new project](../project-support/MATHS-VERIFICATION-PROMPT.md).
