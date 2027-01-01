// Checks the level generator without a browser: node tools/maze-check.mjs [first seed] [last seed]
// Every room must leave its doors joined, and every stage of every draw must be walkable from the
// place of arrival to the heart.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),suites=url(read('suites.js')),source=read('maze.js');
if(!source.includes("from 'suites'"))throw Error('maze.js no longer imports suites');
const {SUITES}=await import(suites),M=await import(url(source.replace("from 'suites'",`from '${suites}'`)));
const from=+process.argv[2]||1,to=+process.argv[3]||from+39,bad=[],used=new Set();let stages=0,slow=0;
for(const S of SUITES){const {gaps}=M.parts(S);if(!gaps.length)bad.push(S.id+': no place for a door');else if(gaps.some(g=>g.part!==gaps[0].part))bad.push(S.id+': the doors are not joined')}
for(let seed=from;seed<=to;seed++){
 const t=performance.now();let plan;try{plan=M.draw(seed)}catch(e){bad.push(`seed ${seed}: ${e.message}`);continue}
 slow=Math.max(slow,performance.now()-t);
 for(let n=0;n<3;n++){plan.turn(n);stages++;if(!plan.ok)bad.push(`seed ${seed} stage ${n}: no way from arrival to heart (${plan.stages[n].map(k=>plan.rooms.get(k).id).join(', ')})`)}
 for(const o of plan.islands)for(const k of o.ids)used.add(plan.rooms.get(k).id)
}
const never=SUITES.filter(S=>!used.has(S.id)).map(S=>S.id);if(to-from>=39&&never.length)bad.push('never drawn: '+never.join(', '));
console.log(`${SUITES.length} rooms, ${to-from+1} levels, ${stages} stages, slowest draw ${slow.toFixed(0)} ms`);
if(bad.length){console.error(bad.slice(0,20).join('\n'));process.exit(1)}
console.log('ok');
