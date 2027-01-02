# Reader briefs, geometry and mutation coverage

These commands read only the selected project. Use Node 20 or later. Each accepts PROJECT and an optional --plan path relative to that project. By default the file is .myco-records/NAME.json where NAME is review-brief, visual-geometry or mutation-coverage. No command in the input is executed.

## Start with a reader copy

Run `myco-review-brief PROJECT` for Markdown. Only the title, instructions, question IDs and questions appear. The reviewer copy adds the answer and optional assumptions, control, evidence and runner with `--answers`. Inspect reader fields for clues before sharing. Keep the original plan private. This is field selection, so it cannot conceal answers already present in a question.

```json
{"schema":1,"kind":"brief","title":"Reading a gauge","instructions":"Record your first explanation.","cases":[
  {"id":"dial","question":"What does the pointer show?","answer":"Half a turn","assumptions":"One revolution per unit","control":"Flip the scale","evidence":"Photo","runner":"Human review"}
]}
```

## Compare drawn coordinates

Run `myco-visual-geometry PROJECT --json`. Store expectations independently of the drawing. All contexts must cover all cases. Use separate plans for different expected positions or convert to a common coordinate system first.

```json
{"schema":1,"kind":"geometry","inputs":["gauge.js"],"capture":"work/observed.json","contexts":[{"id":"mobile","dpr":2}],"cases":[
  {"id":"dial","group":"scale","unit":"svg","expected":[20,30],"tolerance":0.005,"resolution":0.5}
]}
```

The capture uses the exact SHA-256 of the saved plan and of each input file. Hash the original bytes when collecting observations. Store the capture separately so it cannot change the hash of the plan.

```json
{"schema":1,"planSha256":"replace with plan digest","inputs":{"gauge.js":"replace with input digest"},"rows":[
  {"context":"mobile","id":"dial","unit":"svg","dpr":2,"observed":[20,30]}
]}
```

Allowed units are svg, css-px and device-px. Supply a positive device pixel ratio. Distances, tolerances and resolution use the selected unit. A Euclidean distance within tolerance matches. A larger difference below resolution is unresolved. The rest are displaced. Set resolution to zero to inspect exact vector coordinates. The tool checks the supplied observations. It does not drive a browser or certify the recording process.

## Compare expected and observed rejections

Run `myco-mutation-coverage PROJECT --json` with the same envelope and kind `mutations`. Contexts need only an id. Replace the cases and rows with entries like these.

```json
{"cases":[{"id":"flip","group":"sign","checks":[{"test":"number","reason":null},{"test":"line","reason":"wrong-sign"}]}],
 "rows":[{"context":"mobile","id":"flip","checks":[{"test":"number","ran":true,"reason":null},{"test":"line","ran":true,"reason":"wrong-sign"}]}]}
```

A null reason means acceptance when the check ran. A reason is a stable lowercase ID for a rejection. Declare acceptance for an equivalent change. Include a present but unexecuted check with ran false and a null reason. The result preserves missing, skipped, escaped, unexpected and wrong-reason cases. A case matches only if every planned check matches. An expected acceptance by a weak check describes the planned behaviour. It gives no credit for catching the fault.

Both checks return 0 for agreement, 1 for review, 2 for malformed or stale evidence. Their compact output lists up to five witnesses. JSON includes all results, hashes, group totals and affected IDs. The capture digest identifies the supplied file. It cannot authenticate the observer. Use trusted JSON with unique field names. IDs start with a lowercase letter and use lowercase letters, digits, hyphens or underscores.

Run `npm run test:review-tools` from the package root. Library users can import `review` from `myco/review-tools`.
