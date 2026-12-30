# Comparing totals and components

The optional componentChecks and componentValues maps let one numerics record test a reported total and separate readings. Both maps must have identical, nonempty key sets. Each tolerance is absolute and inclusive. Supply plain decimal strings.

~~~json
{"tool":"numerics","id":"invoice","title":"Invoice reconciliation",
 "actual":"12","expected":"12","tolerance":"0",
 "componentChecks":{"units":{"expected":"3","tolerance":"0"},"rate":{"expected":"4","tolerance":"0.01"}},
 "componentValues":{"units":"3","rate":"4"}}
~~~

A mutation trial can replace componentValues with {"units":"6","rate":"2"} and expect "component mismatch". The total remains within tolerance. When the total also fails, "outside tolerance" takes priority. Inspect components for all differences. The checker compares supplied readings independently. It never infers a formula or verifies the supplied total from the parts. Keep the expected fields in a trusted reference.

Omitting both maps keeps the scalar response unchanged. Restart long-running Hub processes to load new code. Existing numerics evidence identities can become stale because the evaluator changed. Review before accepting new results.
