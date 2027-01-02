# Compare files and measurements

[Check output pairings](PAIRING.md) when a correct histogram could hide assignments to the wrong inputs.

Use this module to answer a specific comparison question without sending a whole source file to a reviewer. Existing Hub records with `left` and `right` still compare byte hashes and sets of trimmed nonempty UTF-8 lines. Order and multiplicity affect the hashes only.

## Compare a table

Keep source files in the project. Start with a JSON file such as `counts.json`.

~~~json
{"items":[{"id":"north","old":"14.5","new":"13.3","ok":true},{"id":"south","old":"10","new":"11.5","ok":true}]}
~~~

Obtain the digest of the exact saved file with `(Get-FileHash -Algorithm SHA256 -LiteralPath counts.json).Hash.ToLowerInvariant()`. Add this record to the `records` array in the project's `.myco-records/project.json` with that digest. Set expected IDs from your plan before comparing results.

~~~json
{
  "id":"output","title":"Accepted quantities by site","tool":"compare",
  "table":{
    "file":"counts.json","sha256":"REPLACE_WITH_LOWERCASE_SHA256",
    "rows":"items","key":"id","value":"new","unit":"kg",
    "direction":"higher","baselineColumn":"old","additive":true,
    "expectedIds":["north","south"],"require":{"ok":true}
  }
}
~~~

Run these commands from the combined checkout. Replace PROJECT with the chosen project directory. No server is needed.

~~~powershell
node myco-compare/table.mjs PROJECT output
node myco-compare/table.mjs PROJECT output --row north
node myco-compare/table.mjs PROJECT output --full
node myco-compare/table.mjs PROJECT output --html | Set-Content -Encoding utf8 report.html
node myco-hub/cli.mjs show PROJECT output
~~~

The CLI is also available as `myco-table` when linked. JavaScript callers can import `compareTable(spec,read)` from `myco/compare` and reuse a project-scoped reader. [Myco Math](../myco-math/README.md) checks individual arithmetic steps against expected values.

### Measure the text sent for review

With [the optional Myco Math tokenizer](../myco-math/README.md#optional-engines) configured, run `node myco-compare/table.mjs PROJECT output --tokens`. This counts the pinned source JSON with outside whitespace removed and the default summary using `o200k_base`. String escapes and decimal spellings are preserved. Counts exclude prompts, tool wrappers and replies. A negative saving means the summary is larger. The Python helper receives the text locally through standard input and requires the vocabulary to be installed beforehand. The other commands work with Node alone.

## Interpret the result

- Use `baselineColumn` for paired data. Set `additive` only for disjoint quantities in the same unit whose sum makes sense. The example totals are 24.5 kg before and 24.8 kg after. Ratios use the two totals.
- For alternatives against one control, replace `baselineColumn` and `additive` with `"baselineId":"north"`. This compares each alternative against the control's `value` field. Include the control in `expectedIds`. Alternative values cannot be totalled.
- Use `lower` or `higher` to select the preferred direction. Change always means value minus baseline. Best and worst use the signed change in the preferred direction. Ties keep the first row. Ratio means value divided by baseline and is null for a zero baseline. Indices start at zero.
- Omit `rows` for a root array. Use unique nonempty string IDs and direct field names. Optional `require` matches literal booleans and strings in every row. Plain decimal strings and numeric literals up to 100 characters are compared with exact integers. Avoid exponent notation and quote decimals if another application might round them before saving.
- Inputs are limited to 50,000 rows and the Hub file limit of 32 MiB. A changed digest returns `stale`. Missing or unexpected IDs and failed checks return `incomplete`. Both withhold results and exit 2. Invalid settings, duplicate IDs and malformed inputs exit 1. Review the source before updating a digest. A digest alone cannot establish origin, correct units or fair experimental design.
- Summaries omit other source columns. Inspect a row or use `--full` for the calculation trail. An HTML report is a local snapshot and may contain private IDs. Check the command status before replacing a previous report.
