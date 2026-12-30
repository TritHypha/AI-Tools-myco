# Claim coverage

Use a claim evidence record in `.myco-records/project.json` when a count or rate depends on how much of a population was observed, independently labelled and decided. The local Insights view is **Diagnostics → Experiments → Claim coverage**. Hub `show`, `pin` and source identity also work with this record.

~~~json
{
  "id": "holdout-result",
  "tool": "evidence",
  "claim": true,
  "title": "Holdout result",
  "unit": "example",
  "source": {"file": "results/observations.json", "sha256": "<lowercase sha256>"},
  "reference": {"file": "results/holdout-labels.json", "sha256": "<lowercase sha256>"},
  "plan": [{"case": "holdout", "total": 10}],
  "observations": [
    {"case": "holdout", "observed": 9, "labelled": 7, "decided": 5, "correct": 4}
  ],
  "checks": {"independent-reference": true}
}
~~~

Declare the planned cases and totals independently of their surviving observations. Counts are nonnegative safe integers and must nest from planned to correct. Give each case an observation row, with zero counts when no data was collected. Missing or unexpected cases mark the claim incomplete. A source file is required, and a separate reference pin is required whenever the counts include labels. A failed control, absent labels, abstention or stale sources withhold accuracy. Missing files or invalid fields surface as record errors.

The example reports observation coverage 9/10, label coverage 7/9, decision coverage 5/7 and accuracy among decided examples 4/5. These rates describe the supplied counts and expected scope. The adapter owns the measurement, sample independence and provenance. File pins detect changed bytes and cannot establish the truth of labels.

## Controls and replay

Use Mutation on a measured claim. Replacing `observations` with a list that omits a planned case must produce `incomplete`. Replacing a source digest must produce `stale`. Set a control false to expect `control failed`. A malformed record is an evaluator error and cannot count as a killed control.

For Replay of a before and after pair, use the `evidence` evaluator and keep `claim: true`, `source`, `reference`, `unit` and `plan` pinned in shared controls. Put observations and check values in the two fixture files and pin both fixture digests. Replay expects the earlier result to have the named failure and the later result to be measured.

## Sharing source references

A context record can declare optional `publicSources` entries of the form `{"kind":"paper","url":"https://example.com/paper"}`. Supported kinds are `paper`, `documentation`, `repository` and `dataset`. The public summary includes only these explicit fields plus its existing tool states and aggregate counts. It excludes internal record names, titles, objectives, notes, benchmark values and file paths. Public entries accept HTTPS URLs without credentials, query or fragment. The caller must confirm that each selected link is safe to disclose. The tool previews and exports locally.
