# Check whether two changes interact

Use this check when a benchmark win disappears on another layout or configuration. Choose two binary factors before measuring. Run every combination for the **same inputs and executable layout**. Alternate execution order, keep slow calls and measure an independent copy of the reference. Use a separate record for each clock, run and workload family. Do not count multiple clocks as new cases.

Import `pairedFactors` from `myco-lab/factorial.mjs`. Keep the project adapter and raw data in the project. For example, this synthetic observation shows why a single average can mislead.

~~~js
import {pairedFactors} from './factorial.mjs';
const plan = [{case:'sample',layout:'first'}];
const rows = ['00','10','01','11'].map((cell,i) => ({
  case:'sample', cell, valid:true, reference:100, copy:100,
  candidate:[94,91,98,107][i]
}));
const result = pairedFactors({plan, rows, factors:['offset','stride'], clock:'cpu', unit:'ns'});
console.log(result.reversal, result.worstCell, result.effects.interaction);
~~~

The first digit toggles the first factor. Each row reports positive times in the declared unit and clock. Verify the outputs with a project oracle, the copy identity, matching input seeds and the measurement order before marking a row valid. Collapse repeats consistently within each case. Keep that reduction in an auditable project adapter. Missing, extra and duplicate cells invalidate a run. A single case illustrates the format only.

Gain in percent equals 100 times (reference time divided by candidate time minus one). A positive gain means more throughput. A positive p95 time change means slower tail performance. Gains and p95 changes are reported against both controls. A winning layout has a positive median against both. A reversal means a win against both in one cell and a loss against both in another. Check disagreements separately.

For a case with gains g00, g10, g01 and g11, the first effect with the other factor off is g10 − g00. With it on the effect is g11 − g01. The interaction is the second difference minus the first, in percentage points. The module takes the median **after** computing each case's contrast. It gives the two controls separate estimates. This is descriptive evidence. It does not infer causality, significance or portability. Choose project thresholds independently.

Run `node --test myco-lab/factorial.test.mjs` at the repository root.
