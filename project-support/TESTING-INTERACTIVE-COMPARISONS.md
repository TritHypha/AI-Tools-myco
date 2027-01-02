# Testing interactive comparisons

[Project support](README.md) · [Equal-footing verification](EQUAL-FOOTING.md) · [Check the last candidate](CHECK-THE-LAST-CANDIDATE.md)

## A short route through the list for interactive comparisons

Start by pinning the input, the independent expectation, the environment and the expected failure. The T numbers refer to the [master test list](MASTER-TEST-LIST.md). Select the extra checks below according to the claim. Keep one failing example for each layer the decision needs.

| What could give false confidence? | First extra checks | Smallest useful challenge |
|---|---|---|
| Every environment reports the same total | T06, T09, T24 | Omit one planned case everywhere. Then substitute a duplicate in just one environment. Compare exact case keys and report both differences. |
| Two different candidates agree at all sampled endpoints | T10, T13, T19 | Compute their difference. Test an interior extremum or another point that separates them. Inspect any input for which the difference vanishes identically. |
| The label and graph agree on the original example | T14, T25 | Displace only the mark. Predict the signed displacement at two scales and check the label survives. Record when the displacement is too small to distinguish. |
| Several views appear to confirm the calculation | T02, T04, T26 | Trace each output to its producer. Replays from one producer extend environment coverage. Derive a separate reference for the mathematical claim. |

## Choose cases that can expose the error

**Test the observation before trusting a pass.** Suppose one implementation reports `s` and another reports `s²` for a normalized input between zero and one. Both give the same answers at both ends. Their signed difference is `s(1 − s) = 1/4 − (s − 1/2)²`. At the midpoint they differ by a quarter of a unit. Use that case to challenge the checker and an endpoint as a control where agreement is expected.

For a linear vertical axis of height `H` CSS pixels and data range `R`, a change `Δy` moves the mark by `−H Δy / R` on a downward screen axis. At height 200 and range 1, the two midpoint readings are 50 pixels apart. At range 100, the same difference occupies half a pixel. With a one-pixel tolerance the second measurement is unresolved. For curved axes apply the actual mapping to both values. Keep the numeric verdict even when the drawing cannot decide.

1. **Freeze the planned keys.** Combine a stable case ID, the environment and any transition or repetition. Compare multiplicities against this plan before grouping. If order matters, check it separately. Remove the same case from every environment to test whether the plan is independent. A join of the observed rows alone will miss that omission.
2. **Measure three different things.** Check the input and selected identity, the reported value, and the painted mark. Switching between two items with identical values should change the selected identity. Check the return trip after a resize and a mode change. Read an accessible name or pressed state separately from the visible label.
3. **Keep the drawing fault isolated.** In a disposable copy, change one drawing expression without changing the label. Compare signed offsets against the expected location at a sensitive input and at one below resolution. Record axis bounds, viewport, actual backing dimensions, CSS dimensions, scale and browser version. A canvas buffer observation leaves clipping and overlays in the final page untested.
4. **Check the source of agreement.** Two displays of the same calculation can agree on a wrong answer. Trace the declared sources of both observations back to their original inputs. Shared inputs, copied logic and other undeclared dependencies still require review. For a sequence, report which candidates differ at the current step and which have ever been distinguished. A later agreement does not erase a prior counterexample.
5. **Verify the tool with a real input.** The same command names and package version can expose different options. Run a small plan through the installed copy, including an attribute read or other required feature. Pin every loaded dependency, including stylesheets in older directories. If the capture rejects an undeclared file, inspect the dependency and retain the initial diagnostic before adding it to the plan.

Keep a local receipt with the planned keys, raw observations, independent formula, test settings, first disagreement, unresolved cases and altered controls. Share the method and synthetic example. Keep project paths, data and private receipts local.

## When the pixel check itself fails

* A thin line painted over a grid can contain no pixels of its exact source colour. Inspect a small strip across the expected location. If the series has a unique channel contrast, use that contrast and opacity to estimate its centre. Verify that other marks cannot enter the mask. Reject an empty or ambiguous mask. Try a deliberate shift larger than the tolerance.
* Reversing two inputs can preserve a calculated value exactly while antialiasing changes a few edge pixels. Check the exact invariant first. Compare the position within the declared pixel tolerance separately. Preserve both observations if they conflict.
* Determine whether the chart uses an absolute quantity and the text reports a ratio. Convert each from the same reference using its own denominator. Label rounded ticks and give the selected value at useful precision. When a nonzero gap is too small to resolve, explain that alongside the chart and offer an exact-zero control.

## Try the coverage check on a small fixture

Plan three items A, B and C on a wide and a narrow screen. Give A and B the same value. Select A, B and then A again in a separate interaction test. The label can stay constant throughout. The selected ID and the accessible state must change and return together.

The following Python example checks the six planned observations. Removing C on both screens leaves the two screens in perfect agreement. Replacing B with a second A also preserves the number of rows. Both changes should fail.

~~~python
from collections import Counter
from itertools import product

plan = list(product(("wide", "narrow"), ("A", "B", "C")))

def gaps(rows):
    expected, observed = Counter(plan), Counter(rows)
    return sorted((expected - observed).elements()), sorted((observed - expected).elements())

assert gaps(plan) == ([], [])
assert gaps([row for row in plan if row[1] != "C"]) == (
    [("narrow", "C"), ("wide", "C")], [])
swapped = plan.copy()
swapped[1] = swapped[0]
assert gaps(swapped) == ([("wide", "B")], [("wide", "A")])
assert gaps(plan[::-1]) == ([], [])
~~~

The final line checks order-independent coverage. For an interaction sequence, add a step number to the planned key and compare the observed order before sorting. Keep intended repetitions distinct from accidental duplicates.
