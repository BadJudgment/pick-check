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
const id1='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002';
test('entries from someone else are cleaned before use',()=>{
  const c=s.cleanEntry({id:'"><img>',stake:'10',placed:wed.toISOString(),table:[0,'x',3],result:'evil',returned:'5',picks:[{text:{},win:9,result:'<b>'},{text:'ok',win:.7,result:'hit'}]});
  assert.match(c.id,/^[0-9a-f-]{36}$/);assert.equal(c.stake,10);assert.deepEqual(c.table,[0,0,3]);assert.equal(c.result,null);assert.equal(c.picks[0].result,null);assert.equal(c.picks[0].win,null);assert.equal(c.picks[1].result,'hit');
  assert.equal(s.cleanEntry({stake:-1,placed:wed.toISOString(),picks:[]}),null);assert.equal(s.cleanEntry(null),null)});
test('a finished entry with an unmarked pick goes back to waiting',()=>assert.equal(s.cleanEntry({id:id1,stake:1,placed:wed.toISOString(),result:'done',returned:0,picks:[{text:'a'}]}).result,null));
test('merge keeps unsent changes and splits mine from theirs',()=>{
  const row=(u,id,stake)=>({user_id:u,data:E(stake,wed,{id})});
  let d=s.touch({...s.blank(),entries:[E(9,wed,{id:id1})]},id1);
  let m=s.merge(d,[row('me',id1,5),row('me',id2,6),row('bud',id2.replace(/2$/,'3'),7)],{limit:40},'me');
  assert.equal(m.data.entries.find(e=>e.id===id1).stake,9);assert.equal(m.data.entries.length,2);assert.equal(m.others.length,1);assert.equal(m.others[0].uid,'bud');assert.equal(m.data.limit,40);
  m=s.merge({...d,dirty:[],gone:[id2],settingsDirty:true,limit:20},[row('me',id2,6)],{limit:40},'me');
  assert.equal(m.data.entries.length,0);assert.equal(m.data.limit,20)});
test('a friend’s spending never counts toward my limit',()=>{
  const m=s.merge(s.setLimit(s.blank(),50,wed),[{user_id:'bud',data:E(45,wed,{id:id1})}],null,'me');assert.equal(s.canStake(m.data,50,wed),true)});
test('record splits by person',()=>{
  const e=who=>({...hist.entries[0],who});const r=s.record({entries:[e('You'),e('Sam')]});
  assert.equal(r.groups.find(g=>g.name==='Sam').n,2);assert.equal(s.record({entries:[e('You')]}).groups.some(g=>g.name==='You'),false)});
