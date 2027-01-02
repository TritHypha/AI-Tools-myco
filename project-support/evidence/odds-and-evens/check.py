from fractions import Fraction
from itertools import combinations, permutations, product


def integer_rules():
    for n, expected in ((-4, 0), (-3, 1), (-1, 1), (0, 0), (1, 1), (2, 0), (2**53 + 1, 1)):
        q, r = divmod(n, 2)
        assert r == expected and n == 2*q + r
    assert Fraction(7, 2).denominator != 1
    assert int("10", 3) % 2 == 1 and int("10", 10) % 2 == 0
    assert [n % 2 for n in (123456, 123457)] == [0, 1]

    for a, b in product(range(-8, 9), repeat=2):
        left, right = a % 2, b % 2
        assert (a + b) % 2 == (left + right) % 2
        assert (a - b) % 2 == (left + right) % 2
        assert (a * b) % 2 == left * right
        assert (-a) % 2 == left
    for n, exponent in product(range(-8, 9), range(1, 6)):
        assert (n**exponent) % 2 == n % 2
    assert 2**0 == 1 and (6 // 2) % 2 != (8 // 2) % 2
    print("Integer boundaries and arithmetic rules passed.")


def sequences_and_invariants():
    assert sum(n % 2 for n in range(3, 8)) == 3
    assert {n % 2 for n in range(3, 14, 2)} == {1}
    assert {n % 2 for n in range(4, 15, 2)} == {0}
    assert all(sum(2*j - 1 for j in range(1, n+1)) == n*n for n in range(1, 21))
    reachable = {6}
    for _ in range(5):
        reachable.update(n + move for n in tuple(reachable) for move in (2, -4))
    assert 8 in reachable and 7 not in reachable
    assert all(n % 2 == 0 for n in reachable)
    assert 6 + 1 == 7
    assert [word.count("1") % 2 for word in ("10110", "11110", "01110")] == [1, 0, 1]
    print("Parity patterns, reachability and bit-flip controls passed.")


def graphs_and_permutations():
    candidates = list(combinations(range(4), 2))
    for included in product((False, True), repeat=len(candidates)):
        edges = [edge for edge, take in zip(candidates, included) if take]
        degrees = [sum(v in edge for edge in edges) for v in range(4)]
        assert sum(degrees) == 2*len(edges)
        assert sum(degree % 2 for degree in degrees) % 2 == 0

    square = [(0, 1), (1, 2), (2, 3), (3, 0)]
    triangle = [(0, 1), (1, 2), (2, 0)]
    for edges, expected in [(square, True), (triangle, False)]:
        vertices = 1 + max(v for edge in edges for v in edge)
        assert any(
            all(labels[a] != labels[b] for a, b in edges)
            for labels in product((0, 1), repeat=vertices)
        ) == expected

    def inversions(order):
        return sum(a > b for a, b in combinations(order, 2))

    assert [inversions(order) for order in ((1, 2, 3), (2, 1, 3), (3, 1, 2))] == [0, 1, 2]
    for order in permutations(range(4)):
        for i, j in combinations(range(4), 2):
            swapped = list(order)
            swapped[i], swapped[j] = swapped[j], swapped[i]
            assert (inversions(swapped) - inversions(order)) % 2 == 1
    print("Graph and permutation controls passed.")


def symmetry():
    for x in (Fraction(-3, 2), Fraction(0), Fraction(5, 2)):
        f = x + x*x
        mirror = -x + x*x
        assert (f + mirror)/2 == x*x
        assert (f - mirror)/2 == x
        assert (-x)**3 == -x**3
    assert 1 + 1 != (-1) + (-1)**2
    assert 1 + 1 != -((-1) + (-1)**2)

    def integral_power(power, left, right):
        return Fraction(right**(power+1) - left**(power+1), power+1)

    assert integral_power(3, -1, 1) == 0
    assert integral_power(2, -1, 1) == Fraction(2, 3) == 2*integral_power(2, 0, 1)
    print("Even and odd function controls passed.")


if __name__ == "__main__":
    for run in (integer_rules, sequences_and_invariants, graphs_and_permutations, symmetry):
        run()
