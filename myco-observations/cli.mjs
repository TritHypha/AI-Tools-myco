import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {observationDrift,observationMap} from './index.mjs';

function inside(root,file) {
  const rel=path.relative(root,file);
  if(!rel || rel==='..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel))
    throw new Error('Expected a project-local path');
  return file;
}

export function cli(mode) {
  try {
    const args=process.argv.slice(2);
    const usage='myco-observation-'+mode+' PROJECT [--input project-relative.json] [--json]';
    if(args.length===1 && args[0]==='--help') {console.log(usage);return;}
    if(!args.length || args[0].startsWith('--')) throw new Error(usage);
    const root=fs.realpathSync(args.shift());
    let input='.myco-records/observations.json',json=false;
    while(args.length){
      const key=args.shift();
      if(key==='--json') json=true;
      else if(key==='--input' && args.length) input=args.shift();
      else throw new Error(usage);
    }
    if(path.isAbsolute(input)) throw new Error('Expected project-relative input');
    const src=inside(root,fs.realpathSync(inside(root,path.resolve(root,input))));
    const blob=fs.readFileSync(src);
    const data=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(blob));
    const results=mode==='map'?observationMap(data):observationDrift(data);
    let dir=root;
    for(const name of ['.myco-hub','observations']){
      dir=path.join(dir,name);
      if(!fs.existsSync(dir)) fs.mkdirSync(dir);
      dir=inside(root,fs.realpathSync(dir));
    }
    const file=path.join(dir,mode+'.json');
    if(file.toLowerCase()===src.toLowerCase()) throw new Error('Refusing to overwrite input');
    const report={schema:1,mode,input:path.relative(root,src),
      sha256:createHash('sha256').update(blob).digest('hex'),results};
    const tmp=file+'.'+randomUUID()+'.tmp';
    try {
      fs.writeFileSync(tmp,JSON.stringify(report)+'\n',{flag:'wx'});
      fs.renameSync(tmp,file);
    } finally { if(fs.existsSync(tmp)) fs.unlinkSync(tmp); }
    console.log(json?JSON.stringify(report):mode+' · '+results.length+' results · '+file);
  } catch(e) {
    console.error(e.message);
    process.exitCode=1;
  }
}
