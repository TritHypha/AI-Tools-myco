#!/usr/bin/env node
import {equationCLI} from '../myco-hub/equation-cli.mjs';
import {solve} from './index.mjs';

equationCLI('inverse',solve,r=>{
  const value=r.expression.length<=120?r.expression:'see the full result in the private report';
  return r.id+' · '+r.unknown+' = '+value+(r.bounds?' (strict bounds saved)':'');
});
