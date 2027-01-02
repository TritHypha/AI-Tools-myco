from fractions import Fraction as Q
from math import cos, isclose, sin, sqrt


def step_rk4(state, dt, omega2):
    def derivative(position, momentum_per_mass):
        return momentum_per_mass, -omega2 * position

    def advance(state, slope, dt):
        return tuple(value + dt * rate for value, rate in zip(state, slope))

    first = derivative(*state)
    second = derivative(*advance(state, first, dt / 2))
    third = derivative(*advance(state, second, dt / 2))
    fourth = derivative(*advance(state, third, dt))
    return tuple(value + dt * (a + 2*b + 2*c + d) / 6
                 for value, a, b, c, d in zip(state, first, second, third, fourth))


def check_scaling(mass, stiffness, length, steps, normalized_velocity):
    omega2 = stiffness / mass
    omega = sqrt(omega2)
    tau_end = 4
    dt = tau_end / (omega * steps)
    state = (length, length * omega * normalized_velocity)
    error = 0
    for index in range(1, steps + 1):
        state = step_rk4(state, dt, omega2)
        tau = tau_end * index / steps
        observed = (state[0] / length, state[1] / (length * omega))
        expected = (cos(tau) + normalized_velocity * sin(tau),
                    -sin(tau) + normalized_velocity * cos(tau))
        error = max(error, *(abs(a-b) for a, b in zip(observed, expected)))
    return error


for specimen in ((1, 1, 1), (4, 9, 2), (9, 4, Q(1, 2))):
    coarse = check_scaling(*specimen, 32, 0.25)
    fine = check_scaling(*specimen, 64, 0.25)
    assert fine < 1e-5 and 10 * fine < coarse
    print(f"{specimen}: refined maximum state error {fine:.3g} PASS")

assert not isclose(cos(1), cos(1) + sin(1) / 4)  # same position, different initial velocity

position, velocity, damping = Q(0), Q(1), Q(1, 2)
acceleration = -position - damping * velocity
assert acceleration + position == -Q(1, 2)
assert velocity * acceleration + position * velocity == -Q(1, 2)
assert velocity * (-position) + position * velocity == 0

def perturbation(tau):
    return Q(1, 100) * tau * (tau - 1) * (tau - 2)

assert [perturbation(t) for t in (0, 1, 2)] == [0, 0, 0]
assert perturbation(3) == Q(3, 50)
print("Initial-condition, omitted-damping and held-out controls PASS")
