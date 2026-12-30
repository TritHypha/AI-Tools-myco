// Stage a standalone candidate in a new directory. Never publish or install it here.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const files=['LICENSE','NOTICE','myco-hub/core.mjs','myco-hub/test/space.test.mjs',
  ...['cli.mjs','index.mjs','history.mjs','storage.mjs','release.mjs','report.mjs','zipcheck.py','README.md'].map(f=>'myco-space/'+f)];
const target=path.resolve(process.argv[2]);
fs.mkdirSync(target);
for(const file of files){
  const out=path.join(target,file);
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.copyFileSync(path.join(root,file),out,fs.constants.COPYFILE_EXCL);
}
const candidate={name:pkg.name,version:pkg.version,license:pkg.license,private:true,type:'module',engines:pkg.engines,
  bin:{'myco-space':pkg.bin['myco-space']},exports:{'./space':pkg.exports['./space']},scripts:{'test:space':pkg.scripts['test:space']}};
fs.writeFileSync(path.join(target,'package.json'),JSON.stringify(candidate,null,2)+'\n',{flag:'wx'});
console.log(files.length+' allowlisted files plus package.json');
