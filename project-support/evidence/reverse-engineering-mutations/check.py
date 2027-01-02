from collections import Counter
import json
from random import Random


baseline = (("A", 2), ("B", 7), ("C", 11), ("D", 17))


def sum_only(rows):
    return sum(value for _, value in rows) == sum(value for _, value in baseline)


def keyed(rows):
    return len(rows) == len(baseline) and len(dict(rows)) == len(rows) and dict(rows) == dict(baseline)


def mutate(operation, i, j, delta):
    rows = list(baseline)
    id_i, value_i = rows[i]
    id_j, value_j = rows[j]
    if operation == "single":
        rows[i] = id_i, value_i + delta
    elif operation == "compensate":
        rows[i], rows[j] = (id_i, value_i + delta), (id_j, value_j - delta)
    elif operation == "swap_values":
        rows[i], rows[j] = (id_i, value_j), (id_j, value_i)
    elif operation == "duplicate":
        rows[i] = id_j, value_i
    elif operation == "drop":
        del rows[i]
    elif operation == "equivalent_reorder":
        rows[i], rows[j] = rows[j], rows[i]
    else:
        raise ValueError(operation)
    return rows


signed = lambda x: 2*x + 1
unsigned = lambda x: 2*abs(x) + 1
assert [signed(x) for x in (0, 1, 2)] == [unsigned(x) for x in (0, 1, 2)]
assert (signed(-2), unsigned(-2)) == (-3, 5)
assert sum_only(baseline) and keyed(baseline)

# One replaced symbol changes the signed stage while its square stays fixed.
bindings = {"a": 3, "b": 1, "c": 5}
original = bindings["a"] - bindings["b"]
changed = bindings["a"] - bindings["c"]
assert (original, changed) == (2, -2)
assert original**2 == changed**2 == 4
assert changed != original

operations = ("single", "compensate", "swap_values", "duplicate", "drop", "equivalent_reorder")
for operation in operations:
    trial = mutate(operation, 0, 1, 1)
    assert keyed(trial) == (operation == "equivalent_reorder")
    assert sum_only(trial) == (operation not in ("single", "drop"))


def campaign(seed, trials):
    random = Random(seed)
    summary = Counter()
    for _ in range(trials):
        operation = random.choice(operations)
        i, j = random.sample(range(len(baseline)), 2)
        delta = random.choice((-3, -2, -1, 1, 2, 3))
        changed = mutate(operation, i, j, delta)
        if operation == "equivalent_reorder":
            assert keyed(changed) and sum_only(changed)
            summary["equivalent"] += 1
        else:
            assert not keyed(changed), (seed, operation, i, j, delta)
            summary["keyed_detected"] += 1
            summary["aggregate_detected" if not sum_only(changed) else "aggregate_missed"] += 1
    return dict(summary)


seed, trials = 20270102, 64
report = campaign(seed, trials)
assert report == campaign(seed, trials)
assert report["keyed_detected"] + report["equivalent"] == trials
assert report["aggregate_detected"] + report["aggregate_missed"] == report["keyed_detected"]
assert report["aggregate_missed"] > 0
print(json.dumps(dict(seed=seed, trials=trials, symbol_change_passed=True, **report), sort_keys=True))
