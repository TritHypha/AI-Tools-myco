import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {workspace} from '../myco-hub/core.mjs';

// Treat user-controlled Markdown as plain text within indented code blocks.
const line=x=>'    '+String(x).replace(/[\r\n\u0000-\u001f]/g,' ');
export function editorNotes(folder,r){
  const w=workspace(folder);
  const rows=['# Reader review','',r.generated+' · '+r.profile,'',
    'These are editorial prompts. Check the source before you change the text. A link only identifies a source. It cannot validate the claim.',''];
  for(const d of r.documents){
    rows.push('## Document','',line(d.file),'');
    const issues=r.issues.filter(x=>x.file===d.file);
    if(!issues.length)rows.push('No configured language flags.','');
    for(const i of issues)rows.push(line('Line '+i.line+' · '+i.rule),line(i.message),'');
    const linked=r.bindings.filter(b=>b.file===d.file);
    if(linked.length)rows.push('### Source checks','');
    for(const b of linked)rows.push(line([b.term,b.id,b.state,b.access,b.locator,b.citedAt?'line '+b.citedAt:''].filter(Boolean).join(' | ')));
    rows.push('','Ask a reader to explain the key term, repeat the calculation or action, and name a limitation. Record the first response before giving hints.','');
  }
  const target=w.local('.myco-hub/language/editor.md');
  const tmp=target+'.'+randomUUID();
  fs.writeFileSync(tmp,rows.join('\n'),{flag:'wx'});
  fs.renameSync(tmp,target);
}
