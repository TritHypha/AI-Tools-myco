"""Synthetic workload with a known handled exception and one deliberately unused function."""
import time

def fallback():
    return -1

def batch(n):
    return sum((i*n) % 127 for i in range(16000))

def compute():
    total = 0
    try:
        int("unknown")
    except ValueError:
        total = 1
    for n in range(80):
        total += batch(n)
        time.sleep(.012)
    return total

if __name__ == "__main__":
    print(compute())
