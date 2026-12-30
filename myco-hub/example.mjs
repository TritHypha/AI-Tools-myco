import {init,load,records} from './hub.mjs';
import {workspace,hash} from './core.mjs';
import fs from 'node:fs';

export function example(folder){
  const w=workspace(folder);
  if(fs.readdirSync(w.root).length) throw Error('Example needs an empty directory');
  init(folder);
  const text='Example reading\nUnit: millimetres\n';
  fs.writeFileSync(w.local('reference.txt'),text,{flag:'wx'});
  fs.writeFileSync(w.local('draft.txt'),text.replace('millimetres','metres'),{flag:'wx'});
  const config={schema:1,name:'Measurement review · synthetic example',records:[
    {tool:'evidence',id:'unit',title:'Reference unit',file:'reference.txt',sha256:hash(text),anchor:'Unit: millimetres'},
    {tool:'memory',id:'choice',title:'Retain the unit label',decision:'Include units',why:'Avoid conversion errors',reopen:'Specification changes',evidence:['unit']},
    {tool:'compare',id:'diff',title:'Draft against reference',left:'reference.txt',right:'draft.txt'},
    {tool:'numerics',id:'reading',title:'Reading near tolerance',actual:'1.0001',expected:'1',tolerance:'0.0001'},
    {tool:'mutation',id:'wrong',title:'Reject an out-of-range reading',target:'reading',trials:[{field:'actual',value:'1.0002',expected:'outside tolerance'}]},
    {tool:'lab',id:'timing',title:'Paired measurement costs',unit:'ms',pairs:[
      {case:'sample',order:'AB',a:10,b:8,valid:true,sameOutput:true},
      {case:'sample',order:'BA',a:11,b:9,valid:true,sameOutput:true}]},
    {tool:'impact',id:'scope',title:'Unit parser dependants',changed:['parser'],edges:[['render','parser'],['format-test','render']],tests:['format-test']},
    {tool:'research',id:'plan',title:'Prioritise follow-up checks',questions:[
      {question:'Can unit labels disappear?',test:'Drop one label',impact:5,uncertainty:4,cost:1},
      {question:'Does caching help?',test:'Repeat under cold and warm conditions',impact:2,uncertainty:3,cost:3}]},
    {tool:'context',id:'brief',title:'Next session',objective:'Review measurement units',include:['unit','choice','diff','wrong'],next:'Resolve the draft difference'}
  ]};
  w.save(records,'project.json',config);
  load(folder).pin('unit','first');
  config.records.push({tool:'replay',id:'repeat',title:'Recheck the reference',pin:'first'});
  config.records.push({tool:'math',id:'exact',title:'Exact unit conversion',steps:[
    {name:'minutes',op:'product',args:['3/2','60'],expected:'90'},
    {name:'seconds',op:'product',args:['$minutes','60'],expected:'5400'}]});
  w.save(records,'project.json',config);
  return load(folder).report(true);
}
