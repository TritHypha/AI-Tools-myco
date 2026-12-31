#!/usr/bin/env node
import {domain} from './index.mjs';
const [dir,...extra]=process.argv.slice(2);
try{
  if(dir==='--help')console.log('myco-maths-domain-photonics PROJECT | --example');
  else if(dir==='--example')console.log(JSON.stringify({schema:1,cases:[
    {id:'field',kind:'analogue',amplitude:-.5,reference:1},
    {id:'gain',kind:'digital',value:.008,gain:10,step:.1,limit:2},
    {id:'one',kind:'photon-number',probabilities:[0,1]}]},null,2));
  else{
    if(!dir||extra.length||dir.startsWith('-'))throw Error('Expected one project path');
    console.log(JSON.stringify(domain(dir)));
  }
}catch(e){console.error(e.message);process.exitCode=2}
