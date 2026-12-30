import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {check} from '../myco-hub/core.mjs';

export function python(mode,request){
  const file=fileURLToPath(new URL('engine.py',import.meta.url));
  const r=spawnSync(process.env.MYCO_MATH_PYTHON||'python',['-I','-B',file,mode],{
    input:JSON.stringify(request),encoding:'utf8',timeout:30000,maxBuffer:2000000,windowsHide:true,
    env:{...process.env,PYTHONUTF8:'1'}});
  check(!r.error&&r.status===0,r.error?.message||r.stderr?.trim()||'Python check failed');
  return JSON.parse(r.stdout);
}

const prelude=`abbrev Q := Int × Int
def plusQ (x y : Q) : Q := (x.1*y.2+y.1*x.2,x.2*y.2)
def minusQ (x y : Q) : Q := (x.1*y.2-y.1*x.2,x.2*y.2)
def timesQ (x y : Q) : Q := (x.1*y.1,x.2*y.2)
def overQ (x y : Q) : Q := (x.1*y.2,x.2*y.1)
def powQ (x : Q) (n : Nat) : Q := (x.1^n,x.2^n)
def factQ : Nat → Int
  | 0 => 1
  | n+1 => (n+1 : Nat) * factQ n
def eqQ (x y : Q) : Bool := x.2 != 0 && y.2 != 0 && x.1*y.2 == y.1*x.2
`;
function literal(s){
  check(typeof s==='string'&&/^-?\d+(?:\/\d+|\.\d+)?$/.test(s),'Invalid Lean literal');
  const [v,d]=s.split('/');
  const scale=v.split('.')[1]?.length??0;
  return '('+BigInt(v.replace('.',''))+', '+(d?BigInt(d):10n**BigInt(scale))+')';
}
function fold(op,xs){return xs.reduce((a,b)=>'('+op+' '+a+' '+b+')');}
function determinant(rows){
  check(rows.length<=4,'Lean determinant support is limited to order four');
  if(rows.length===1)return rows[0][0];
  return rows[0].map((x,i)=>'(timesQ '+x+' '+determinant(rows.slice(1).map(row=>row.filter((_,j)=>i!==j)))+')')
    .reduce((a,b,i)=>'('+(i%2?'minusQ':'plusQ')+' '+a+' '+b+')');
}
// Only generated identifiers, checked integers and fixed operators enter Lean.
export function certificate(record,result){
  let text=prelude;
  const refs=new Map(Object.entries(record.variables??{}).map(([k,x])=>[k,literal(x)]));
  const arg=x=>x.startsWith('$')?refs.get(x.slice(1)):literal(x);
  const ops={product:'timesQ',sum:'plusQ',difference:'minusQ',divide:'overQ'};
  for(const [i,step] of record.steps.entries()){
    const {op,args}=step;
    let expression;
    if(op==='det')expression=determinant(args.map(row=>row.map(arg)));
    else if(op==='power'||op==='factorial'){
      const exponent=args.at(-1);
      check(/^\d+$/.test(exponent),'Lean needs a literal natural exponent or factorial argument');
      const n=BigInt(exponent);
      expression=op==='power'?'powQ '+arg(args[0])+' '+n:'(factQ '+n+', 1)';
    }else{
      check(Object.hasOwn(ops,op),'Unknown Lean operation');
      expression=fold(ops[op],args.map(arg));
    }
    const name='step'+i;
    refs.set(step.name,name);
    const row=result.steps[i];
    text+='def '+name+' : Q := '+expression+'\n';
    text+='example : eqQ '+name+' '+literal(row.actual)+' = true := by decide +kernel\n';
    text+='example : eqQ '+name+' '+literal(step.expected)+' = '+(row.matched?'true':'false')+' := by decide +kernel\n';
  }
  return text;
}
export function lean(source){
  const r=spawnSync(process.env.MYCO_MATH_LEAN||'lean',['--stdin'],{input:source,encoding:'utf8',
    timeout:30000,windowsHide:true,maxBuffer:1000000});
  check(!r.error&&r.status===0,r.error?.message||(r.stdout+r.stderr).slice(0,700)||'Lean check failed');
  return {verified:true,checks:source.split('example :').length-1,scope:'generated closed rational equalities and inequalities'};
}
