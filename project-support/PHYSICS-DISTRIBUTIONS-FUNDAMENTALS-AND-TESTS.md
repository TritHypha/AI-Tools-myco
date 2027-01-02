# Distribution fundamentals in physics

**Subject tags:** `mathematics`, `statistics`, `research-methods`, `evaluation`

A distribution describes how probability or a physical quantity is spread over a variable. Name the variable and what is being distributed first. A mass density can integrate to 12 kg, a charge density can integrate to zero, and a normalized probability density integrates to one. The integral, units and allowed signs depend on the model.

## The basic quantities

| Quantity | Meaning | What to check |
| --- | --- | --- |
| Probability mass function (PMF) | Probability \(p_i\) attached to a discrete outcome \(i\). | \(p_i\ge0\) and \(\sum_i p_i=1\). A counting model can have probability at one exact integer. |
| Probability density function (PDF) | \(f(x)\) gives probability **per unit \(x\)**. | \(P(a\le X\le b)=\int_a^b f(x)\,dx\). The units are inverse units of \(x\). For a fully continuous model, one exact value has probability zero. |
| Cumulative distribution function (CDF) | \(F(x)=P(X\le x)\). | It is nondecreasing from zero to one. A jump at a point gives the probability at that point. |
| Physical density | Mass, charge, energy, or another quantity per unit length, area, volume, or bandwidth. | Integrate over the stated measure to recover the total with its units. Signed quantities can cancel. |
| Empirical distribution | A summary of observed values or counts. | Record sample size, resolution, bin boundaries, missing data and any weights. The model and the observed sample carry different evidence. |

The mean describes a weighted centre, variance describes squared spread about the mean, the mode describes a peak, and a quantile is a cutoff of the cumulative distribution. The mean and variance alone can agree while tails or support differ. Use the moment, interval probability or quantile that answers the physical question. [NIST histogram guide](https://www.itl.nist.gov/div898/handbook/eda/section3/histogra.htm) · [NIST normal distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3661.htm)

## How distributions enter physics

### Space, fields and phase space

For a rod of length 2 m with linear density \(\lambda(x)=3x\,\mathrm{kg/m}\) when \(x\) is entered in metres, integrate \(\lambda\) to get 6 kg. The first moment divided by the total gives centre of mass \(4/3\) m, farther towards the denser end than the geometric midpoint. For volume density use \(dV\), including any required geometric factor. For a signed charge distribution, equal opposite charges give zero total charge while producing a nonzero field at their midpoint.

Phase space describes positions and momenta jointly. State whether \(f(x,p)\) integrates to one or to the number of particles. Integrating over \(p\) gives a spatial marginal. A matching spatial marginal can conceal opposite momentum distributions; compare the joint data to verify a transport claim. When changing variables, conserve the integrated quantity. For \(y=2x\), a uniform density of 1 on \(0\le x\le1\) becomes a density of \(1/2\) on \(0\le y\le2\). [OpenStax centre of mass](https://openstax.org/books/university-physics-volume-1/pages/9-6-center-of-mass) · [OpenStax Gauss’s law](https://openstax.org/books/university-physics-volume-2/pages/6-3-applying-gausss-law) · [MIT statistical mechanics](https://ocw.mit.edu/courses/8-333-statistical-mechanics-i-statistical-mechanics-of-particles-fall-2013/pages/syllabus/)

### Thermal populations and spectra

In the canonical ensemble, each state of energy \(E_i\) has weight \(\exp(-E_i/k_BT)\). Divide by the partition sum \(Z\) to get probabilities. When grouping states by energy, multiply each energy weight by its degeneracy. For one ground state and two distinct excited states at energy \(k_BT\ln 3\) above it, \(Z=5/3\), the ground probability is \(3/5\), and the two excited states together have probability \(2/5\).

For a classical ideal gas in equilibrium, one velocity component is Gaussian with width \(\sigma=\sqrt{k_BT/m}\). The **speed** \(v=|\mathbf v|\) follows a different density on \(v\ge0\), proportional to \(v^2\exp[-v^2/(2\sigma^2)]\). The \(v^2\) factor counts velocity-space shells. Most probable speed, mean speed and RMS speed are \(\sqrt2\sigma\), \(\sqrt{8/\pi}\sigma\) and \(\sqrt3\sigma\), respectively. A component distribution peaks at zero, while the speed density goes to zero there.

For ideal quantum gases, the mean occupation of a single state is \(1/[\exp((E-\mu)/k_BT)+1]\) for Fermi–Dirac and \(1/[\exp((E-\mu)/k_BT)-1]\) for Bose–Einstein in its allowed domain. These are mean occupations. A state can be occupied by multiple bosons. A total population per energy interval also needs the density of states. In the dilute limit both occupations approach the Boltzmann factor. Blackbody spectra similarly need the spectral measure. Per-frequency and per-wavelength spectra transform by \(I_\lambda(\lambda)=I_\nu(c/\lambda)c/\lambda^2\), so their peak locations cannot in general be converted by \(\lambda=c/\nu\). [MIT Statistical Physics I](https://ocw.mit.edu/courses/8-044-statistical-physics-i-spring-2013/) · [MIT quantum gases](https://ocw.mit.edu/courses/8-333-statistical-mechanics-i-statistical-mechanics-of-particles-fall-2013/pages/syllabus/) · [OpenStax molecular speeds](https://openstax.org/books/university-physics-volume-2/pages/2-4-distribution-of-molecular-speeds) · [OpenStax blackbody radiation](https://openstax.org/books/university-physics-volume-3/pages/6-1-blackbody-radiation)

### Quantum detection, events and measurement noise

For a one-dimensional normalized wavefunction, \(|\psi(x)|^2\) is the position probability density in the Born rule. The amplitude \(\psi\) can be signed or complex. A probability histogram can leave phase unresolved, so use a complementary measurement when phase is part of the claim.

For a homogeneous Poisson process of rate \(r\), counts in a duration \(\Delta t\) have Poisson mean and variance \(r\Delta t\). Waiting times have exponential survival probability \(e^{-rt}\). These describe different random variables. An individual radioactive decay with constant hazard also has exponential survival, with median lifetime \(\ln 2/r\). Given a fixed initial population \(N_0\) of independent identical nuclei, the number surviving at a specified time is binomial with survival probability \(e^{-rt}\). Use the actual exposure and account for background, time-varying rates, dependence and detector dead time when testing event data. A Gaussian model may be useful for calibrated additive errors; check its tails and compare it with plausible alternatives. [OpenStax wave functions](https://openstax.org/books/university-physics-volume-3/pages/7-1-wave-functions) · [OpenStax radioactive decay](https://openstax.org/books/university-physics-volume-3/pages/10-3-radioactive-decay) · [NIST Poisson distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda366j.htm) · [NIST exponential distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3667.htm)

## Test checklist

| Fundamental | Worked test | Expected result or control |
| --- | --- | --- |
| Support and normalization | Compare uniform \(f=1/2\) on \([0,2]\) with a density of 1 on the same interval. | Integrated probability 1 versus 2. Reject negative PDF values and mass outside the modeled support. |
| Density versus probability | Find \(P(0.5\le X\le 1.5)\) under that normalized uniform density. | The CDF difference gives \(1/2\). The density value alone gives no interval probability without a width. |
| Unequal-width histograms | Use counts 2 and 6 in bins of widths 1 and 2. | Probability-density heights \(1/4\) and \(3/8\). The sum of areas is 1. The raw heights need not sum to 1. |
| Change of variable | Map a uniform variable on \([0,1]\) by \(y=2x\). | Density halves as support doubles. Omitting the Jacobian doubles probability mass. |
| Spatial mass density | Integrate the 2 m rod example and check its first moment. | Mass 6 kg and centre \(4/3\) m. Replacing it with a uniform rod can preserve mass while shifting the centre to 1 m. |
| Signed source density | Compare opposite unit charges at \(x=-1,+1\) with an empty region. | Both have zero net charge. The dipole has nonzero field at the midpoint, unlike the empty region. |
| Marginals and dependence | Compare a pair of fair signs that always agree with a pair that always disagree. | Both sets of marginals are identical. Mean product is \(+1\) versus \(-1\). |
| Canonical weights and degeneracy | Compare the one-ground, two-excited-state example with the calculation that keeps only one excited state. | Grouped excited probability \(2/5\) versus \(1/4\). The temperature and energies stay fixed. |
| Molecular speeds | Normalize the speed density at \(\sigma=1\) and compute its second moment. | Total probability 1, mean speed \(\sqrt{8/\pi}\), RMS speed \(\sqrt3\). The component density at zero fails as a speed-density model. |
| Quantum occupations | For \(\exp((E-\mu)/k_BT)=2\), compare Fermi, Bose and Boltzmann factors. | \(1/3,\ 1,\ 1/2\). Check convergence towards one another in the dilute limit. |
| Spectral representation | Rebin a synthetic flat frequency spectrum on \([1,2]\) using \(\lambda=1/\nu\) in scaled units. | Density \(1/\lambda^2\) on \([1/2,1]\), with the same integrated area. |
| Quantum probability | Use the \(n=2\) infinite-well state on \(0\le x\le1\). | \(\int|\psi|^2dx=1\) and there is a node at \(x=1/2\). Integrating the signed amplitude gives zero, exposing the wrong observable. |
| Event counts and survival | Compare Poisson counts with mean 2 and an exponential lifetime at its half-life. | Poisson probability of zero is \(e^{-2}\). Exponential survival is \(1/2\) at one half-life and \(1/4\) at two. |
| Measurement tails | Compare Gaussian \(N(0,1)\) with a distribution taking \(-1\) and \(+1\) equally. | Both have mean zero and variance one. The Gaussian has positive probability outside \([-3,3]\), while the two-point model has zero. |

## Replay and review

Run the [Python checks](evidence/physics-distributions/check.py) from the Myco repository root:

~~~powershell
python -I -B project-support/evidence/physics-distributions/check.py
~~~

The replay uses synthetic cases, exact fractions and explicitly bounded numerical comparisons. When fitting real observations, record the observable and units, model assumptions, exposure or sample size, and the source of uncertainty. Test predictions on separate data or controls, including residuals or tail probabilities that could overturn the fit.

[Master test list](MASTER-TEST-LIST.md) · [Entropy fundamentals and tests](RD-4134-entropy-fundamentals-and-tests.md) · [Quantum fundamentals and tests](RD-4136-quantum-fundamentals-and-tests.md)
