from fractions import Fraction as Q
from math import erfc, exp, isclose, log, pi, sin, sqrt


def integrate(function, start, stop, intervals=4096):
    """Composite Simpson rule on a uniform grid with an even interval count."""
    assert intervals > 0 and intervals % 2 == 0
    step = (stop - start) / intervals
    middle = sum((4 if i % 2 else 2) * function(start + i * step)
                 for i in range(1, intervals))
    return step * (function(start) + middle + function(stop)) / 3


def near(actual, expected, tolerance=1e-10):
    assert isclose(actual, expected, rel_tol=0, abs_tol=tolerance), (actual, expected)


def probability_and_rebinning():
    assert Q(1, 2) * 2 == 1 and 1 * 2 != 1
    assert Q(1, 2) * (Q(3, 2) - Q(1, 2)) == Q(1, 2)
    counts, widths = (2, 6), (1, 2)
    density = [Q(count, sum(counts) * width) for count, width in zip(counts, widths)]
    assert density == [Q(1, 4), Q(3, 8)]
    assert sum(height * width for height, width in zip(density, widths)) == 1
    assert sum(density) != 1
    near(integrate(lambda wavelength: wavelength**-2, 0.5, 1), 1)
    assert 1 - 0.5 != 1  # unchanged height loses area on the transformed support


def physical_densities():
    length = Q(2)
    mass = Q(3, 2) * length**2
    first_moment = length**3
    assert mass == 6 and first_moment / mass == Q(4, 3)
    assert mass / length * length == mass and length / 2 != first_moment / mass
    charges = [(-1, 1), (1, -1)]
    assert sum(charge for _, charge in charges) == 0
    electric_field = sum(charge * (-x) / abs(x)**3 for x, charge in charges)
    assert electric_field == 2
    for pairs, expected in [([(-1, -1), (1, 1)], 1), ([(-1, 1), (1, -1)], -1)]:
        assert tuple(sorted(x for x, _ in pairs)) == (-1, 1)
        assert tuple(sorted(p for _, p in pairs)) == (-1, 1)
        assert Q(sum(x * p for x, p in pairs), len(pairs)) == expected


def thermal_distributions():
    weights = [Q(1), Q(1, 3), Q(1, 3)]
    assert sum(weights) == Q(5, 3)
    assert sum(weights[1:]) / sum(weights) == Q(2, 5)
    assert weights[1] / sum(weights[:2]) == Q(1, 4)

    coefficient = sqrt(2 / pi)
    speed_density = lambda v: coefficient * v*v * exp(-v*v/2)
    near(integrate(speed_density, 0, 12), 1)
    near(integrate(lambda v: v * speed_density(v), 0, 12), sqrt(8 / pi))
    near(integrate(lambda v: v*v * speed_density(v), 0, 12), 3)
    assert speed_density(sqrt(2)) > speed_density(1) > speed_density(0) == 0

    energy_weight = Q(2)
    assert 1/(energy_weight + 1) == Q(1, 3)
    assert 1/(energy_weight - 1) == 1
    assert 1/energy_weight == Q(1, 2)
    for factor in (2, 1000):
        gap = Q(1, factor-1) - Q(1, factor+1)
        assert gap == Q(2, factor**2 - 1)
    assert Q(2, 1000**2 - 1) < Q(1, 100_000)


def detections_and_model_controls():
    psi = lambda x: sqrt(2) * sin(2*pi*x)
    near(integrate(lambda x: psi(x)**2, 0, 1), 1)
    near(integrate(psi, 0, 1), 0)
    near(psi(0.5), 0)

    rate, duration = Q(1, 2), 4
    mean_count = rate * duration
    probability_zero = exp(-mean_count)
    assert mean_count == 2 and isclose(probability_zero, 0.1353352832366127)
    probability = probability_zero
    total, first, second = probability, 0.0, 0.0
    for count in range(1, 40):
        probability *= 2 / count
        total += probability
        first += count * probability
        second += count**2 * probability
    near(total, 1)
    near(first, 2)
    near(second - first**2, 2)
    half_life = log(2)/rate
    near(exp(-rate*half_life), 0.5)
    near(exp(-2*rate*half_life), 0.25)
    survival = Q(1, 2)
    assert 8*survival == 4 and 8*survival*(1-survival) == 2  # fixed-population binomial

    points = (Q(-1), Q(1))
    mean, second_moment = sum(points)/2, sum(x*x for x in points)/2
    assert mean == 0 and second_moment == 1
    assert all(abs(x) <= 3 for x in points)
    near(erfc(3/sqrt(2)), 0.00269979606326019)


if __name__ == "__main__":
    for check in (probability_and_rebinning, physical_densities, thermal_distributions, detections_and_model_controls):
        check()
        print(check.__name__, "PASS")
