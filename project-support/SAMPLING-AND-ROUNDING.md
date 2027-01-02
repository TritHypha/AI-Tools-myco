# When sampling and rounding hide a difference

[Master test list](MASTER-TEST-LIST.md) · [Interactive comparisons](TESTING-INTERACTIVE-COMPARISONS.md) · [Equal footing](EQUAL-FOOTING.md) · [Ordered observations](../myco-identifiability/README.md)

An interactive review exposed two different failure modes. Resizing a page could leave the selected item outside the visible region even when both fresh layouts passed. A small difference could disappear through rounding and also fall outside a sampling schedule. These controls apply to ordered measurements, process logs, comparison tables and plots.

## Test the two changes together (T09, T12, T17, T18)

Decide which event you want to see. For a pair of exact values at step t, a visible difference requires both inclusion in the sample and unequal outputs under the chosen rounding rule. Track **skipped**, **sampled and equal**, and **sampled and different** separately. If a reading is uncertain, keep its range and record an unresolved verdict where necessary.

Try this synthetic example. Both readings start at zero at step 0. Use decimal rounding to nearest with ties up on these nonnegative values.

| Step | First | Second | Reason for including the case |
|---|---:|---:|---|
| 0 | 0 | 0 | Agreement control |
| 1 | 0.121 | 0.124 | An odd step and a difference hidden at two places |
| 2 | 0.121 | 0.124 | An even step with the same difference |
| 3 | 0.121 | 0.131 | An odd step visible at two places |
| 4 | 0.121 | 0.131 | A difference visible at baseline |

| Settings | Visible step IDs | Newly visible relative to baseline |
|---|---|---|
| Even, two places | 4 | None |
| Every step, two places | 3, 4 | 3 |
| Even, three places | 2, 4 | 2 |
| Every step, three places | 1, 2, 3, 4 | 1, 2, 3 |

Among the three exact differences missed at baseline, the union of individual changes recovers two. The joint change recovers all three. Step 1 needs both changes. Report losses too. Increasing decimal places can even merge readings near a coarser boundary. For example, 0.1249 and 0.1251 round to different hundredths and the same thousandth.

Keep the original number for every conversion. With the same rule, 0.1249 rounds directly to 0.12. Formatting to three places first produces 0.125 and a subsequent rounding to 0.13. Challenge the display with both paths and an exact tie. Round each operand separately if the claim compares displayed readings. Rounding a difference answers a different question.

For Myco Identifiability use separate observation records for the schedules and representations, with `orderedChannels` enabled. Give channels the original step IDs, in time order. A separation gained after skipped samples is first observed at that reading. Its onset can be earlier. Retain the full expected schedule separately so a missing case in every run cannot silently disappear.

## Test the transition as well as the destination (T04, T05, T24–T27)

1. Select a late item at a wide viewport. Without reloading, narrow the **same page**, then widen it again. Test the reverse direction. Compare with fresh page loads. Repeat after a settings change and keyboard navigation.
2. Check the selected ID, value, accessible selection and each row's highlight. Compare the selected button's bounds with the visible portion of its scrolling container, excluding any sticky headers. Check page overflow separately. A correctly selected offscreen item can pass a DOM-only check.
3. Move one highlight to its neighbour while preserving the total count. The check should identify the specific row. Then shift a disposable drawing without changing the text. Require the chart check to fail independently. Redraw from the original state and verify recovery.
4. Report canvas bitmap pixels separately from CSS pixels and physical display pixels. Record the axis range, measured location, tolerance, viewport, zoom and device pixel ratio. For a bitmap stretched to fit a CSS content box, a horizontal offset scales by content width divided by bitmap width. A screenshot or a canvas readback covers different stages of the display pipeline.
5. Reload a saved link and use Back after changing the settings. Confirm the actual selected case, sample offset, precision, cursor and explanation. Preserve a skipped selection as an inspection only if that is the stated behaviour.

Keep the expected result, mutation, first failing check and recovery evidence with the project. A browser pass leaves human comprehension and assistive technology testing open unless someone performed those checks.
