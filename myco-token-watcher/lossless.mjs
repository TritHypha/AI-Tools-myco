import {check,hash} from '../myco-hub/core.mjs';
import {parse,text,rat} from '../myco-numerics/exact.mjs';

// Parse the original UTF-8 stream. Keys are compared after JSON escape decoding.
// Ordinary JSON.parse cannot recover the numeric spelling or repeated names.
export function literal(bytes,pointer,{sha256,asRational=false}={}){
  check(Buffer.isBuffer(bytes)&&bytes.length<=32*1024*1024,'Expected at most 32 MiB');
  const identity=hash(bytes);
  check(!sha256||sha256===identity,'Changed source');
  check(typeof pointer==='string'&&pointer.length<=512&&(!pointer||pointer.startsWith('/'))&&!/~(?![01])/.test(pointer),'Expected JSON pointer');
  const keys=pointer.split('/').slice(1).map(x=>x.replaceAll('~1','/').replaceAll('~0','~'));
  const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  let i=s.startsWith('\uFEFF')?1:0,nodes=0,duplicates=0,ambiguous=false;
  const found=[],examples=[];
  const ws=()=>{while(i<s.length&&' \t\r\n'.includes(s[i]))i++};
  function string(){
    check(s[i++]==='"','Expected JSON string');
    const start=i-1;
    while(i<s.length){
      const c=s[i++];
      if(c==='"')return JSON.parse(s.slice(start,i));
      if(c==='\\')i++;
    }
    throw Error('Unterminated JSON string');
  }
  const number=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?/y;
  function visit(depth,selected){
    check(depth<=96&&++nodes<=1000000,'JSON depth or node limit');
    ws();
    const start=i,c=s[i];
    let kind='other',value;
    if(c==='{'||c==='['){
      const obj=c==='{',end=obj?'}':']',seen=new Set();
      i++;ws();
      let j=0;
      while(s[i]!==end){
        if(j){check(s[i++ ]===',','Expected separator');ws()}
        const k=obj?string():String(j);
        if(obj){
          ws();check(s[i++]===':','Expected colon');
          if(seen.has(k)){
            duplicates++;
            if(examples.length<8)examples.push({key:k.slice(0,80),depth});
            if(selected&&keys[depth]===k)ambiguous=true;
          }
          seen.add(k);
        }
        visit(depth+1,selected&&keys[depth]===k);
        j++;ws();
      }
      i++;
    }else if(c==='"'){
      value=string();kind='string';
    }else if(s.startsWith('true',i)||s.startsWith('null',i))i+=4;
    else if(s.startsWith('false',i))i+=5;
    else{
      number.lastIndex=i;
      const m=number.exec(s);
      check(m,'Expected JSON value');
      i=number.lastIndex;kind='number';value=m[0];
    }
    if(selected&&depth===keys.length&&found.length<2)found.push({start,end:i,value,kind});
  }
  visit(0,true);ws();check(i===s.length,'Trailing input');
  const report={sha256:identity,pointer,duplicates,examples};
  if(ambiguous||found.length!==1)return {...report,state:'review',reason:ambiguous?'duplicate selector':'missing selector'};
  const hit=found[0];
  if(!['number','string'].includes(hit.kind))return {...report,state:'review',reason:'expected literal'};
  const start=Buffer.byteLength(s.slice(0,hit.start));
  const raw=s.slice(hit.start,hit.end);
  check(Buffer.byteLength(raw)<=4096,'Literal exceeds 4096 bytes');
  const end=start+Buffer.byteLength(raw);
  const result={...report,state:'checked',kind:hit.kind,start,end,raw,value:hit.value};
  if(asRational){
    const [m,e='0']=hit.value.split(/e/i);
    check(!(m.includes('/')&&/e/i.test(hit.value)),'Ambiguous exponent after fraction');
    check(/^[+-]?\d{1,4}$/.test(e)&&Math.abs(Number(e))<=480&&hit.value.split(/e/i).length<=2,'Unsupported exponent');
    const [a,b]=parse(m),factor=10n**BigInt(Math.abs(Number(e)));
    const num=Number(e)<0?[a,b*factor]:[a*factor,b];
    result.rational=text(rat(...num));
  }
  return result;
}

export function fieldsExact(cfg,read){
  check(/^[a-f0-9]{64}$/.test(cfg.sha256),'Pin the source');
  const result=literal(read(cfg.file),cfg.pointer,cfg);
  return {...result,summary:{selection:result.state,duplicates:result.duplicates}};
}
