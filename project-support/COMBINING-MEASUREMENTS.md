# When two measurements settle different questions

Use this check when two observations look interchangeable, a change in calibration can imitate a change in the model, or a viewer shows one result after filtering several alternatives. See [T09–T16 and T24–T27](MASTER-TEST-LIST.md) and [Check the last candidate](CHECK-THE-LAST-CANDIDATE.md).

## Start with a small example

An item can be in one of four locations. A scanner reads the aisle. A second channel reads the shelf. Before testing a larger project, try this case with the item in N1.

| Available evidence | Locations still possible | What becomes known |
|---|---|---|
| Neither | N1, N2, S1, S2 | Nothing about the location |
| North aisle | N1, N2 | Aisle |
| Shelf 1 | N1, S1 | Shelf |
| Both readings | N1 | Aisle and shelf |
| North aisle and an incorrect report of shelf 2 | N2 | A confident error |

Each individual reading leaves two candidates. Using the count as the only check would miss a stale screen after switching channels. Show both IDs and the count. Switch back, change the item, then resize. A copy of the aisle field cannot supply independent shelf information. A real second sensor can still share a clock or calibration.

Run this example in Node from the Myco root with module input. The six comparisons concern pairs of locations. The table above concerns one specific observed item.

~~~js
import assert from 'node:assert/strict'
import {compareObservations} from './myco-identifiability/observations.mjs'
const hypotheses = ['N1','N2','S1','S2'].map(id => ({
  id, values:[id[0] === 'N' ? '0' : '1', id[1]]
}))
const check = rows => compareObservations({
  id:'store',mode:'observations',channels:['aisle','shelf'],hypotheses:rows
})
const result = check(hypotheses)
assert.equal(result.compared,6)
assert.equal(result.separated,6)
assert.equal(result.minimumForSeparable.size,2)
const copy = hypotheses.map(h => ({...h,values:[h.values[0],h.values[0]]}))
assert.equal(check(copy).unresolved,2)
~~~

## Transfer the check to real observations

1. Freeze the candidate list, allowed errors and planned cases. Save the physical or logical quantities observed and list what the reviewer receives as given. Run the inverse without the answer key. Separate follow-up ideas after scoring.
2. Keep the full candidate set. Check a concrete witness for each surviving label. A parameter interval with uncertain endpoints may justify keeping a possibility open while you check it. Distinguish that from a verified fit. One discrete label can still permit many real parameter values.
3. Run the baseline, each extra reading alone, then both on the **same IDs**. Preserve the set resolved by either alone. Report cases resolved only by the combination, cases lost in combination and the remainder. Define success as a correct unique answer when truth is available. Track wrong unique answers separately.
4. If two readings constrain a shared setting, intersect their allowed settings for each candidate. Intersecting just the candidate names may retain an impossible answer. Compare with the deliberately weaker rule that gives each reading a new setting. Widen the allowed calibration as a control. Report conclusions that depend on its edge.
5. Compare measurement types in common units using the actual response law. Near a turn or a flat response, dividing by the slope can be unreliable. Split the possible input range into monotone pieces and invert each piece. Keep all branches. A magnitude reading can narrow the clock range without revealing direction.
6. Test two different noise questions. How much error must we allow for a second explanation to fit **this record**? Could **some other record** fit both? For ideal readings 6 and 9, a saved 6 needs an allowance of 3 to admit 9. A possible shared reading of 7.5 needs only 1.5 on each side. This simple example assumes absolute error, identical units and independent inclusive bounds.
7. Check the visible result against the raw bounds. Predict the screen pixel location before using the drawing code. Change only the marker position, then only its label. Retain an example below screen resolution. Show narrow ranges numerically even when a bar appears as a dot.

## Let a reader start on any page

Give the model name, measured variables, units and one limit of interpretation at the point of use. A colour or a shape can help someone find a curve after the technical name is visible. The same colour may mean a different quantity elsewhere. Say which quantity the plot emphasises here.

- Read the plotted expression. If a vertical value has the form y = (v + ax)/b, its inverse is v = by − ax. Check a case with v = 0 and x nonzero. A label that suggests simple rescaling may give a wrong reconstruction even when every pixel is in place.
- Name the independent variable of a derivative. A change per degree or per sample need not describe motion in time. Name the distribution behind a mean, spread or confidence band.
- Open a deep link in an empty tab. Change to a different model, open the separate view, go back and reload. Check the plot, explanation, units and accessible name together. Distinguish a live reading view from a frozen historical file. Archive the old bytes when maintaining a source digest.
- Test the first animation frame with a timestamp just before the requested start, exactly at the start and after it. Also test resume from a nonzero frame and the upper endpoint. Keep the physics clock separate from browser playback.

## Test the checker as well

- Compare the same quantity at equivalent states. For a moving system, potential energy can increase while total energy falls. A release and a turn may both have zero speed. An arbitrary integration step generally does not. Check the velocity condition and the full energy at both endpoints.
- Try a false label, an outlier, an omitted case and a perturbation that stays inside the stated error budget. Record rejected, unresolved and wrong unique results separately. A plausible reading with an incorrect label may survive every numerical tolerance.
- Group receipts by shared data and code. Independent channels in a simulated experiment can share a generator. A second implementation with a common arithmetic library is a useful cross-check with a shared dependency.

[Myco Identifiability](../myco-identifiability/README.md) compares finite readings. [Myco Patterns](../myco-compare/PATTERNS.md) compares case memberships. [Stage mutations](../myco-mutation/STAGES.md) expose compensating errors. [Capture](../myco-visual-verify/CAPTURE.md) records selected fields. Keep calibration inversion, raw observations, sensor assumptions, screenshots and witness checks in the project.
