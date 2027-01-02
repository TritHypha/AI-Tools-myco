# Observation maps and changes over time

Both commands work offline with named, finite alternatives. Use the map to count how often one or two measurements resolve an ambiguity. Use drift to check which alternatives gained or lost uniqueness. Equal totals can hide completely different memberships.

## Input

Link this standalone package from the shared checkout with your project's offline installer, or use the scripts directly. In the selected project create `.myco-records/observations.json`. The file below describes three possible starts, an always-visible reading and two optional measurements.

~~~json
{
  "schema": 1,
  "series": [
    {"id":"early","cohort":"test","channels":["direction","colour"],"rows":[
      {"id":"A","base":"0","values":["+","red"]},
      {"id":"B","base":"0","values":["-","red"]},
      {"id":"C","base":"1","values":["-","blue"]}
    ]},
    {"id":"late","cohort":"test","channels":["direction","colour"],"rows":[
      {"id":"C","base":"1","values":["-","blue"]},
      {"id":"A","base":"0","values":["+","red"]},
      {"id":"B","base":"1","values":["-","red"]}
    ]}
  ]
}
~~~

Use unique snapshot IDs. A cohort is a sequence of snapshots of the same labelled alternatives. Array order sets time order within each cohort. Use one nonempty string per observation in the order of the named channels. Base can be a stable encoding of an entire vector. Canonicalize units, precision, missing values and formatting before calling these tools. The commands compare literal strings. For example, `1` and `1.0` are distinct labels. Input must be valid UTF-8 JSON with unique field names. Do not supply secrets. Reports include identifiers.

## Commands

From this directory run the following commands with a local project path.

~~~powershell
node map.mjs D:\example
node drift.mjs D:\example
node --test index.test.mjs
~~~

The installed names are `myco-observation-map` and `myco-observation-drift`. Optional `--input work/rows.json` chooses another project-relative file. Add `--json` for full output. Each successful run saves the input digest and results in the project's `.myco-hub/observations/map.json` or `drift.json`. On failure an older report may remain. Check exit status and input digest. The package has no dependencies and does not modify the source data.

- Map groups complete rows by the base reading, then by base plus each single channel and each unordered pair. It records unique alternatives, distinct reports, largest class, a tied pair when present and a digest of the sorted class memberships. The digest ignores renaming the observed values if the induced partition stays the same. The example has one unique alternative at both times without optional channels.
- Drift uses the base column only. Include any required measurements in the base first. It compares each consecutive pair of snapshots within a cohort by row ID. Missing or repeated identities fail the comparison. Gained and lost refer to unique alternatives. Split counts pairs that used to agree and now differ. Merged counts the reverse. In the example A gains uniqueness and C loses it. The A/B tie splits and B/C merge.
- This measures distinguishability on the supplied rows. It cannot certify that the true case is present or that a sensor is reliable. Pair maps grow quadratically in channel count. Use small named channel sets. Use the [measurement planner](../myco-identifiability/MEASUREMENT-PLAN.md) for explicit uncertainty and shared-fault assumptions.
