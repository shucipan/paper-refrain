// SPDX-License-Identifier: Apache-2.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import S from './strip.js';

test('one wraparound miss requires three chord moves',()=>{
  const out=S.solve(S.original,32,5,2);
  assert.deepEqual(out.muted,[{note:'C4',from:29,to:0,wrap:true,space:3}]);
  assert.equal(out.peak,2);
  assert.equal(out.total,6);
  assert.deepEqual(out.slots,[0,3,6,8,11,13,16,17,21,22,26,27]);
  assert.equal(S.solve(out.score,32,5,0).peak,0);
  assert.equal(S.solve(S.original,32,3,0).score,S.original);
  assert.equal(S.solve(S.original,32,5,0,false).score,S.original);
  assert.deepEqual(S.parse(out.score,32).map(c=>c.notes),out.cols.map(c=>c.notes));
});

test('a locked predecessor creates a verifiable contradiction',()=>{
  const out=S.solve(S.original.replace('19 ','19! '),32,5,2);
  assert.deepEqual(out.failure.chain.map(x=>x.min),[19,24,29,2]);
  assert.deepEqual(out.failure.chain.slice(1).map(x=>x.via),['F4','G4','C4']);
  assert.equal(out.failure.max,0);
  assert.equal(out.score,undefined);
});

test('one punch repeats after a full revolution',()=>{
  assert.equal(S.solve('2 G4',4,5,2).muted[0].space,4);
  assert.equal(S.solve('2 G4',4,5,2).slots,undefined);
  assert.equal(S.solve('2 G4',5,5,2).peak,0);
  assert.equal(S.solve('2 G4',1+2,5,2,false).peak,0);
});

test('nearest edit breaks ties toward the earlier vector and counts columns once',()=>{
  assert.deepEqual(S.solve('2 C4, 4 C4 G4',8,3,1,false).slots,[1,4]);
  assert.deepEqual(S.solve('2 C4 B4, 4 C4',8,3,1,false).slots,[1,4]);
  assert.deepEqual(S.solve('2! C4, 4 C4',8,3,1,false).slots,[2,5]);
});

test('reject invalid scores, ambiguous evidence and invalid limits',()=>{
  for(const x of ['','-1 D4','1 B5','1 C4 C4','2 E4, 1 E4','0','0.5 D4','5 C4','3 F4, 3 A4','2# D4'])
    assert.throws(()=>S.solve(x,5,3,2));
  for(const x of [NaN,-1,1.5,9]) assert.throws(()=>S.solve('0 C4',5,3,x));
  assert.throws(()=>S.readCards([],'Cedar'));
});

test('browser presets match the same source as the MCP build',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
  const pages=read('manual.md').trim().split(/\n\n(?=# )/);
  for (const name of ['Cedar','Willow']) {
    const gap=S.readCards(pages,name);
    assert(read('index.html').includes('value="'+gap+'">'+name+'<'));
  }
  assert.throws(()=>S.readCards([...pages,pages[0]],'Cedar'));
});

// Independent oracle. Enumerate strictly increasing destination tuples in
// lexicographic order. Inspect every pair of holes directly in both directions.
function oracle(cols,length,gap,limit,loop) {
  let best;
  const x=[];
  function visit(i) {
    if(i===cols.length) {
      const delta=x.map((v,j)=>Math.abs(v-cols[j].t));
      const peak=Math.max(...delta), total=delta.reduce((a,b)=>a+b,0);
      if(!best || peak<best.peak || (peak===best.peak && total<best.total))
        best={slots:[...x],peak,total};
      return;
    }
    const c=cols[i];
    if(loop && length<gap) return;
    for(let t=i?x[i-1]+1:0;t<length;t++) {
      if(Math.abs(t-c.t)>(c.lock?0:limit)) continue;
      const bad=x.some((a,j)=>cols[j].notes.some(n=>c.notes.includes(n)) &&
        (t-a<gap || (loop && length-t+a<gap)));
      if(!bad) {x.push(t); visit(i+1); x.pop();}
    }
  }
  visit(0);
  return best;
}

test('5,000 small strips agree with enumeration, including negative decisions',()=>{
  let seed=21077;
  const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  for(let i=0;i<5000;i++) {
    const length=2+rand(10), gap=1+rand(6), limit=rand(4), loop=!!rand(2);
    const cols=[];
    for(let t=0;t<length;t++) if(rand(3)===0 || (t===length-1 && !cols.length)) {
      cols.push({t,lock:rand(5)===0,notes:['C4','E4','G4','E4 G4','G4 C4'][rand(5)].split(' ')});
    }
    const text=S.format(cols);
    const out=S.solve(text,length,gap,limit,loop);
    const expected=oracle(cols,length,gap,limit,loop);
    assert.deepEqual(out.slots?{slots:out.slots,peak:out.peak,total:out.total}:undefined,
      expected,[text,length,gap,limit,loop].join(' / '));
    if(out.failure) assert(out.failure.chain.at(-1).min>out.failure.max);
  }
});
