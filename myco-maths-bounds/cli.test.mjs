import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {hash} from '../myco-hub/core.mjs';

const fixtures={
  robustness:[{id:'total',margin:'1',terms:[{id:'x',gain:'2',radius:'0.6'}]},'unresolved'],
  concentration:[{id:'peak',samples:[{id:'x',weight:'1',value:'-1'}]},'measured'],
  scaling:[{id:'time',power:-1,rows:[{id:'x',factor:'1',range:['1','1']},
    {id:'y',factor:'2',range:['2','2']}]},'incompatible']
};
for(const [name,[r,state]] of Object.entries(fixtures)){
  test(name+' CLI binds inputs and leaves the receipt intact on malformed data',t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maths-bounds-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const kind='maths-'+name, src=path.join(dir,'.myco-records');
    fs.mkdirSync(src);
    const file=path.join(src,kind+'.json'),out=path.join(dir,'.myco-hub',kind,'latest.json');
    const cli=fileURLToPath(new URL(name+'.mjs',import.meta.url));
    const invoke=()=>spawnSync(process.execPath,[cli,dir,'--json'],{encoding:'utf8'});
    const data=JSON.stringify({schema:1,records:[r]});
    fs.writeFileSync(file,data);
    const ok=invoke();
    assert.equal(ok.status,0,ok.stderr);
    const receipt=fs.readFileSync(out,'utf8'),report=JSON.parse(receipt);
    assert.deepEqual(report,JSON.parse(ok.stdout));
    assert.equal(report.inputs[0].sha256,hash(data));
    assert.equal(report.results[0].state,state);
    assert.equal(report.sources[name+'.mjs'],hash(fs.readFileSync(cli)));
    fs.writeFileSync(file,data.replace('"schema":1','"schema":2,"schema":1'));
    assert.equal(invoke().status,2);
    assert.equal(fs.readFileSync(out,'utf8'),receipt);
  });
}
