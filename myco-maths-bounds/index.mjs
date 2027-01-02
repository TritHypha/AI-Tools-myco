import {id,check} from '../myco-hub/core.mjs';
import {rat,parse,schema,cmp,mul,div,add,sub,text} from '../myco-numerics/exact.mjs';

const zero=rat(0n),one=rat(1n);
function numeric(s,minimum=-1){
  check(typeof s==='string' && s.length<=64,'Use exact number strings up to 64 characters');
  const x=parse(s);
  check(cmp(x,zero)>=minimum,minimum===1?'Expected positive input':'Expected nonnegative input');
  return x;
}
function rows(a,fields,min=1,max=64){
  check(Array.isArray(a)&&a.length>=min&&a.length<=max,'Expected '+min+' to '+max+' entries');
  const used=new Set();
  return Array.from(a,x=>{
    schema(x,['id',...fields]);
    const name=id(x.id);
    check(!used.has(name),'Duplicate ID '+name);
    used.add(name);
    return x;
  });
}

export function robustness(input){
  schema(input,['id','margin','terms']);
  const margin=numeric(input.margin);
  let spent=zero;
  const items=rows(input.terms,['gain','radius']).map(row=>{
    const gain=numeric(row.gain,0),radius=numeric(row.radius,0);
    const cost=mul(gain,radius);
    spent=add(spent,cost);
    return {id:row.id,cost,gain};
  });
  const remaining=sub(margin,spent);
  const terms=items.sort((a,b)=>cmp(b.cost,a.cost)).map(({id,cost,gain})=>{
    const room=add(remaining,cost);
    return {id,cost:text(cost),limit:!gain[0]||room[0]<=0n?null:text(div(room,gain)),
      state:room[0]<=0n?'no-room':!gain[0]?'zero-gain':'strict-limit'};
  });
  return {id:id(input.id),state:remaining[0]>0n?'protected':remaining[0]===0n?'boundary':'unresolved',
    spent:text(spent),remaining:text(remaining),terms};
}

export function concentration(input){
  schema(input,['id','samples']);
  let weight=zero,second=zero,fourth=zero,peak=zero,peaks=[];
  for(const row of rows(input.samples,['weight','value'],1,4096)){
    const w=numeric(row.weight,1),x=numeric(row.value),sq=mul(x,x);
    weight=add(weight,w);
    second=add(second,mul(w,sq));
    fourth=add(fourth,mul(w,mul(sq,sq)));
    if(cmp(sq,peak)>0){peak=sq;peaks=[];}
    if(!cmp(sq,peak))peaks.push(row.id);
  }
  const mean=div(second,weight);
  return {id:id(input.id),state:second[0]?'measured':'zero',weight:text(weight),sumSquares:text(second),
    meanSquare:text(mean),peakSquare:text(peak),peaks,
    peakRatio:second[0]?text(div(peak,mean)):null,
    effectiveFraction:second[0]?text(div(mul(second,second),mul(weight,fourth))):null};
}

export function scaling(input){
  schema(input,['id','power','rows']);
  const {power}=input;
  check(Number.isInteger(power)&&Math.abs(power)<=8,'Use an integer power from -8 to 8');
  let low,high;
  const normalized=rows(input.rows,['factor','range'],2,256).map(row=>{
    const factor=numeric(row.factor,1);
    check(Array.isArray(row.range)&&row.range.length===2,'Expected two endpoints');
    const [a,b]=Array.from(row.range,s=>numeric(s));
    check(cmp(a,b)<=0,'Reversed interval');
    let scale=one;
    for(let i=0;i<Math.abs(power);i++)scale=mul(scale,factor);
    if(power<0)scale=div(one,scale);
    const l=div(a,scale),h=div(b,scale);
    if(!low||cmp(l,low.v)>0)low={v:l,id:row.id};
    if(!high||cmp(h,high.v)<0)high={v:h,id:row.id};
    return {id:row.id,range:[text(l),text(h)]};
  });
  const compatible=cmp(low.v,high.v)<=0;
  return {id:id(input.id),state:compatible?'compatible':'incompatible',power,normalized,
    common:compatible?[text(low.v),text(high.v)]:null,limitingRows:[low.id,high.id]};
}
