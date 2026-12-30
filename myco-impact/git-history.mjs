import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {workspace,check,id} from '../myco-hub/core.mjs';

// Explicit trusted CLI action only. Never executed from a project record.
export function history(folder,alias){
  const w=workspace(folder);
  id(alias);
  const git=(...args)=>execFileSync('git',['--no-optional-locks','-C',w.root,...args],
    {encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  check(realpathSync(git('rev-parse','--show-toplevel').trim())===w.root,'Select the Git project root');
  const head=git('rev-parse','--verify','HEAD').trim();
  const changes=[];
  const rows=git('log','--no-show-signature','--no-merges','-100','--format=%H %ct',head,'--').trim();
  for(const row of rows.split('\n').filter(Boolean)){
    const [commit,time]=row.split(' ');
    check(/^[0-9a-f]{40,64}$/.test(commit),'Invalid commit');
    const paths=git('diff-tree','--root','--no-commit-id','--name-only','--no-ext-diff','--no-renames','-r','-z',commit,'--');
    const files=paths.split('\0').filter(x=>x&&!x.split('/').some(p=>p.startsWith('.')));
    if(files.length)changes.push({commit,time:Number(time),files});
  }
  check(changes.length,'No usable changes');
  const asOf=Math.floor(Date.now()/1000);
  check(!changes.some(c=>c.time>asOf),'History includes future timestamps');
  const file='.myco-records/history/'+alias+'.json';
  w.save('.myco-records/history',alias+'.json',{head,asOf,halfLifeDays:30,changes},true);
  return {file,head,commits:changes.length};
}
