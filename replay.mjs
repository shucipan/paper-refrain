// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, mkdir, rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {spawn, execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildBox, exportBox} from '@knolo/box';
import strip from './strip.js';

const root=fileURLToPath(new URL('.',import.meta.url));
const tmp=await mkdtemp(join(tmpdir(),'refrain-'));
const here=name=>join(root,name);
const scratch=name=>join(tmp,name);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const receipt=(...args)=>JSON.parse(execFileSync(process.execPath,
  [here('node_modules/@knolo/cli/bin/knolo.mjs'),'receipt',...args],
  {cwd:tmp,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000}));
const query='Refrain';
const issue=process.argv.includes('--issue');
const pack=here('refrain.v5'), bundle=here('receipt.json');

async function build() {
  // Index exactly one public file. Do not discover a home directory.
  const input=scratch('cards');
  await mkdir(input);
  await writeFile(join(input,'manual.md'),(await readFile(here('manual.md'),'utf8')).replaceAll('\r\n','\n'));
  const config={output:scratch('work'),grokHome:tmp,agents:['box'],agentId:'box',
    scopes:{files:{roots:[input]},skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}}};
  const pins=await buildBox(config);
  assert.deepEqual(Object.keys(pins.scopes),['files']);
  const report=await exportBox({config,out:scratch('out'),license:'Apache-2.0',scopes:['files']});
  assert.equal(report.ok,true,JSON.stringify(report.findings));
  assert.equal(report.images[0].chunks,6);
  const image=scratch('out/files.v5');
  assert.equal(digest(await readFile(image)),pins.scopes.files.sha256);
  return {image,pin:pins.scopes.files};
}

// Minimal line-delimited stdio MCP client. Send a single request at a time.
async function session(config,task) {
  const p=spawn(process.execPath,[here('node_modules/@knolo/mcp/bin/knolo-mcp.mjs'),'--config',config],
    {cwd:tmp,stdio:['pipe','pipe','inherit']});
  const closed=new Promise(resolve=>p.once('close',resolve));
  const reader=createInterface({input:p.stdout})[Symbol.asyncIterator]();
  const timer=setTimeout(()=>p.kill(),20000);
  let seq=0;
  const send=data=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',...data})+'\n');
  async function rpc(method,params) {
    const id=++seq;
    send({id,method,params});
    for(;;) {
      const {value,done}=await reader.next();
      assert(!done,'MCP closed before replying');
      const obj=JSON.parse(value);
      if(obj.id===undefined) continue;
      assert.equal(obj.id,id);
      assert(!obj.error,JSON.stringify(obj.error));
      return obj.result;
    }
  }
  try {
    await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'paper-refrain',version:'1.0.0'}});
    send({method:'notifications/initialized'});
    return await task(async(name,args={})=>{
      const r=await rpc('tools/call',{name,arguments:args});
      assert(!r.isError,r.content?.[0]?.text);
      return r.structuredContent??JSON.parse(r.content[0].text);
    });
  } finally {
    p.stdin.end();
    await closed;
    clearTimeout(timer);
  }
}

async function replay() {
  const {image,pin}=await build();
  if(issue) await writeFile(pack,await readFile(image),{flag:'wx'});
  assert.deepEqual(await readFile(pack),await readFile(image),'The public pack must rebuild byte for byte.');
  const config=scratch('mount.json');
  const mount={id:'files',path:pack,agents:['box'],principal:'box:reader',
    policyPath:scratch('work/policy.json'),sha256:pin.sha256,stateRoot:pin.stateRoot};
  await writeFile(config,JSON.stringify({agentId:'box',auditDir:scratch('queries'),mounts:[mount]}));
  const pages=await session(config,async call=>{
    const status=await call('knolo_status');
    assert.equal(status.mounts[0].stateRoot,pin.stateRoot);
    const verified=await call('knolo_verify',{imageId:'files'});
    assert.equal(verified.results[0].valid,true);
    const answer=await call('knolo_search',{query,limit:10,imageIds:['files']});
    assert.equal(answer.hits.length,6);
    const cards=[];
    for(const {imageId,objectId,stateRoot,match} of answer.hits) {
      assert.equal(stateRoot,pin.stateRoot);
      assert.equal(match,'all');
      const {content}=await call('knolo_get',{imageId,objectId,stateRoot});
      cards.push(content);
    }
    const miss=await call('knolo_search',{query:'unlisteddevice',imageIds:['files']});
    assert.equal(miss.hits.length,0);
    const fresh=scratch('fresh.json');
    receipt('export',answer.receipts[0].receiptId,'--config',config,'--redact','--out',fresh);
    if(issue) await writeFile(bundle,await readFile(fresh),{flag:'wx'});
    const recorded=JSON.parse(await readFile(bundle,'utf8'));
    const current=JSON.parse(await readFile(fresh,'utf8'));
    assert.equal(recorded.receipt.query,query);
    assert.deepEqual(current.receipt.queryResult,recorded.receipt.queryResult);
    assert.deepEqual(current.policy,recorded.policy);
    assert.equal(receipt('verify',fresh,'--pack',pack).ok,true);
    return cards;
  });
  const ok=receipt('verify',bundle,'--pack',pack);
  assert(ok.ok && ok.redactedCaller && ok.decision==='allow');
  const cite=receipt('cite',bundle,'--pack',pack);
  assert.equal(cite.pack.byteSha256,pin.sha256);
  assert.equal(cite.pack.stateRoot,pin.stateRoot);
  console.log(JSON.stringify(ok,null,2));
  console.log(JSON.stringify(cite,null,2));
  const damaged=await readFile(image);
  damaged[damaged.length-1]^=1;
  await writeFile(scratch('damaged.v5'),damaged);
  assert.throws(()=>receipt('verify',bundle,'--pack',scratch('damaged.v5')),
    err=>err.status===1 && /digest|image|mismatch|hash|root|pack/i.test(err.stderr));

  const cedar=strip.readCards(pages,'Cedar'), willow=strip.readCards(pages,'Willow');
  assert.throws(()=>strip.readCards(pages,'Unknown'));
  for(const card of pages) {
    const model=card.includes('/ Willow')?'Willow':'Cedar';
    assert.throws(()=>strip.readCards(pages.filter(c=>c!==card),model));
    assert.throws(()=>strip.readCards([...pages,card],model));
  }
  const run=(gap,loop=true,score=strip.original)=>strip.solve(score,32,gap,2,loop);
  const fixed=run(cedar);
  assert.equal(run(cedar,false).peak,0);
  assert.equal(run(willow).peak,0);
  assert.deepEqual(fixed.muted,[{note:'C4',from:29,to:0,wrap:true,space:3}]);
  assert.deepEqual(fixed.slots,[0,3,6,8,11,13,16,17,21,22,26,27]);
  assert.equal(run(cedar,true,fixed.score).peak,0);
  const locked=run(cedar,true,strip.original.replace('19 ','19! '));
  assert.deepEqual(locked.failure.chain.map(x=>x.slot),[19,24,29,0]);
  console.log('Cedar loop ·',fixed.score);
  console.log('Cedar single pass and Willow loop · unchanged');
  console.log('Cedar with slot 19 locked · infeasible. The chain forces slot 0 to 2 or later.');
  console.log('Rebuilt image, all four MCP tools, live and stored receipts, altered image rejection and scope checks passed.');
  if(process.argv.length>2 && !issue) {
    const [model,mode,size,limit,score]=process.argv.slice(2);
    assert(['loop','once'].includes(mode),'Use loop or once.');
    const gap=strip.readCards(pages,model);
    const {cols,...result}=strip.solve(score,Number(size),gap,Number(limit),mode==='loop');
    console.log(JSON.stringify({model,mode,gap,receiptId:ok.receiptId,...result},null,2));
  }
}
try { await replay(); }
finally { await rm(tmp,{recursive:true,force:true}); }
