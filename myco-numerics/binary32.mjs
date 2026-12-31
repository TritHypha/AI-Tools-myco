/** Exact integers in units of 2^-149 for inputs, 2^-298 for all products and sums.
 * No floating-point operation is used for a rounding decision or tolerance comparison.
 */
const view = new DataView(new ArrayBuffer(4));
const U = 1n << 149n;
const DEN = U * U;
const abs = x => x < 0n ? -x : x;
export const requireThat = (ok, msg) => { if (!ok) throw new Error(msg); };

export function bits(x) {
  requireThat(typeof x === 'number' && Number.isFinite(x), 'Expected a finite number');
  view.setFloat32(0, x);
  const w = view.getUint32(0);
  requireThat((w & 0x7f800000) !== 0x7f800000, 'Input outside finite binary32 range');
  return w;
}
export function fromBits(w) {
  requireThat(Number.isInteger(w) && w>=0 && w<=0xffffffff, 'Invalid binary32 bits');
  view.setUint32(0,w);
  const x = view.getFloat32(0);
  requireThat(Number.isFinite(x), 'Nonfinite binary32');
  return x;
}
function coefficient(x) {
  const w=bits(x), e=(w>>>23)&255, f=BigInt(w&0x7fffff);
  const a = e === 0 ? f : ((1n<<23n)+f)<<BigInt(e-1);
  return w>>>31 ? -a : a;
}
export function round32(z) {
  if (!z) return 0n;
  const v=abs(z);
  const shift=BigInt(Math.max(149,v.toString(2).length-24));
  const h=1n<<(shift-1n), high=v>>shift, low=v-(high<<shift);
  const magnitude=(high + (low>h || (low===h && (high&1n)) ? 1n : 0n))<<shift;
  if (magnitude >= (1n<<426n)) throw new RangeError('binary32 overflow');
  return z<0n ? -magnitude : magnitude;
}
function decimal(s) {
  requireThat(typeof s==='string' && s.length<=320 && /^\d+(\.\d+)?$/.test(s),'Use a nonnegative plain decimal string');
  return [BigInt(s.replace('.','')),10n**BigInt(s.split('.')[1]?.length??0)];
}
export function limits(tolerance,scale='1') {
  const [t,d]=decimal(tolerance), [s,p]=decimal(scale);
  requireThat(s>0n,'Scale must be positive');
  return {numerator:t*s,denominator:d*p,scale:s,scaleDen:p};
}
export function reference(a,b) {
  requireThat(Array.isArray(a) && a.length && a.length<=65536 && (b===undefined || (Array.isArray(b)&&b.length===a.length)), 'Expected equal length vectors of 1..65536 values');
  const products=Array.from(a,(x,i)=>coefficient(x)*(b===undefined ? U : coefficient(b[i])));
  return {products,exact:products.reduce((x,y)=>x+y,0n)};
}
export function compare(z,exact,limit) {
  const delta=abs(z-exact);
  return {
    passed:delta*limit.denominator<=DEN*limit.numerator,
    actual:Number(z)*2**-298, absoluteError:Number(delta)*2**-298,
    normalizedError:approx(delta*limit.scaleDen,DEN*limit.scale),
    errorUnits:String(delta)
  };
}
// Diagnostic approximations only. A null estimate is out of display range.
function approx(n,d) {
  if (!n) return 0;
  const a=Math.max(0,n.toString(2).length-53), b=Math.max(0,d.toString(2).length-53);
  const v=Number(n>>BigInt(a))/Number(d>>BigInt(b))*2**(a-b);
  return Number.isFinite(v)&&v>0 ? v : null;
}
export function observed(x) {
  requireThat(typeof x==='number' && x===Math.fround(x) && Number.isFinite(x),'Supply a finite binary32 result without decimal truncation');
  return coefficient(x)*U;
}
export function leafCount(tree,depth=0) {
  requireThat(depth<=64,'Tree depth exceeds 64');
  if (Number.isSafeInteger(tree) && tree>=1 && tree<=65536) return tree;
  requireThat(Array.isArray(tree)&&tree.length===2,'A tree is a positive block length or two children');
  return leafCount(tree[0],depth+1)+leafCount(tree[1],depth+1);
}
export function evaluate(products,tree,mode='fused') {
  requireThat(leafCount(tree)===products.length,'Tree does not consume every term exactly once');
  requireThat(['fused','separate'].includes(mode),'Choose fused or separate rounding');
  let i=0;
  function visit(t) {
    if (Array.isArray(t)) return round32(visit(t[0])+visit(t[1]));
    let acc=0n;
    for(let j=0;j<t;j++){
      const v=products[i++];
      acc=round32(acc+(mode==='fused'?v:round32(v)));
    }
    return acc;
  }
  return visit(tree);
}
