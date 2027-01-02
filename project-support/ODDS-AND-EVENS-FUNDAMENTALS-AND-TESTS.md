# Odds and evens fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `evaluation`

An integer is **even** if it is twice an integer and **odd** if it is one more than twice an integer. Every integer has a unique representation \(n=2q+r\) with \(q\in\mathbb Z\) and \(r\in\{0,1\}\). The remainder \(r\) records its parity. Zero is even, and negative integers follow the same rule. For example, \(-3=2(-2)+1\).

## Rules to know

| Operation | Result |
| --- | --- |
| Negate an integer or add an even integer | Parity stays the same. |
| Add or subtract an odd integer | Parity flips. |
| Add or subtract two integers | The result is even exactly when their parities agree. |
| Multiply two integers | The result is odd exactly when both factors are odd. |
| Raise an integer to a positive integer power | Parity stays the same. |
| Take an integer quotient | The parities of numerator and denominator alone can leave the quotient's parity unresolved. For example, \(6/2=3\) and \(8/2=4\). |

Reducing \(n=2q+r\) modulo two proves the addition and multiplication rules. Subtraction has the same parity rule as addition because \(-1\equiv1\pmod2\). This also gives a quick invariant test: any move that adds or subtracts an even amount preserves parity.

## What to test

| Fundamental | Test case | Expected result or control |
| --- | --- | --- |
| Zero and negative integers | Classify \(-4,-3,-1,0,1,2\). | Even, odd, odd, even, odd, even. |
| Integer input | Compare \(3\), \(7/2\) and an exact large integer. | \(3\) is odd. \(7/2\) has no integer parity. In JavaScript, keep integers above the safe `Number` range as `BigInt` or exact decimal text. \(2^{53}+1\) is odd. |
| Decimal representations | Classify 123456 and 123457. | Decimal powers above the units place are even, so the units digit decides. This shortcut requires an even base. In base three, \(10_3=3\) is odd. |
| Sum and difference | Calculate \(6+8,\ 6+7,\ 5+7,\ 6-7,\ 5-7\). | Even, odd, even, odd, even. Include both orders of the mixed pair. |
| Product and powers | Calculate \(6\cdot7,\ 5\cdot7,\ (-3)^4,\ (-2)^3\). | Even, odd, odd, even. A positive exponent preserves parity. A nonzero even base to exponent zero gives 1. |
| Sequences and counts | Count odd terms in \(3,4,5,6,7\); then walk two steps at a time from 3. | The list contains three odd terms. The stride-two sequence stays odd. Starting from 4 changes every member's parity. |
| Sum of the first odd numbers | Compare \(1+3+5+7+9\) with \(5^2\). | Both equal 25. The identity follows by summing \(j^2-(j-1)^2=2j-1\). |
| Invariant and reachability | Start at 6 and allow only \(+2\) and \(-4\). Test targets 8 and 7. | 8 is reachable in one move. 7 is impossible because parity is preserved. A move of \(+1\) removes that parity obstruction. Passing a parity check alone may leave reachability unresolved under other move restrictions. |
| Graph degrees | Count degrees in the three-leaf star. Compare with the cycle on three vertices. | The star has four odd-degree vertices; the cycle has zero. In any finite undirected graph the degree sum equals \(2|E|\), so the number of odd degrees is even. |
| Bipartite graph test | Try to two-colour a four-cycle and a triangle. | The four-cycle admits alternating colours. Going around the triangle forces a conflict. |
| Permutation parity | Count inversions in \((1,2,3)\), \((2,1,3)\) and \((3,1,2)\). | Inversion counts 0, 1 and 2 give even, odd and even permutations. One transposition toggles parity; two preserve it. |
| Even and odd functions | Compare \(x^2\), \(x^3\) and \(x+x^2\) at \(x\) and \(-x\) on a symmetric domain. | \(x^2\) is even, \(x^3\) is odd and \(x+x^2\) is neither. The zero function is both. These labels describe symmetry of a function. |
| Symmetric integrals | Compare the integrals of \(x^3\) and \(x^2\) over \([-1,1]\). | The odd integrand cancels to 0. The even integrand gives \(2/3\), twice its integral on \([0,1]\). The cancellation uses symmetric limits and integrability. |
| Parity as an error check | Count the ones in `10110`, `11110` and `01110`. | Odd, even, odd. A single flipped bit is detected by a parity check; two flipped bits can preserve parity. |

On a symmetric domain, the even part of \(f\) is \((f(x)+f(-x))/2\) and the odd part is \((f(x)-f(-x))/2\). For \(f(x)=x+x^2\), these are \(x^2\) and \(x\). A test at a single point provides an example. The identities establish symmetry across the domain.

## Run the checks

Run the [Python replay](evidence/odds-and-evens/check.py) from the Myco repository root:

~~~powershell
python -I -B project-support/evidence/odds-and-evens/check.py
~~~

The replay uses exact integers and rational numbers for the worked cases. Its finite checks illustrate the rules above, and the rules' derivations supply their general scope. Use the [master test list](MASTER-TEST-LIST.md) when applying a parity check to project evidence.
