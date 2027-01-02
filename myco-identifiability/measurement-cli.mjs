#!/usr/bin/env node
import {equationCLI} from '../myco-hub/equation-cli.mjs';
import {planMeasurements} from './measurement-plan.mjs';

equationCLI('measurement-plan',planMeasurements,row=>{
  const plan=row.minimum?'cost '+row.minimum.cost+' ['+row.minimum.examples[0].join(', ')+']':'none';
  return row.id+' · guaranteed pairs '+row.guaranteed+'/'+row.compared+' · unresolved '+row.unresolved+
    ' · minimum for guaranteed pairs '+plan+' · observation '+(row.observation?.state??'not supplied');
});
