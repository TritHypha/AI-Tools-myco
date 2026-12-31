# Myco Maths Simulation

Run **myco-maths-simulation --example** for a harmonic oscillator plan. Put a JSON object with schema 1 and a cases array in .myco-records/maths-simulation.json under the consuming project. Run **myco-maths-simulation PROJECT** for a short terminal result. Add **--json** for full results. The private report in .myco-hub/maths-simulation/latest.json includes a plan digest. The command returns 0 within declared limits, 1 for review, 2 for an invalid plan or numerical breakdown. A previous report may remain after errors. Never accept it without checking its inputs.

~~~json
{"schema":1,"cases":[{"id":"oscillator","method":"verlet","position":[1],"velocity":[0],"masses":[1],"force":[0,-1],"duration":6,"steps":600,"maxEnergyDrift":0.000002,"maxPositionDifference":0.00002}]}
~~~

The CLI interprets **force** as the coefficient list of a time-independent polynomial external force per unit mass, in ascending powers of each coordinate. It integrates a one-dimensional array of masses under the same field. Optional bonds look like {"i":0,"j":1,"rest":1,"k":20} with zero-based endpoints, signed rest displacement and nonnegative spring constant. Each bond contributes k times extension squared divided by two. Each mass contributes kinetic energy and the negative antiderivative of its external field times its mass. Specify consistent units. Positive masses are required.

The methods are velocity Verlet and classical RK4. The command repeats the plan with the original step size, half and quarter steps. It measures the largest absolute energy change on every grid and the largest position difference across particles at the original grid times. The decision tests the finest energy drift and the medium-to-fine difference plus any detected bond crossings. Crossing means a signed gap at a sampled step reached zero or reversed relative to a nonzero rest displacement. Use allowCrossings true only for a model that permits this. The event stays recorded. There is no collision response or interpolation of the first crossing. Estimated order uses log base two of the ratio of successive maximum differences. It may be unreliable near roundoff or instability. These are empirical diagnostics. They provide no rigorous bound between steps.

Trusted code can import **integrate** from myco/maths-simulation with position, velocity, duration, steps, method, a pure acceleration(position,time) callback and optional observe(step,time,position,velocity). A callback can couple coordinates. Supply a compatible energy check separately. JSON never executes user code. Custom damping, adaptive time steps, constraints, hard contact, stochastic evolution and quantum dynamics are outside the CLI model.

The CLI accepts 1–32 cases, 1–64 masses, at most 256 bonds, 1–12 polynomial coefficients and 2–100000 base steps. Base steps times the number of masses plus bonds cannot exceed 600000 per case. Use **npm run test:simulation** in the shared checkout. Use [myco-trace](../myco-numerics/TRACE.md) for existing data and sampled threshold excursions.

## Crossing diagnostics

Pass **--crossings** to report scalar pair events on the finest time grid in the local JSON result. The console shows the total. All pairs are compared, including non-neighbours. Positive-to-negative and negative-to-positive changes are interpolated linearly. Exact sampled zeros are logged once per consecutive episode. Sampled contacts and interpolated reversals are different observations. Detail stops at 2,000 events, with a truncation flag and complete counts. The guard is 15 million pair comparisons per case. The original bond crossing policy remains independent.

The module also exports distinguish, separatingColumns, crossingMonitor and intervals. Supply explicit tolerances in each observed quantity's units. See the [worked controls](../project-support/PROJECTIONS-AND-LIMITS.md) and [tests](events.test.mjs).
