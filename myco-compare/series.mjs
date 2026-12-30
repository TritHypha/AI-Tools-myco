import {check,label,list,hash} from '../myco-hub/core.mjs';
export function series(items,w){
  const seen=new Set();
  let last;
  return list(items).map(({version,file})=>{
    check(!seen.has(label(version)),'Duplicate version');
    seen.add(version);
    const bytes=w.read(file), sha256=hash(bytes);
    const row={version,file,sha256,bytes:bytes.length};
    if(last){
      row.previous=last.version;
      row.byteDelta=row.bytes-last.bytes;
      row.sameBytes=sha256===last.sha256;
    }
    last=row;
    return row;
  });
}
