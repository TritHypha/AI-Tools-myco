/** Candidate discovery only. No evaluation or equivalence claims. */
import {digest} from '../myco-hub/core.mjs';

// A deliberately limited lexer for one-line arithmetic in C-like files and Python.
// Preserve argument order, function names, literals, and repeated variable slots.
export function occurrences(text,file){
  const python=/\.py$/i.test(file);
  const clean=text.replace(python
    ? /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*/g
    : /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60/g,
    s=>s.replace(/[^\n]/g,' '));
  const found=[];
  clean.split(/\r?\n/).forEach((line,i)=>{
    if(line.length>8192||/^\s*#/.test(line))return;
    // Exclude complete loop headers, retaining a same-line loop body.
    // If a header spans lines, reject incomplete assignments below.
    const body=line.replace(/\bfor\s*\([^;{}]*;[^;{}]*;[^;{}]*?\)\s*(?=\{|[a-z_$]|$)/gi,' ');
    for(const fragment of body.split(';')){
      const m=fragment.match(/(?:\breturn\s+|(?<![=!<>])([+*/%-]?=)(?!=))\s*(.+)$/);
      if(!m)continue;
      const rhs=m[2].trim();
      if(!/[+*/%-]|\w+\s*\(/.test(rhs)&&!(m[1]?.length===2))continue;
      if(/[{}]/.test(rhs))continue;
      let depth=0,balanced=true;
      for(const ch of rhs){
        if(ch==='(')depth++;
        if(ch===')'&&--depth<0){balanced=false;break;}
      }
      if(!balanced||depth)continue;
      const tokens=rhs.match(/0x[\da-f]+(?:\.[\da-f]+)?(?:p[+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?[flu]*|[a-z_$][\w$]*|\*\*|<<|>>|\S/gi)??[];
      const slots=new Map();
      const template=tokens.map((t,j)=>{
        if(!/^[a-z_$]/i.test(t)||tokens[j+1]==='('||tokens[j-1]==='.')return t;
        if(!slots.has(t))slots.set(t,'@'+slots.size);
        return slots.get(t);
      });
      const op=m[1]??'return';
      found.push({file,line:i+1,expression:rhs,operator:op,
        syntaxHash:digest(['syntax-v1',op,tokens]),patternHash:digest(['slots-v1',op,template])});
    }
  });
  return found;
}
