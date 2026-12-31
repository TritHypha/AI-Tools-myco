import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from './index.mjs';
const cfg={profile:'exposition',terms:[{term:'pressure',definition:'force per unit area',alternatives:['loading']}],symbols:['Δ'],ambiguous:['reasonable amount']};
test('first use, delayed explanation, alternative and symbol',()=>{
  const r=inspect('Pressure affects the valve.\nPressure is force per unit area.\nUse a reasonable amount of loading Δ.',cfg);
  assert.deepEqual(r.issues.map(i=>i.rule),['definition','late-definition','terminology','ambiguous','symbol']);
  assert.equal(r.issues.at(-1).line,3);
});
test('ignore code, respect expansions and custom vocabulary',()=>{
  const text='Carbon Capture System (CCS) uses pressure, the force per unit area.\n~~~\nABC Δ\n~~~\n[CCS](https://x/XYZ) and Δ';
  assert.deepEqual(inspect(text,{...cfg,known:['Δ']}).issues,[]);
  assert.equal(inspect('ABC runs.',cfg).issues[0].rule,'abbreviation');
  assert.equal(inspect('~~~\nABC',cfg).issues.at(-1).rule,'markup');
});
test('profiles change instruction and sentence rules',()=>{
  const text='Open the valve and then '+('slowly '.repeat(17))+'close it.';
  assert.equal(inspect(text,{profile:'technical'}).issues.length,0);
  assert.deepEqual(inspect(text,{profile:'procedure'}).issues.map(i=>i.rule),['length','steps']);
  assert.deepEqual(inspect('Use DᵀHD.',{profile:'technical'}).issues,[]);
  assert.equal(inspect('',cfg).issues[0].rule,'coverage');
  assert.throws(()=>inspect(text,{profile:'invalid'}));
});
