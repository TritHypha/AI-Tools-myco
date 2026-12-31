# Comparing projections, crossings and physical limits

Use this method when a plot apparently loses a point, two records seem identical, or a sequence seems to repeat. Keep the units, states, coordinate transformation, time and measurement precision with the result.

The same mathematical system can appear dramatically different depending on how its measurements are amplified and recorded. Test the same trajectory in both directions. Compare signed readings with their squares and with the recorded values after gain, clipping and rounding. [Check equal footing and information loss](EQUAL-FOOTING.md).

## XYZ comparison

For an orthographic projection $P$, two distinct positions $p$ and $q$ share a projected location when $P(p-q)=0$. We call this **projection degeneracy**. A fixed pixel radius can also hide a nonzero distance.

1. Start with five equal masses at offsets −0.10, −0.05, 0, 0.05 and 0.10 along Z. XY collapses all five into one dot, giving ten coincident pairs. XZ and YZ separate them. Rotate the camera without changing the coordinates, then rotate the physical distribution with the camera fixed.
2. Compare the full coordinates before rounding. Keep tolerances for position, velocity, acceleration and screen proximity separate. Use physical distances for model tests and pixel distances for visibility alerts.
3. For a rigid distribution at a fixed scale, the sum of mass-weighted central variances along the three axes is invariant under rotation. It equals 0.005 in this example. Changing weights or length can change that sum.
4. Look for indistinguishable **different** models. A rod aligned with X at half-span 0.05 has the same XY projection as a rod of half-span 0.10 tilted 60° toward Z. The second has four times the full spread. A known second view disambiguates them when point correspondences are available.

## Crossings and recurrence

For signed one-dimensional gaps, bracket a change of sign between consecutive times. Keep the bracket alongside any interpolated time. A sampled zero can be a touch. Two reversals inside a single time step may be invisible. Count each sustained zero episode once. Multi-axis contact requires simultaneous agreement of all relevant coordinates. A physical collision additionally requires material geometry and a contact law.

* Compare position, then relative velocity and acceleration. Equal positions can hide different velocities. Equal positions and velocities can hide different forces from neighbours.
* If all measurements agree, report the ambiguity. Try a controlled perturbation and an independent prediction. The [simulator helpers](../myco-maths-simulation/events.mjs) report smallest separating subsets for a supplied finite table. A subset sufficient for those rows need not make a dynamical system observable.
* Compare the ordered pair identities, times, interval sequence and unmatched events across smaller steps and a second integrator. In one dimensionless signed-spring trial, two central labels crossed eight times in eight time units. The first two intervals were about 0.283 and 2.124. Repeated events alone cannot establish periodicity or long-time convergence.
* For separation, record the largest distance **on the tested interval** and flag an endpoint maximum. For a projection of a rigid pair, maximal projected separation occurs when its direction lies in the image plane. Camera position cannot change a true rigid separation.

### Test the missing acceleration

Put two equal point masses of 0.5 at the origin with both velocities zero. A constant field contributes −4 to both accelerations. Connect them by a signed one-dimensional spring with rest gap 0.20 and stiffness 20. Its forces at zero gap are −4 and +4. Dividing by 0.5 gives contributions of −8 and +8. The total accelerations are **−12 and +4**. Remove the spring as a control and both totals are −4. Position and velocity alone miss the difference. The signed spring defines a force direction at overlap. Other contact models may have different behaviour there.

## What is zero?

Distinguish zero distance, zero velocity, zero net force, zero thermal occupation and zero temperature. They answer different questions. A turning point has zero instantaneous velocity and can have nonzero acceleration. No Kelvin temperature is determined by the mere overlap of coordinates in a plot.

For an independent harmonic oscillator of mass $m$ and positive frequency $\nu$, set $\theta=h\nu/k_B$. Use the exact $T=0$ limit $\bar n=0$ and otherwise $\bar n=1/\operatorname{expm1}(\theta/T)$. At very small positive temperatures, evaluate the exponential safely. The equilibrium energy $h\nu(\bar n+1/2)$ and variance $\langle x^2\rangle=E/[m(2\pi\nu)^2]$ remain positive in the ground state. A stationary distribution need not have zero width. Test the classical high-temperature limit $E/(k_BT)\to1$ separately. [NIST temperature units](https://www.nist.gov/pml/owm/si-units-temperature) and [mechanical ground-state fluctuations](https://arxiv.org/abs/1507.01662).

Treat a proposed “absolute hot” as a hypothesis requiring a specified theory and range of validity. The [Planck temperature](https://physics.nist.gov/cgi-bin/cuu/Value?plktmp) is a scale. A [model-dependent upper-temperature proposal](https://arxiv.org/abs/1601.07563) illustrates how the answer depends on assumptions. Do not assign that scale to a simulator's maximum slider value.

## Reproducibility

First replay the same version, configuration and source digests. Next use a different formulation and independent path to the expected answer. Include coordinate swaps, a deliberate overlap, a near miss, different sampling rates, rounded agreement and unchanged controls. Use [research source tracking](../myco-research/SOURCES.md) to flag changes and [bounded cache reads](../myco-token-watcher/README.md) to find the relevant evidence. Matching hashes or matching excerpts alone do not establish a scientific claim.
