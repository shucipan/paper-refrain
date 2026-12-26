// SPDX-License-Identifier: Apache-2.0
// Shared by the file:// editor and the offline MCP replay.
(function (host) {
  'use strict';
  const original = '0! C4 E4, 3 G4, 6 C5, 8! F4 A4, 11 C5, 13 A4, 16! D4, 19 F4 B4, 21 E4, 24 F4 G4, 26 D4, 29 C4 G4';
  const pitches = ['C4','D4','E4','F4','G4','A4','B4','C5'];

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function parse(text, length) {
    check(Number.isInteger(length) && length >= 1 && length <= 128, 'Choose 1 to 128 slots.');
    check(typeof text === 'string' && text.length <= 8192, 'Score is too long.');
    let last = -1;
    return text.split(',').map((field, i) => {
      const [slot, ...notes] = field.trim().split(/\s+/);
      check(/^([0-9]{1,3})!?$/.test(slot), 'Expected a slot in column ' + (i+1) + '.');
      const lock = slot.endsWith('!');
      const t = Number(slot.replace('!', ''));
      check(t > last && t < length, 'Slot ' + t + ' is outside the strip or out of order.');
      check(notes.length && new Set(notes).size === notes.length &&
        notes.every(n => pitches.includes(n)), 'Check pitches at slot ' + t + '.');
      last = t;
      return {t, lock, notes};
    });
  }
  function format(cols, slots = cols.map(c => c.t)) {
    return cols.map((c,i) => slots[i] + (c.lock ? '! ' : ' ') + c.notes.join(' ')).join(', ');
  }

  // Read the limits from the returned objects. A partial page or a pair of
  // contradictory instrument cards must never choose a default profile.
  function readCards(pages, model) {
    check(['Cedar', 'Willow'].includes(model), 'Unknown instrument.');
    const cards = new Map();
    for (const page of pages) {
      const title = page.match(/^# Refrain \/ (\w+)$/m)?.[1];
      check(title && !cards.has(title), 'Missing or duplicate card.');
      const lines = page.split('\n').filter(s => s.includes(' card | '));
      check(lines.length === 1, 'Expected one instruction per card.');
      cards.set(title, lines[0]);
    }
    check(cards.get('Joint') === 'Topology card | ring' &&
          cards.get('Repair') === 'Repair card | peak total earliest' &&
          cards.get('Scope') === 'Evidence card | require complete' &&
          cards.get('Score') === 'Score card | '+pitches.join(' '), 'Incomplete rules.');
    const row = cards.get(model)?.match(/^Instrument card \| (\w+) \| gap ([1-9]\d?)$/);
    check(row && row[1] === model, 'Missing or ambiguous instrument card.');
    return Number(row[2]);
  }

  // An edge u -> v encodes x[v] >= x[u] + d. Subtracting the strip
  // length handles the last-to-first comparison without unfolding a lap.
  function constraints(cols, length, gap, loop) {
    const out = [];
    for (let i=1; i<cols.length; i++) out.push({u:i-1,v:i,d:1,note:'order'});
    for (const note of pitches) {
      const ids = cols.flatMap((c,i) => c.notes.includes(note) ? [i] : []);
      ids.forEach((u,k) => {
        const wrap = k === ids.length-1;
        if (!wrap || loop) out.push({u, v:ids[(k+1)%ids.length], d:gap-(wrap?length:0), note, wrap});
      });
    }
    return out;
  }

  // Propagate lower bounds. Every increase carries its reason, so a failure
  // includes a checkable chain, even for a cycle of repeated punches.
  function bound(cols, length, edges, r) {
    const low = cols.map(c=>Math.max(0, c.t-(c.lock?0:r)));
    const high = cols.map(c=>Math.min(length-1, c.t+(c.lock?0:r)));
    const cause = low.map((value,i)=>({i,value}));
    let changed;
    do {
      changed = false;
      for (const e of edges) {
        const value = low[e.u]+e.d;
        if (value<=low[e.v]) continue;
        cause[e.v]={i:e.v,value,edge:e,prev:cause[e.u]};
        if (value>high[e.v]) {
          const chain=[];
          for(let p=cause[e.v]; p; p=p.prev)
            chain.push({slot:cols[p.i].t, min:p.value, via:p.edge?.note, wrap:p.edge?.wrap});
          return {failure:{chain:chain.reverse(), max:high[e.v], radius:r}};
        }
        low[e.v]=value;
        changed=true;
      }
    } while(changed);
    return {low,high};
  }

  // One node per optional threshold [x_i >= k]. Include its predecessors
  // and every forced successor. Crossing a hard implication costs more
  // than discarding all preferences. A minimum cut minimizes total travel.
  function leastTravel(cols, edges, low, high) {
    const source=0, sink=1, graph=[[],[]];
    const ids=low.map((l,i)=>Array.from({length:high[i]-l},()=>graph.push([])-1));
    const hard=graph.length+1;
    function link(u,v,cap) {
      if (u===v) return;
      const f={to:v,cap}, b={to:u,cap:0};
      f.back=b;
      b.back=f;
      graph[u].push(f);
      graph[v].push(b);
    }
    ids.forEach((row,i)=>row.forEach((node,a)=>{
      if (a) link(node,row[a-1],hard);
      if (low[i]+a+1 <= cols[i].t) link(source,node,1);
      else link(node,sink,1);
    }));
    for(const {u,v,d} of edges) ids[u].forEach((node,a)=>{
      const k=low[u]+1+a+d;
      if(k>low[v]) link(node,k>high[v]?sink:ids[v][k-low[v]-1],hard);
    });
    // Unit source capacities make every augmenting path carry one unit.
    // The reachable side of the final residual graph is the smallest
    // optimal source set, giving the earliest vector in every tie.
    for(;;) {
      const seen=new Set([source]), via=[], queue=[source];
      for(const u of queue) {
        for(const e of graph[u]) if(e.cap>0 && !seen.has(e.to)) {
          seen.add(e.to);
          via[e.to]=e;
          queue.push(e.to);
        }
        if(seen.has(sink)) break;
      }
      if(!seen.has(sink)) return ids.map((row,i)=>low[i]+row.filter(n=>seen.has(n)).length);
      for(let v=sink; v!==source; v=via[v].back.to) {
        via[v].cap--;
        via[v].back.cap++;
      }
    }
  }

  function solve(score, length, gap, limit, loop=true) {
    check(Number.isInteger(gap) && gap>=1 && gap<=99, 'Invalid gap.');
    check(Number.isInteger(limit) && limit>=0 && limit<=8, 'Choose a shift from 0 to 8.');
    check(typeof loop==='boolean','Choose a topology.');
    const cols=parse(score,length);
    const edges=constraints(cols,length,gap,loop);
    const muted=edges.filter(e=>cols[e.v].t<cols[e.u].t+e.d).map(e=>({
      note:e.note, from:cols[e.u].t, to:cols[e.v].t, wrap:e.wrap,
      space:cols[e.v].t-cols[e.u].t+(e.wrap?length:0)
    }));
    let failure;
    for(let peak=0; peak<=limit; peak++) {
      const b=bound(cols,length,edges,peak);
      if (b.failure) {failure=b.failure; continue;}
      const slots=leastTravel(cols,edges,b.low,b.high);
      const total=slots.reduce((s,x,i)=>s+Math.abs(x-cols[i].t),0);
      return {cols,muted,slots,peak,total,previousFailure:failure,score:format(cols,slots)};
    }
    return {cols,muted,failure};
  }
  const api={original,pitches,parse,format,readCards,solve};
  if (typeof module!=='undefined') module.exports=api;
  else host.Refrain=api;
})(globalThis);
