// Checks the level generator without a browser: node tools/maze-check.mjs [first seed] [last seed]
// Every room must leave its doors joined, and every stage of every draw must be walkable from the
// place of arrival to the heart, on both rounds. The second round brings other rooms than the first. Two tight rooms never meet, every stage has a wide one, and the heart
// never hangs in a room too small to fight in, nor next door to where one arrives.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),suites=url(read('suites.js')),source=read('maze.js');
if(!source.includes("from 'suites'"))throw Error('maze.js no longer imports suites');
const {SUITES}=await import(suites),M=await import(url(source.replace("from 'suites'",`from '${suites}'`)));
const from=+process.argv[2]||1,to=+process.argv[3]||from+39,bad=[],used=new Set();let stages=0,slow=0,repeated=0,total=0;
for(const S of SUITES){const {gaps}=M.parts(S);if(!gaps.length)bad.push(S.id+': no place for a door');else if(gaps.some(g=>g.part!==gaps[0].part))bad.push(S.id+': the doors are not joined')}
for(let seed=from;seed<=to;seed++){
 const t=performance.now();let plan;try{plan=M.draw(seed)}catch(e){bad.push(`seed ${seed}: ${e.message}`);continue}
 slow=Math.max(slow,performance.now()-t);total+=performance.now()-t;
 const first=new Set();let again=0;
 for(let lap=0;lap<2;lap++){
  plan.deal(()=>.37);for(const k of plan.stages.slice(0,3).flat()){const {id}=plan.rooms.get(k);if(lap&&first.has(id))again++;if(!lap)first.add(id)}
  for(let n=0;n<3;n++){plan.turn(n);stages++;if(!plan.ok)bad.push(`seed ${seed} stage ${n}: no way from arrival to heart (${plan.stages[n].map(k=>plan.rooms.get(k).id).join(', ')})`)}
 }
 repeated=Math.max(repeated,again);if(again>2)bad.push(`seed ${seed}: the second round brings ${again} rooms of the first`);
 const suite=k=>SUITES.find(S=>S.id===plan.rooms.get(k).id);
 for(const d of plan.doors)if(M.tight(suite(d.a))&&M.tight(suite(d.b)))bad.push(`seed ${seed}: two tight rooms meet (${suite(d.a).id}, ${suite(d.b).id})`);
 for(const o of plan.islands){if(!o.ids.some(k=>M.vast(suite(k))))bad.push(`seed ${seed}: no wide room (${o.ids.map(k=>suite(k).id).join(', ')})`);if(!M.worthy(suite(o.ids[o.ids.length-1])))bad.push(`seed ${seed}: the heart hangs in ${suite(o.ids[o.ids.length-1]).id}`);if(plan.doors.some(d=>[d.a,d.b].includes(o.ids[0])&&[d.a,d.b].includes(o.ids[o.ids.length-1])))bad.push(`seed ${seed}: the heart hangs next door to the arrival`);for(const k of o.ids)used.add(plan.rooms.get(k).id)}
}
const never=SUITES.filter(S=>!used.has(S.id)).map(S=>S.id);if(to-from>=39&&never.length)bad.push('never drawn: '+never.join(', '));
console.log(`${SUITES.length} rooms, ${to-from+1} levels, ${stages} stages, slowest draw ${slow.toFixed(0)} ms, mean ${(total/(to-from+1)).toFixed(0)} ms, at most ${repeated} rooms seen twice in two rounds`);
if(bad.length){console.error(bad.slice(0,20).join('\n'));process.exit(1)}
console.log('ok');
