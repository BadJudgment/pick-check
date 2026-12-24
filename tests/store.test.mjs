import test from 'node:test'; import assert from 'node:assert/strict';
import * as s from '../src/store.js';
const wed=new Date(2026,11,23,12),sun=new Date(2026,11,27,23,59),mon=new Date(2026,11,28,0,1);
const E=(stake,d,x={})=>({id:String(stake),stake,placed:d.toISOString(),picks:[],returned:null,...x});
test('week starts Monday, local time',()=>{assert.equal(s.weekStart(sun).getDate(),21);assert.equal(s.weekStart(mon).getDate(),28)});
test('spend resets Monday and void entries are not counted',()=>{
  const d={...s.blank(),entries:[E(20,wed),E(5,wed,{result:'void'})]};
  assert.equal(s.spentThisWeek(d,sun),20);assert.equal(s.spentThisWeek(d,mon),0)});
test('limit: first set and lowering now, raising or clearing next Monday',()=>{
  let d=s.setLimit(s.blank(),50,wed);assert.equal(s.activeLimit(d,wed),50);
  d=s.setLimit(d,100,wed);assert.equal(s.activeLimit(d,sun),50);assert.equal(s.activeLimit(d,mon),100);
  let c=s.setLimit(s.setLimit(s.blank(),50,wed),null,wed);assert.equal(s.activeLimit(c,sun),50);assert.equal(s.activeLimit(c,mon),null);
  d=s.setLimit(d,30,wed);assert.equal(s.activeLimit(d,wed),30);assert.equal(s.activeLimit(d,mon),30)});
test('a pending raise that has started can be lowered',()=>{
  let d=s.setLimit(s.setLimit(s.blank(),50,wed),100,wed);d=s.setLimit(d,80,mon);assert.equal(s.activeLimit(d,mon),80)});
test('over-limit stakes are blocked, exact is fine',()=>{
  const d={...s.setLimit(s.blank(),50,wed),entries:[E(30,wed)]};
  assert.equal(s.canStake(d,20,wed),true);assert.equal(s.canStake(d,20.01,wed),false);assert.equal(s.canStake(d,0,wed),false);assert.equal(s.canStake(s.blank(),500,wed),true)});
test('record compares predicted with actual and skips voids',()=>{
  const p=(win,result,app='PrizePicks')=>({win,result,app,type:'Goblin'});
  const d={...s.blank(),entries:[E(10,wed,{result:'done',returned:20,promo:true,picks:[p(.8,'hit'),p(.6,'miss')]}),E(10,wed,{result:'void',returned:10,picks:[p(.9,'void')]}),E(7,wed)]};
  const r=s.record(d);assert.equal(r.profit,10);assert.equal(r.staked,10);assert.equal(r.all.n,2);assert.equal(r.all.actual,.5);assert.ok(Math.abs(r.all.predicted-.7)<1e-9);assert.equal(r.groups.find(g=>g.name==='Promo entries').n,2)});
test('export leaves out the key; bad imports are refused; import keeps the key',()=>{
  const d={...s.blank(),key:'SECRET',entries:[E(5,wed)]},j=s.exportData(d);assert.ok(!j.includes('SECRET'));
  const back=s.importData({...s.blank(),key:'K'},j);assert.equal(back.key,'K');assert.equal(back.entries.length,1);
  assert.throws(()=>s.importData(d,'{}'));assert.throws(()=>s.importData(d,'nope'))});
test('an import cannot loosen this week’s limit',()=>{
  const loose=s.exportData(s.blank());const d=s.importData(s.setLimit(s.blank(),50,wed),loose,wed);
  assert.equal(s.activeLimit(d,wed),50)});
const hp=(text,game,win,result,app='PrizePicks')=>({text,game,win,result,app,type:'Goblin'});
const hist={...s.blank(),entries:[
  E(10,wed,{result:'done',returned:22,picks:[hp('Marvin Harrison Jr. over 39.5 receiving','Arizona Cardinals at Dallas Cowboys',.8,'hit'),hp('Al Back over 50.5 rushing yards','New York Jets at Buffalo Bills',.7,'hit')]}),
  E(5,wed,{result:'done',returned:0,picks:[hp('Al Back over 60.5 rushing yards','New York Jets at Miami Dolphins',.6,'miss')]}),
  E(7,wed,{picks:[hp('Al Back over 1.5 receptions','New York Jets at Miami Dolphins',.6,null)]})]};
test('history search by player counts only their picks but the whole entry payout',()=>{
  const r=s.record(hist,'al back');assert.equal(r.entries.length,2);assert.equal(r.all.n,2);assert.equal(r.all.actual,.5);assert.equal(r.staked,15);assert.equal(r.returned,22);assert.equal(r.profit,7)});
test('history search by team matches either side of the game',()=>{
  assert.equal(s.record(hist,'COWBOYS').all.n,1);assert.equal(s.record(hist,'jets dolphins').entries.length,1);assert.equal(s.record(hist,'packers').entries.length,0)});
test('history search handles suffixes, spaces and old picks with no game',()=>{
  assert.equal(s.record(hist,' harrison jr. ').all.n,1);assert.equal(s.record(hist,'  ').entries.length,2);
  assert.equal(s.record({...s.blank(),entries:[E(1,wed,{result:'done',returned:0,picks:[{text:'Old pick',win:.6,result:'miss'}]})]},'old').all.n,1)});
