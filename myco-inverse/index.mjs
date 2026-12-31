import {check} from '../myco-hub/core.mjs';

function object(value, name) {
  check(value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'Expected an object for '+name);
}

function decimal(value) {
  check(typeof value === 'string' && value.length <= 256 &&
    /^[0-9]+(?:[./][0-9]+)?$/.test(value), 'Expected a positive integer, decimal or fraction string');
  const [s, denominator] = value.split('/');
  const n = BigInt(s.replace('.', ''));
  const d = denominator === undefined ? 10n ** BigInt(s.split('.')[1]?.length ?? 0) : BigInt(denominator);
  check(n > 0n && d > 0n, 'Every value and denominator must be positive');
  return [n, d];
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function format(n, d) {
  return d === 1n ? String(n) : n+'/'+d;
}

// Integer Newton iteration starts above the root and decreases to its floor.
function floorRoot(n, degree) {
  if (degree === 1 || n < 2n) return n;
  const k = BigInt(degree);
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / degree));
  for (;;) {
    const next = ((k-1n)*x + n / (x ** (k-1n))) / k;
    if (next >= x) return x;
    x = next;
  }
}

function fixed(n, places) {
  const s = n.toString().padStart(places+1, '0');
  return s.slice(0, -places)+'.'+s.slice(-places);
}

function enclose(n, d, degree) {
  // Add leading places for a tiny root so the lower endpoint remains positive.
  const places = 36 + Math.max(0, Math.ceil((d.toString().length - n.toString().length) / degree));
  const k = BigInt(degree);
  const scaled = n * 10n ** (k * BigInt(places));
  const a = floorRoot(scaled / d, degree);
  check(a > 0n && a**k*d < scaled && scaled < (a+1n)**k*d, 'Root enclosure check failed');
  return {lower:fixed(a, places), upper:fixed(a+1n, places), places};
}

// Solve value = product(x_i^p_i) for the only missing positive real factor.
// Exactness is relative to the supplied strings and the stated equation.
export function solve(record) {
  object(record, 'equation');
  const {id, value, powers, known} = record;
  check(Object.keys(record).every(k => ['id','value','powers','known'].includes(k)), 'Unknown equation field');
  check(typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id), 'Invalid equation ID');
  object(powers, 'powers');
  object(known, 'known');
  const names = Object.keys(powers);
  check(names.length >= 1 && names.length <= 16, 'Use 1 to 16 factors');
  for (const name of names) {
    check(/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(name) && !['constructor','prototype'].includes(name), 'Invalid factor name');
    const p = powers[name];
    check(Number.isInteger(p) && p !== 0 && Math.abs(p) <= 16, 'Powers must be nonzero integers from -16 to 16');
  }
  check(Object.keys(known).every(k => names.includes(k)), 'Unknown factor in known');
  const missing = names.filter(k => !Object.hasOwn(known, k));
  check(missing.length === 1, 'Supply exactly one unknown factor by omitting it from known');
  const [unknown] = missing;
  const power = powers[unknown], degree = Math.abs(power);

  let [n,d] = decimal(value);
  let cost = value.length;
  for (const name of names) {
    if (name === unknown) continue;
    const [a,b] = decimal(known[name]);
    const exp = powers[name];
    cost += Math.abs(exp) * known[name].length;
    check(cost <= 8192, 'Equation exceeds the weighted digit limit');
    const e = BigInt(Math.abs(exp));
    n *= (exp < 0 ? a : b) ** e;
    d *= (exp < 0 ? b : a) ** e;
  }
  if (power < 0) [n,d] = [d,n];
  const g = gcd(n,d);
  n /= g;
  d /= g;
  const radicand = format(n,d);
  const a = floorRoot(n,degree), b = floorRoot(d,degree);
  const k = BigInt(degree);
  const exact = a**k === n && b**k === d ? format(a,b) : null;
  const expression = exact ?? 'root('+degree+', '+radicand+')';
  const bounds = exact === null ? enclose(n,d,degree) : null;
  return {id, unknown, power, degree, radicand, expression, exact, bounds};
}
