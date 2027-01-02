# When only one explanation survives

[Equal footing](EQUAL-FOOTING.md) · [Residuals and timing](INTERVAL-RESIDUAL-CHECKS.md) · [Compare case identities](NUMERICAL-PATTERNS.md#test-what-an-equal-total-represents)

A quick test can leave one label even when every candidate is wrong. This happens when the true case lies outside the allowed fault model, or when different observations can each be fitted using different values of a parameter that must stay fixed. Check the last survivor against the full requirements.

## Try a small example

A device has a fixed calibration value `x` between 0 and 1. A label specifies how to interpret two readings. Suppose a direction measurement has already eliminated every label except A.

| Label | First reading allows | Second reading allows | One value works for both |
|---|---|---|---|
| A | [0, ¼] | [¾, 1] | None |
| B, a boundary control | [0, ½] | [½, 1] | ½ |

Each reading for A fits somewhere inside [0, 1]. The larger lower endpoint is ¾ and the smaller upper endpoint is ¼. Their order rules out A. Report **no compatible label under these assumptions**. B illustrates why a strict comparison would reject a valid boundary case. Do not restore B if the direction measurement ruled it out.

For a quick exact check, measure in quarters and run this in Node.js.

~~~js
const shared = ranges =>
  Math.max(...ranges.map(r => r[0])) <= Math.min(...ranges.map(r => r[1]))
if (shared([[0, 1], [3, 4]]) || !shared([[0, 2], [2, 4]]))
  throw Error('Shared calibration check failed')
~~~

For multiple parameters or nonlinear equations, a box that survives interval tests can still contain no solution. Divide the box and recheck **all observations against the same child**. Give a failing observation for each discarded child. If no child survives and the tests enclose every permitted value, that rules out the parent. To establish existence, give a witness or a suitable existence argument. A unique label can still leave several possible parameter values.

## Check a decision before accepting it

1. Keep the original observations, allowed fault combinations and measurement accuracy fixed. Add a test just outside the allowed fault count. Record which observations multiple reports share.
2. Run the shortcut and the full check on exactly the same cases. Keep rejection, several possible labels, one correct label and one wrong label separate. Record independently whether any surviving parameter region covers the known reference. In real data without ground truth, mark correctness unknown.
3. Save a key for each observation and intervention. Record each stage's actual label set. Reorder the search, remove one valid candidate, duplicate a report and swap two outcomes that preserve the totals. Only the reorder should preserve the full result.
4. Use [the conditions checker](check-equal-footing.mjs) for the common comparison settings. Where installed, `myco-evidence . patterns` compares Boolean flags on paired snapshots. Otherwise join both sets by case ID and list entries and exits. Keep exact label and parameter comparisons in the project. A changed measurement channel needs its own comparison.
5. If an extra reading selects a side of a turning point, specify its time reference. A direction reading relative to a physical turn can disagree with a clock sign relative to a shifted origin. Test both signs and an uncertain reading around zero.

## When the graph suggests the opposite

Keep the original state, computed quantity, printed label and value reconstructed from plotted coordinates separate. A horizontal label can hide a small decline. Recomputing the quantity from rounded coordinates can even indicate an increase.

For a state with position `x`, speed `v` and energy `v²/2 + V(x)`, let the coordinate errors be at most `dx` and `dv`. If the absolute slope of `V` is at most `M` throughout the position interval, the energy error at one endpoint is at most `|v| dv + dv²/2 + M dx`. Add the two endpoint bounds before judging a change. Include other numerical or measurement errors separately. If the resulting interval includes zero, the plot alone cannot settle the direction.

Repeat with the same stored states on wide and narrow layouts. Preserve the segment IDs where the sign changes. Check the drawn segment between endpoints separately if the claim concerns the entire path. A straight line in the display can leave the true trajectory.
