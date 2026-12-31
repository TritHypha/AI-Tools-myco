# Research source tracker

Use `myco-research-source-tracker PROJECT [--plan plan.json] [--json]`. The default plan is `.myco-records/research-sources.json`. A project can also keep its plan alongside a versioned research note. Each record describes one approved local snapshot, a unique literal and the findings that depend on it.

~~~json
{"schema":1,"sources":[{"id":"experiment","file":"data/measurements.csv","sha256":"replace-with-approved-digest","anchor":"unique row identifier","claims":["peak-location","calibration"]}]}
~~~

Use a lowercase SHA-256 digest. The tracker uses Myco Evidence and reads regular project files up to 32 MiB. No remote fetch, copying or automatic approval. Missing or unreadable sources, changed digests, missing anchors and ambiguous matches lead to review. The full report includes the line and byte location when available. Exit 0 indicates all references located, 1 indicates review and 2 indicates an invalid plan or command failure. Keep the approval process separate from routine cache refreshes. One matching source line cannot certify the interpretation.
