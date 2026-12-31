#!/usr/bin/env node
import {equationCLI} from '../myco-hub/equation-cli.mjs';
import {identify} from './index.mjs';

equationCLI('identifiability',identify,r=>
  r.id+' · Free directions: '+r.free+' · Inferred: '+(r.inferred.join(', ')||'none')+
  ' · Ambiguous: '+(r.ambiguous.join(', ')||'none'));
