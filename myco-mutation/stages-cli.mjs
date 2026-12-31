#!/usr/bin/env node
import {equationCLI} from '../myco-hub/equation-cli.mjs';
import {mutateStages} from './stages.mjs';

equationCLI('mutation-stages',mutateStages,r=>
  r.id+' · '+r.stages+' stages · '+r.tests+' trials · '+
  Object.entries(r.summary).map(([key,count])=>key+' '+count).join(' · '));
