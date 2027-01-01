// The signs of the upgrades on the visor. One line, one idea, the colour of the organ it came from.
// Drawn once per level and size, then only copied.
import {HUE} from 'gains';
const {PI,cos,sin}=Math;
const SIGNS={
 ram(c,l,f){for(const s of [-1,1]){c.save();c.scale(s,1);l('M1.6 -1C3 -9 11 -8.6 10.6 -1.6C10.3 3.2 5.2 3.2 5.4 -.6C5.6 -2.6 7.8 -2.6 7.9 -1');c.restore()}l('M-4 5.4L0 9.4L4 5.4')},
 air(c,l,f){l('M-7 1.5L0 -5.5L7 1.5');l('M-7 8L0 1L7 8');l('M-3 -9.4H3')},
 fall(c,l,f){l('M0 -10V1.4M-5 -3.4L0 1.6L5 -3.4');l('M-10.5 5.6H-3.6L-1.4 8.4L1.4 4.8L3.6 5.6H10.5');l('M-9.4 1.6L-7 3M9.4 1.6L7 3')},
 close(c,l,f){l('M-9.6 -3.4H-5.4V3.4H-9.6');for(const a of [-.62,0,.62])l(`M${-2.4+1*cos(a)} ${2.6*sin(a)}L${-2.4+7.6*cos(a)} ${9.4*sin(a)}`);for(const a of [-.62,0,.62])f(-2.4+11*cos(a),12.6*sin(a),1.7)},
 shell(c,l,f){l('M-3.2 3.4V-4.4C-3.2 -6.4 3.2 -6.4 3.2 -4.4V3.4Z');l('M-3.9 6H3.9');l('M7 -7.4A10 10 0 0 1 4.6 9.2M7 -7.4L10.6 -7.8M7 -7.4L7.2 -3.6')},
 bounce(c,l,f){l('M-10 -8L-1.6 5.4L7.6 -7');l('M2.4 -7.4H8V-1.8');l('M-7 9H4')},
 arc(c,l,f){l('M1.6 -10L-5.2 1H.4L-3 10');l('M.4 1L7 -2.2M-1.6 6.2L6 6.8');f(8.6,-3,1.7);f(7.8,7,1.7)},
 mark(c,l,f){l('M-10.4 0C-6 -7 6 -7 10.4 0C6 7 -6 7 -10.4 0Z');f(0,0,2.9);l('M0 -9.8V-7.4M0 7.4V9.8')},
 plate(c,l,f){l('M0 -10L8 -7V1C8 5.6 4 8.6 0 10.4C-4 8.6 -8 5.6 -8 1V-7Z');l('M-8 -2.4L0 .6L8 -2.4M-6.6 4.2L0 6.4L6.6 4.2')},
 reflex(c,l,f){let d='';for(let i=0;i<=54;i++){const a=i/54*2*PI*2.25-.4,r=1.2+8.6*i/54;d+=(i?'L':'M')+(cos(a)*r).toFixed(2)+' '+(sin(a)*r).toFixed(2)}l(d)},
 blood(c,l,f){l('M0 -10C4.6 -4 7.4 -.6 7.4 3.2A7.4 7.2 0 0 1 -7.4 3.2C-7.4 -.6 -4.6 -4 0 -10Z');c.fill(new Path2D('M-7 2.6C-3.6 .6 -1.4 4.4 1.8 3.2C4 2.4 5.6 1.8 7 2.6C7.4 7.4 3.8 10 0 10C-3.8 10 -7.4 7.4 -7 2.6Z'))},
 life(c,l,f){l('M0 8.6C-9 2.4 -9 -2.4 -8 -5C-6.4 -8.6 -1.6 -8 0 -4.4C1.6 -8 6.4 -8.6 8 -5C9 -2.4 9 2.4 0 8.6Z')},
 mend(c,l,f){l('M0 -8.6V8.6M-8.6 0H8.6');l('M-7.4 -7.4A10.4 10.4 0 0 1 7.4 -7.4M7.4 7.4A10.4 10.4 0 0 1 -7.4 7.4')},
 pace(c,l,f){l('M-8.6 -7L-1.6 0L-8.6 7M.4 -7L7.4 0L.4 7')},
 rate(c,l,f){for(const y of [-6,0,6])l(`M-9 ${y}H${y?3:8}`);f(8,-6,1.7);f(8,6,1.7)},
 load(c,l,f){for(const x of [-6,0,6])l(`M${x-1.9} 7.4V-3.4C${x-1.9} -8 ${x+1.9} -8 ${x+1.9} -3.4V7.4Z`)},
 hide(c,l,f){l('M0 -9L7.4 -6V1C7.4 5 4 7.6 0 9.4C-4 7.6 -7.4 5 -7.4 1V-6Z')},
 hunger(c,l,f){l('M-10 -6.6C-5 -8.6 5 -8.6 10 -6.6');for(const x of [-5.4,5.4])c.fill(new Path2D(`M${x-2.7} -5.6L${x} 4.4L${x+2.7} -5.6Z`));c.fill(new Path2D('M0 1.4C1.7 3.8 2.6 5.2 2.6 6.8A2.6 2.6 0 0 1 -2.6 6.8C-2.6 5.2 -1.7 3.8 0 1.4Z'))}
};
const films=new Map();
// `size` in pixels of the canvas. The notches below count the level.
export function sign(id,level,size){
 size=Math.max(8,Math.round(size));const key=id+level+'/'+size;let el=films.get(key);if(el)return el;
 el=document.createElement('canvas');el.width=el.height=size;const c=el.getContext('2d'),k=size/34;c.translate(size/2,size*.44);c.scale(k,k);c.lineCap=c.lineJoin='round';
 const draw=(tone,wide)=>{c.strokeStyle=c.fillStyle=tone;c.lineWidth=wide;SIGNS[id](c,d=>c.stroke(new Path2D(d)),(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,2*PI);c.fill()})};
 c.shadowColor='#000d';c.shadowBlur=3*k;c.shadowOffsetY=.8*k;draw('#05090ce0',4.2);c.shadowColor='#0000';draw(HUE[id],1.9);
 for(let i=0;i<level;i++){const x=(i-(level-1)/2)*6.2;c.fillStyle='#05090cd0';c.fillRect(x-3,13,6,3.6);c.fillStyle=HUE[id];c.fillRect(x-2.2,13.8,4.4,1.9)}
 films.set(key,el);return el
}
