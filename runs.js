/* Runs live only on this phone (localStorage). The app itself ships with a demo run only,
   so no student or route details are ever in the public app. */
(function(){
const KEY="pd_runs";
const DEMO={info:{area:"Demo · Red Deer landmarks",bus:"",src:"Made-up demo run for trying navigation. Not a real route."},
  sections:[{name:"Morning",stops:[
    {lat:52.26860,lng:-113.80958,label:"City Hall",time:"7:30 AM"},
    {lat:52.26461,lng:-113.80554,label:"Museum and Art Gallery",time:"7:34 AM"},
    {lat:52.24887,lng:-113.76376,label:"Collicutt Centre",time:"7:42 AM"},
    {lat:52.22660,lng:-113.80192,label:"Westerner Park",time:"7:50 AM"},
    {lat:52.24416,lng:-113.82851,label:"Red Deer Polytechnic",time:"7:57 AM"},
    {lat:52.26928,lng:-113.82861,label:"Bower Ponds",time:"8:05 AM"}]}]};
let store={runs:{}};
try{const s=JSON.parse(localStorage.getItem(KEY)||"null");if(s&&s.runs)store=s}catch(e){}
function all(){return{DEMO,...store.runs}}
function stepsOf(sec){if(sec.steps&&sec.steps.length)return sec.steps;
  const out=[];(sec.stops||[]).forEach((s,i)=>out.push({t:"Stop "+(i+1)+(s.time?" ("+s.time+")":"")+(s.label?" - "+s.label:"")}));return out}
window.PDRUNS={
  routes(){const o={};for(const [id,r] of Object.entries(all()))o[id]=r.sections.map(s=>({name:s.name,steps:stepsOf(s)}));return o},
  info(){const o={};for(const [id,r] of Object.entries(all()))o[id]=r.info||{};return o},
  section(id,i){const r=all()[id];return r&&r.sections[i]},
  canNav(id,i){const s=this.section(id,i);return!!(s&&s.stops&&s.stops.length&&s.stops.every(x=>isFinite(x.lat)&&isFinite(x.lng)))},
  imported(){return Object.keys(store.runs)},
  importText(txt){const d=JSON.parse(txt);if(!d||typeof d.runs!=="object")throw new Error("That isn't a Prairie Driver runs file.");
    let n=0;for(const [id,r] of Object.entries(d.runs)){if(!r||!Array.isArray(r.sections))continue;store.runs[id]=r;n++}
    if(!n)throw new Error("No runs found in that file.");localStorage.setItem(KEY,JSON.stringify(store));return n},
  remove(id){delete store.runs[id];localStorage.setItem(KEY,JSON.stringify(store))},
  clear(){store={runs:{}};localStorage.removeItem(KEY)}
};
})();
