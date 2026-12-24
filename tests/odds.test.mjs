import test from 'node:test'; import assert from 'node:assert/strict';
import * as o from '../src/odds.js';
const T='2099-01-01T18:00:00Z';
const mk=(key,outs)=>({key,last_update:'2098-12-31T00:00:00Z',outcomes:outs});
const ou=(d,pt,a,b)=>[{name:'Over',description:d,price:a,point:pt},...(b?[{name:'Under',description:d,price:b,point:pt}]:[])];
const game=(books,t=T)=>({id:'g1',home_team:'Bears',away_team:'Lions',commence_time:t,bookmakers:Object.entries(books).map(([key,markets])=>({key,title:key,markets}))});
const RY='player_rush_yds',RA=RY+'_alternate';
const three=(n,outs)=>Object.fromEntries(['draftkings','fanduel','betmgm'].slice(0,n).map(k=>[k,outs]));
const goblin=(pt,name='Al Back')=>[mk(RA,ou(name,pt,1.73))];
test('matches exact line, removes cut, labels a goblin',()=>{
  const {picks}=o.parseGame(game({prizepicks:goblin(39.5),...three(3,[mk(RA,ou('Al Back',39.5,1.25,4))])}));
  assert.equal(picks.length,1);const p=picks[0];
  assert.equal(p.type,'Goblin');assert.equal(p.books,3);assert.equal(p.rough,false);
  assert.ok(Math.abs(p.win-.7619)<.001);assert.equal(p.multiplier,null)});
test('demon is even odds; another line is never compared',()=>{
  const g=game({prizepicks:[mk(RA,ou('Al Back',79.5,2))],...three(3,[mk(RY,ou('Al Back',59.5,1.9,1.9))])});
  const {picks,unpriced}=o.parseGame(g);assert.equal(picks.length,0);assert.equal(unpriced,1)});
test('over-only prices are kept and marked rough, never above the raw price',()=>{
  const {picks:[p]}=o.parseGame(game({prizepicks:goblin(39.5),...three(3,[mk(RA,ou('Al Back',39.5,1.25))])}));
  assert.equal(p.rough,true);assert.ok(p.win<.8&&p.win>.7)});
test('name suffixes and punctuation match',()=>{
  const {picks}=o.parseGame(game({prizepicks:goblin(39.5,'A.J. Back Jr.'),...three(3,[mk(RA,ou('AJ Back',39.5,1.25,4))])}));
  assert.equal(picks.length,1)});
test('Underdog multiplier and unders are read',()=>{
  const u=[{name:'Under',description:'Al Back',price:1.8,point:60.5,multiplier:.85}];
  const {picks:[p]}=o.parseGame(game({underdog:[mk(RA,u)],...three(3,[mk(RY,ou('Al Back',60.5,2.4,1.55))])}));
  assert.equal(p.side,'Under');assert.equal(p.multiplier,.85);assert.ok(p.win>.6)});
const ladder=()=>{const outs=[...ou('Al Back',39.5,1.25,4),...ou('Al Back',44.5,1.4,3),...ou('Al Back',49.5,1.9,1.9)];
  return o.parseGame(game({prizepicks:goblin(39.5),...three(3,[mk(RA,outs)])})).picks[0]};
test('cutoff is the worst line that still qualifies',()=>assert.equal(o.cutoff(ladder()),44.5));
test('top picks need 3 books, 60%, and one per player and stat',()=>{
  const p=ladder(),q={...p,id:'x',line:44.5,win:.68},thin={...p,id:'y',player:'B',books:2},low={...p,id:'z',player:'C',win:.55},old={...p,id:'w',player:'D',start:'2020-01-01T00:00:00Z'};
  const t=o.topPicks([low,q,thin,p,old]);assert.deepEqual(t.map(x=>x.id),[p.id]);assert.equal(t[0].others.length,1)});
test('recheck: still good, moved, gone, locked',()=>{
  const p=ladder(),mv={...p,line:47.5};
  assert.equal(o.recheck(p,[p]).status,'good');
  assert.equal(o.recheck(p,[{...p,win:.5}]).status,'moved');
  const r=o.recheck(p,[mv]);assert.equal(r.status,'moved');assert.equal(r.line,47.5);
  assert.equal(o.recheck(p,[]).status,'gone');
  assert.equal(o.recheck({...p,start:'2020-01-01T00:00:00Z'},[p]).status,'locked')});
test('request stays in the one-region price and errors are plain',async()=>{
  assert.ok(o.BOOKS.length<=10);assert.equal(o.MARKETS.length,6);
  let url;const f=async u=>{url=u;return new Response('{"error_code":"OUT_OF_USAGE_CREDITS"}',{status:401})};
  await assert.rejects(o.getGame('nfl','g','k',f),/credits/i);
  assert.match(url,/includeMultipliers=true/);assert.match(url,/oddsFormat=decimal/)});
