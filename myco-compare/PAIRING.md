# Check that each output belongs to its input

Use **myco-pairing** to compare two project-owned arrays of records by stable input ID. It ignores row order and checks the full output tuple as well as each output column. If row order matters, include the original position as an additional output field.

## Example

Suppose an independent reference assigns a temperature to each sensor. A pipeline accidentally exchanges two readings. The histogram and the average still agree. These two arrays go in separate files inside the project.

~~~json
[{"sensor":"east","temp":"18.50"},{"sensor":"west","temp":"21.00"}]
~~~

~~~json
[{"sensor":"west","temp":"18.50"},{"sensor":"east","temp":"21.00"}]
~~~

Save a plan in .myco-records/evidence-pairing.json. Replace the two example digests with the lowercase SHA-256 of the corresponding file bytes. For example, use the PowerShell expression (Get-FileHash -Algorithm SHA256 -LiteralPath reference.json).Hash.ToLowerInvariant().

~~~json
{
  "schema":1, "count":2, "keys":["sensor"], "outputs":["temp"],
  "left":{"file":"reference.json","sha256":"<reference digest>"},
  "right":{"file":"observed.json","sha256":"<observed digest>"}
}
~~~

~~~powershell
myco-pairing PROJECT
myco-pairing PROJECT --json
~~~

The example returns reassigned, with two changed assignments and equal joint frequencies. The first command prints a compact summary. The JSON form includes full input pins, runtime and implementation identities, the first changed reference row and counts per field. Myco Diagnostics can read the private report at .myco-hub/evidence-pairing/latest.json. Each evaluated run also has a separate receipt there. Check the command exit code and timestamp, as a malformed plan can prevent a fresh report.

## How to read a result

| Verdict | Meaning |
|---|---|
| match | Both complete ID sets agree and every declared output matches by ID. |
| reassigned | Complete IDs and the same multiset of output tuples, with one or more tuples assigned to different IDs. |
| recombined | Each column has the same frequencies, but the output tuples have changed. |
| changed | At least one column has different frequencies. |
| incomplete | The observed identities or either size differ from the plan or reference. Interpret changed counts only for shared IDs. |

Exit codes are 0 for match, 1 for review and 2 for invalid input or execution errors. Deficit and surplus count missing and excess occurrences, including duplicates. Distinct counts alone cannot establish equality. A first changed row is one-based in the reference. A missing ID does not count as a changed pairing.

Use 1–8 key fields and 1–16 output fields, all distinct. Declare every field. Supply 1–50,000 expected rows and an optional inputs array of up to 48 additional file pins. The [shared dataset reader](records.mjs) rejects duplicate IDs, duplicate JSON keys, unsafe numeric literals and undeclared fields. Use canonical safe integer literals or nonblank strings for keys. Supply decimal measurements as strings when the exact representation matters. JSON scalar types and array order are significant. Object property order is immaterial. The file reader limits each source to 32 MiB and the lossless decoder limits structure depth and node count.

The comparison is exact and unweighted. For repeated inputs include a trial, frame or replicate ID. The tool cannot reconstruct missing input labels, validate a self-generated reference or detect an error shared by both sources. Preserve an independent reference and pin the producer separately when possible.

Run **npm run test:pairing** in the Myco checkout for the [controls](../myco-lab/pairing.test.mjs). The library entry point is myco/pairing and exports pairing(plan, read), where read returns a Buffer for a project-relative path.
