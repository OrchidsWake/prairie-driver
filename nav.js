/* Prairie Driver: GPS voice navigation.
   A "plan" is built from legs: [[streetName, [[lat,lng],...]], ...] and stops: [{lat,lng,label,time}].
   Known runs follow their own route line exactly. Routes without a line get one from OSRM. */
(function(){
const OSRM="https://router.project-osrm.org/route/v1/driving/";
const R=6371000,rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
function dist(a,b){const dLa=rad(b[0]-a[0]),dLo=rad(b[1]-a[1]),la=rad(a[0]),lb=rad(b[0]);const h=Math.sin(dLa/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
function brg(a,b){const la=rad(a[0]),lb=rad(b[0]),dl=rad(b[1]-a[1]);return(deg(Math.atan2(Math.sin(dl)*Math.cos(lb),Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dl)))+360)%360}
/* local flat projection around a point, metres */
function proj(o){const k=Math.cos(rad(o[0]));return p=>[(p[1]-o[1])*111320*k,(p[0]-o[0])*110540]}

/* ---- spoken street names ---- */
const AB={ST:"Street",AV:"Avenue",AVE:"Avenue",DR:"Drive",CR:"Crescent",CRES:"Crescent",CL:"Close",RD:"Road",BLVD:"Boulevard",PL:"Place",CT:"Court",WY:"Way",GR:"Green",TR:"Trail",TRL:"Trail",HWY:"Highway",LN:"Lane",BAY:"Bay",GT:"Gate",PK:"Park",PKWY:"Parkway",CIR:"Circle",TERR:"Terrace",HTS:"Heights",RGE:"Range",TWP:"Township",SQ:"Square",CMN:"Common",LK:"Link",WYND:"Wynd",PT:"Point",RW:"Row",N:"North",S:"South",E:"East",W:"West",NW:"Northwest",NE:"Northeast",SW:"Southwest",SE:"Southeast"};
function sayName(n){if(!n)return"";return String(n).replace(/\(.*?\)/g,"").trim().split(/\s+/).map((w,i,a)=>{const u=w.toUpperCase().replace(/\.$/,"");if(AB[u]&&(i>0||a.length===1))return AB[u];if(/^\d+$/.test(w))return w;return w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()}).join(" ")}
function showName(n){return sayName(n)}
const rnd=m=>m>=1000?(Math.round(m/100)/10)+" km":m>=100?Math.round(m/50)*50+" m":Math.max(10,Math.round(m/10)*10)+" m";
const sayDist=m=>m>=1000?(Math.round(m/100)/10).toString().replace(/\.0$/,"")+" kilometres":Math.round(m/50)*50+" metres";

/* ---- build a plan ---- */
function nameNear(ref,q){let best=null;for(const [n,pts] of ref){if(!n)continue;for(const p of pts){const d=dist(p,q);if(!best||d<best.d)best={d,n}}}return best&&best.d<30?best.n:""}
function build(legs,stops,ref){
  const line=[],segs=[];
  for(const [name,pts] of legs){if(!pts||!pts.length)continue;const i0=Math.max(0,line.length-1);for(const p of pts){const l=line[line.length-1];if(!l||l[0]!==p[0]||l[1]!==p[1])line.push([+p[0],+p[1]])}segs.push({name:name||"",i0,i1:line.length-1})}
  const cum=[0];for(let i=1;i<line.length;i++)cum.push(cum[i-1]+dist(line[i-1],line[i]));
  const at=(d)=>{let i=Math.max(0,cum.findIndex(c=>c>=d));if(i===0)return line[0];const f=(d-cum[i-1])/((cum[i]-cum[i-1])||1);return[line[i-1][0]+(line[i][0]-line[i-1][0])*f,line[i-1][1]+(line[i][1]-line[i-1][1])*f]};
  /* maneuvers where the street name changes */
  const man=[];
  for(let k=1;k<segs.length;k++){const a=segs[k-1],b=segs[k];if(sayName(a.name)===sayName(b.name)&&a.name)continue;const d=cum[b.i0];
    const p0=at(Math.max(0,d-25)),p1=line[b.i0],p2=at(Math.min(cum[cum.length-1],d+25));let t=(brg(p1,p2)-brg(p0,p1)+540)%360-180;const ab=Math.abs(t);
    let type=ab<20?"straight":ab<55?(t<0?"slight left":"slight right"):ab<150?(t<0?"left":"right"):"uturn";
    if(!b.name&&type==="straight")continue;man.push({d,type,name:b.name,p:p1})}
  const total=cum[cum.length-1]||0;
  /* lines with no street names (e.g. a PM path): find the turns from the shape of the line */
  for(const sg of segs){if(sg.name)continue;let cand=[];
    for(let i=sg.i0+1;i<sg.i1;i++){const d=cum[i];if(d<30||total-d<30)continue;const a=at(d-20),b=at(d+20);const t=(brg(line[i],b)-brg(a,line[i])+540)%360-180;if(Math.abs(t)>=50)cand.push({d,t,i})}
    cand.sort((x,y)=>Math.abs(y.t)-Math.abs(x.t));const keep=[];for(const c of cand)if(!keep.some(k=>Math.abs(k.d-c.d)<45))keep.push(c);
    for(const c of keep){const ab=Math.abs(c.t);const q=at(c.d+30);man.push({d:c.d,type:ab<150?(c.t<0?"left":"right"):"uturn",name:ref?nameNear(ref,q):"",p:line[c.i]})}}
  man.sort((x,y)=>x.d-y.d);
  man.push({d:total,type:"end",name:"",p:line[line.length-1]});
  /* stops: place each on the line, searching forward so routes that double back stay in order */
  let from=0;const st=[];
  (stops||[]).forEach((s,n)=>{const p=[+s.lat,+s.lng];let best=null;
    for(let i=from;i<line.length-1;i++){const r=onSeg(p,line[i],line[i+1]);const dd=cum[i]+r.t*(cum[i+1]-cum[i]);if(!best||r.off<best.off-1){best={off:r.off,d:dd,i}}if(best&&best.off<15&&dd-best.d>1500)break}
    if(!best)best={off:0,d:total,i:line.length-1};from=best.i;
    const a=line[best.i],b=line[Math.min(best.i+1,line.length-1)];const pr=proj(a),A=pr(a),B=pr(b),P=pr(p);const side=((B[0]-A[0])*(P[1]-A[1])-(B[1]-A[1])*(P[0]-A[0]))>0?"left":"right";
    st.push({...s,n:n+1,lat:p[0],lng:p[1],d:best.d,side:best.off>6?side:""})});
  return{line,cum,segs,man,stops:st,total,at};
}
function onSeg(p,a,b){const pr=proj(a),A=[0,0],B=pr(b),P=pr(p);const vx=B[0],vy=B[1],L=vx*vx+vy*vy;let t=L?((P[0]*vx+P[1]*vy)/L):0;t=Math.max(0,Math.min(1,t));const x=t*vx-P[0],y=t*vy-P[1];return{t,off:Math.sqrt(x*x+y*y)}}
/* nearest point on the line within [d0,d1] of distance along */
function locate(pl,p,d0,d1){let best=null;for(let i=0;i<pl.line.length-1;i++){if(pl.cum[i+1]<d0||pl.cum[i]>d1)continue;const r=onSeg(p,pl.line[i],pl.line[i+1]);const d=pl.cum[i]+r.t*(pl.cum[i+1]-pl.cum[i]);if(!best||r.off<best.off)best={off:r.off,d,i}}return best}

/* ---- OSRM: legs for a list of points ---- */
async function osrm(points){ // points [[lat,lng],...]
  const legs=[];
  for(let s=0;s<points.length-1;s+=24){const chunk=points.slice(s,s+25);if(chunk.length<2)break;
    const url=OSRM+chunk.map(p=>(+p[1]).toFixed(6)+","+(+p[0]).toFixed(6)).join(";")+"?overview=false&steps=true&geometries=geojson&continue_straight=true";
    const r=await fetch(url);if(!r.ok)throw new Error("Routing server said "+r.status);const j=await r.json();if(j.code!=="Ok")throw new Error("Couldn't find a route ("+j.code+")");
    for(const leg of j.routes[0].legs)for(const step of leg.steps){const c=step.geometry.coordinates.map(x=>[x[1],x[0]]);if(c.length)legs.push([step.name||step.ref||"",c])}}
  return legs;
}

/* ---- speech ---- */
let muted=false,voiceObj=null;
/* voice settings, shared with drive mode: pd_voice {uri,rate,vol,chime,early,stops} */
const PDV=window.PDV={get(){let s={};try{s=JSON.parse(localStorage.getItem("pd_voice")||"{}")}catch(e){}return Object.assign({uri:"",rate:1,vol:1,chime:true,early:false,stops:true},s)},
  set(s){try{localStorage.setItem("pd_voice",JSON.stringify(s))}catch(e){}pickVoice()},
  voices(){try{return speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang))}catch(e){return[]}},
  pick(){const s=PDV.get(),v=PDV.voices();return (s.uri&&!/^app:/.test(s.uri)&&(v.find(x=>x.voiceURI===s.uri)||v.find(x=>x.name===s.uri)))||v.find(x=>/en[-_]CA/i.test(x.lang))||v.find(x=>/en[-_](US|GB)/i.test(x.lang))||v[0]||null},
  ac:null,chime(){try{const A=PDV.ac||(PDV.ac=new (window.AudioContext||window.webkitAudioContext)());const t0=A.currentTime,s=PDV.get();[[880,0],[1320,.14]].forEach(([f,d])=>{const o=A.createOscillator(),g=A.createGain();o.frequency.value=f;o.type="sine";g.gain.setValueAtTime(0,t0+d);g.gain.linearRampToValueAtTime(.25*s.vol,t0+d+.02);g.gain.exponentialRampToValueAtTime(.001,t0+d+.25);o.connect(g).connect(A.destination);o.start(t0+d);o.stop(t0+d+.3)})}catch(e){}},
  ac2(){return PDV.ac||(PDV.ac=new (window.AudioContext||window.webkitAudioContext)())},
  appOn:false,
  say(t,opt){opt=opt||{};const s0=PDV.get();
    if(/^app:/.test(s0.uri)&&window.PDTTS&&PDV.appOn){try{speechSynthesis.cancel()}catch(e){}
      PDTTS.speak(t,{voice:s0.uri.slice(4),rate:s0.rate*(opt.rate||1),vol:s0.vol,ac:PDV.ac2(),late:opt.noLate?null:()=>PDV.phoneSay(t,opt),wait:opt.wait,before:s0.chime&&opt.chime!==false?()=>{PDV.chime();return new Promise(r=>setTimeout(r,380))}:null})
        .catch(()=>{PDV.appOn=false;PDV.phoneSay(t,opt)});return}
    PDV.phoneSay(t,opt)},
  pre(list){const s0=PDV.get();if(/^app:/.test(s0.uri)&&window.PDTTS&&PDV.appOn&&PDTTS.prefetch)try{PDTTS.prefetch(list,s0.uri.slice(4),s0.rate)}catch(e){}},
  phoneSay(t,opt){opt=opt||{};try{const s=PDV.get(),u=new SpeechSynthesisUtterance(t),v=PDV.pick();if(v){u.voice=v;u.lang=v.lang}else u.lang="en-CA";u.rate=s.rate*(opt.rate||1);u.volume=s.vol;speechSynthesis.cancel();
    if(s.chime&&opt.chime!==false){PDV.chime();setTimeout(()=>speechSynthesis.speak(u),380)}else speechSynthesis.speak(u)}catch(e){}}};
function pickVoice(){voiceObj=PDV.pick()}
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice}catch(e){}
setTimeout(()=>{try{window.PDTTS&&PDTTS.isReady().then(r=>{PDV.appOn=r})}catch(e){}},0);
function speak(t,opt){NAV.log.push(t);if(muted)return;PDV.say(t,opt)}

/* ---- instruction text ---- */
function instr(m){const n=sayName(m.name);switch(m.type){case"end":return"You've reached the end of the route";case"uturn":return"Make a U-turn"+(n?" onto "+n:"");case"straight":return"Continue onto "+n;default:return"Turn "+m.type+(n?" onto "+n:"")}}
const lc=s=>s.charAt(0).toLowerCase()+s.slice(1);
function arrow(t){return{left:"⬅",right:"➡","slight left":"↖","slight right":"↗",straight:"⬆",uturn:"⮌",end:"🏁"}[t]||"⬆"}

/* ---- navigator ---- */
const NAV={log:[],active:false};
let pl=null,main=null,mainD=0,lastD=0,offN=0,watch=null,sim=null,map=null,lay={},follow=true,lock=null,rejoin=null,title="",onEndCb=null,routing=false,lastFix=null;
const $=id=>document.getElementById(id);
function ui(){if($("nav"))return;const d=document.createElement("div");d.id="nav";d.innerHTML=`
<div class="nv-top"><div class="nv-ar" id="nvAr">⬆</div><div class="nv-tx"><b id="nvDist"></b><span id="nvIns">Getting your location…</span></div></div>
<div id="nvMapW"><div id="nvMap"></div></div>
<div class="nv-stop" id="nvStop"></div>
<div class="nv-bar"><button id="nvMute">Voice</button><button id="nvView">Whole route</button><button id="nvRep">Repeat</button><button id="nvVset" aria-label="Voice settings">⚙</button><button id="nvEnd" class="end">End</button></div>`;document.body.appendChild(d);
  $("nvVset").onclick=()=>{window.pdVoiceOpen&&pdVoiceOpen()};
  $("nvMute").onclick=()=>{muted=!muted;$("nvMute").textContent=muted?"Muted":"Voice";if(muted)try{speechSynthesis.cancel();window.PDTTS&&PDTTS.stop()}catch(e){}};
  $("nvView").onclick=()=>{follow=!follow;setRot(rot);$("nvView").textContent=follow?"Whole route":"Follow me";if(!follow&&lay.route)map.fitBounds(lay.route.getBounds(),{padding:[30,30]});else if(lastFix)map.setView(lastFix,17)};
  $("nvRep").onclick=()=>{const m=nextMan();if(m)speak(m.d-lastD>80?"In "+sayDist(m.d-lastD)+", "+lc(instr(m)):instr(m))};
  $("nvEnd").onclick=()=>NAV.stop();}
function nextMan(){return pl&&pl.man.find(m=>m.d>lastD+5)}
function nextStop(){return main&&main.stops.find(s=>!s.done)}
function draw(){if(!window.L)return;if(!map){map=L.map("nvMap",{zoomControl:false,attributionControl:true}).setView(main.line[0],16);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);map.on("dragstart",()=>{follow=false;$("nvView").textContent="Follow me"})}
  Object.values(lay).forEach(l=>l&&map.removeLayer(l));lay={};
  lay.route=L.polyline(main.line,{color:"#1a73e8",weight:7,opacity:.85}).addTo(map);
  if(pl!==main)lay.join=L.polyline(pl.line,{color:"#f5b800",weight:7,dashArray:"8 8"}).addTo(map);
  lay.stops=L.layerGroup(main.stops.map(s=>L.marker([s.lat,s.lng],{icon:L.divIcon({className:"nv-pin"+(s.done?" done":""),html:String(s.n),iconSize:[30,30]})}))).addTo(map);
  map.invalidateSize();if(!lastFix&&$("nvMap").clientHeight>0)map.fitBounds(lay.route.getBounds(),{padding:[30,30]})}
function setBanner(){const m=nextMan(),s=nextStop();
  if(pl!==main&&rejoin){$("nvAr").textContent=m?arrow(m.type):"⬆"}
  if(m){$("nvAr").textContent=arrow(m.type);$("nvDist").textContent=rnd(Math.max(0,m.d-lastD));$("nvIns").textContent=pl!==main&&m.type==="end"?"Join the route":instr(m).replace(/onto (.*)$/,(x,n)=>"onto "+n)}
  $("nvStop").innerHTML=s?`<b>Stop ${s.n}${s.time?" · "+esc(s.time):""}</b><span>${esc(showName(s.label||""))}${pl===main?" · "+rnd(Math.max(0,s.d-mainD)):""}</span>`:"<b>All stops done</b>"}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let rot=0,prevP=null;
function sizeMap(){const w=$("nvMapW");if(!w)return;const d=NAV.north?0:Math.ceil(Math.hypot(w.clientWidth,w.clientHeight));w.style.setProperty("--d",d?d+"px":"100%");try{map&&map.invalidateSize()}catch(e){}}
function setRot(b){rot=b;const w=$("nvMap");if(w)w.style.setProperty("--rot",(NAV.north||!follow?0:-b)+"deg")}
function bear(a,b){const r=Math.PI/180,y=Math.sin((b[1]-a[1])*r)*Math.cos(b[0]*r),x=Math.cos(a[0]*r)*Math.sin(b[0]*r)-Math.sin(a[0]*r)*Math.cos(b[0]*r)*Math.cos((b[1]-a[1])*r);return Math.atan2(y,x)/r}
addEventListener("resize",()=>{if(NAV.active)sizeMap()});
function fix(lat,lng,acc){const p=[lat,lng];lastFix=p;
  if(prevP){const dm=Math.hypot((lat-prevP[0])*111320,(lng-prevP[1])*111320*Math.cos(lat*Math.PI/180));if(dm>8){let b=bear(prevP,p),d=((b-rot+540)%360)-180;setRot(rot+d);prevP=p}}else prevP=p;
  if(map)try{if(!lay.me)lay.me=L.circleMarker(p,{radius:10,color:"#fff",weight:3,fillColor:"#1a73e8",fillOpacity:1}).addTo(map);else lay.me.setLatLng(p);if(follow){const z=map.getZoom();map.setView(p,isFinite(z)?Math.max(z,16):17,{animate:false})}}catch(e){}
  if(routing)return;
  const hit=locate(pl,p,lastD-150,lastD+(pl===main&&mainD===0&&!NAV.started?pl.total:600));
  if(!hit)return;
  if(hit.off>(acc>40?80:45)){if(!NAV.started&&pl===main){if(!NAV.joining){NAV.joining=1;speak("Heading to the start of the route.");joinFrom(p,true).then(()=>{const m=nextMan();if(m)speak(m.d>80?"In "+sayDist(m.d)+", "+lc(instr(m)):instr(m))})}return}offN++;if(offN===3){if(pl===main)offRoute(p);else if(hit.off>120)joinFrom(p,true)}setBanner();return}
  offN=0;NAV.started=true;lastD=Math.max(lastD-20,hit.d);
  if(pl!==main){if(pl.total-lastD<25){pl=main;lastD=mainD=rejoin;rejoin=null;speak("You're back on the route.");draw()}else{announce();setBanner();return}}
  mainD=lastD;announce();setBanner()}
function stopTxt(s){return["Stop "+s.n+" coming up"+(s.side?" on the "+s.side:"")+(s.label?", "+sayName(s.label):""),"Stop "+s.n+(s.time?", "+s.time.replace(/\s*AM/i," a m").replace(/\s*PM/i," p m"):"")]}
let preK="";
function prepare(){try{const W=PDV.get().early?800:450,out=[],ms=pl?pl.man.filter(m=>m.d>lastD+5).slice(0,2):[];let k="";
  ms.forEach((m,i)=>{k+=m.d+",";if(m.type!=="end"&&m.type!=="straight"&&!m.a1&&(m.d-lastD)>150)out.push("In "+sayDist(W)+", "+lc(instr(m)));if(!m.a2)out.push(instr(m))});
  const s=pl===main&&nextStop();if(s&&PDV.get().stops){k+="s"+s.n;const st=stopTxt(s);if(!s.a1)out.push(st[0]);if(!s.a2)out.push(st[1])}
  if(!nextStop())out.push("That was the last stop.");
  if(k!==preK){preK=k;PDV.pre(out)}}catch(e){}}
function announce(){prepare();const m=nextMan();if(m){const dd=m.d-lastD;
    if(m.type!=="end"&&m.type!=="straight"){const W=PDV.get().early?800:450;if(dd<=W&&dd>150&&!m.a1){m.a1=1;speak("In "+sayDist(dd>W-150?W:dd)+", "+lc(instr(m)))}if(dd<=60&&!m.a2){m.a1=1;m.a2=1;speak(instr(m))}}
    else if(m.type==="straight"&&dd<=60&&!m.a2){m.a2=1;speak(instr(m))}
    else if(m.type==="end"&&pl!==main&&dd<=40&&!m.a2){m.a2=1}}
  if(pl===main){for(const s of main.stops){if(s.done)continue;const dd=s.d-mainD;
      if(dd<=250&&dd>60&&!s.a1){s.a1=1;if(PDV.get().stops)speak(stopTxt(s)[0])}
      if(dd<=25&&!s.a2){s.a1=s.a2=1;if(PDV.get().stops)speak(stopTxt(s)[1]);}
      if(dd<-30||(s.a2&&dd<-10)){s.done=1;try{draw()}catch(e){}const nx=nextStop();if(!nx&&!NAV.fin){NAV.fin=1;speak("That was the last stop.")}}
      break}
    const end=pl.man[pl.man.length-1];if(pl.total-lastD<30&&!end.a2){end.a2=1;speak(instr(end))}}}
async function offRoute(p){speak("You're off the route. Finding the way back.");await joinFrom(p,false)}
async function joinFrom(p,quiet){if(!navigator.onLine){$("nvIns").textContent="Off route. No internet, so head back to the blue line.";return}
  routing=true;try{const target=Math.min(main.total,Math.max(mainD,0)+(NAV.started?80:0));const tp=main.at(target);const legs=await osrm([p,tp]);legs.push(["",[tp]]);
    pl=build(legs,[]);rejoin=target;lastD=0;offN=0;draw();const m=nextMan();if(m&&!quiet)speak(m.d>80?"In "+sayDist(m.d)+", "+lc(instr(m)):instr(m));setBanner()}
  catch(e){$("nvIns").textContent="Couldn't get directions back. Head back to the blue line."}routing=false}


/* ---- dark map at night or in dark mode ---- */
function sunUp(lat,lng,d){d=d||new Date();const rad=Math.PI/180,J=d/864e5+2440587.5-2451545,M=(357.5291+0.98560028*J)%360,C=1.9148*Math.sin(M*rad)+0.02*Math.sin(2*M*rad),L=(M+C+282.9372)%360,
  dec=Math.asin(Math.sin(L*rad)*Math.sin(23.44*rad)),ra=Math.atan2(Math.sin(L*rad)*Math.cos(23.44*rad),Math.cos(L*rad)),st=(280.16+360.9856235*J+lng)*rad,H=st-ra,
  alt=Math.asin(Math.sin(lat*rad)*Math.sin(dec)+Math.cos(lat*rad)*Math.cos(dec)*Math.cos(H));return alt/rad>-0.83}
function mapDark(p){const m=document.documentElement.dataset.mode;let L={};try{L=JSON.parse(localStorage.getItem("pd_look")||"{}")}catch(e){}
  if(L.mode==="light")return false;if(L.mode==="dark")return true;if(m==="dark")return true;const q=p||lastFix;return q?!sunUp(q[0],q[1]):false}
function setMapDark(){const n=$("nav");if(n)n.classList.toggle("dark",mapDark())}
setInterval(()=>{if(NAV.active)setMapDark()},60000);
NAV.sayName=sayName;NAV.build=build;NAV.osrm=osrm;
NAV.start=async function(opt){ // opt:{title, legs?, waypoints?:[[lat,lng]], stops:[{lat,lng,label,time}], simulate?}
  ui();NAV.log=[];NAV.fin=0;NAV.started=false;NAV.joining=0;title=opt.title||"";$("nav").classList.add("on");$("nvIns").textContent="Getting the route…";$("nvDist").textContent="";
  let legs=opt.legs;
  if(!legs||!legs.length){const pts=(opt.waypoints||opt.stops.map(s=>[s.lat,s.lng]));try{legs=await osrm(pts)}catch(e){$("nvIns").textContent="Couldn't get a route: "+e.message+". Check your internet.";return false}}
  try{const ns=window.PDNS?PDNS():{};$("nav").classList.toggle("big",!!ns.big);NAV.north=ns.view==="north";sizeMap();setRot(0)}catch(e){}
  main=build(legs,opt.stops,opt.ref);pl=main;lastD=0;mainD=0;offN=0;rejoin=null;follow=true;$("nvView").textContent="Whole route";NAV.active=true;NAV.plan=main;
  setTimeout(()=>{draw();map&&map.invalidateSize()},50);setMapDark();setBanner();
  try{lock=await navigator.wakeLock?.request("screen")}catch(e){}
  speak("Starting "+(title||"the route")+". "+main.stops.length+" stops.",{wait:15000});setTimeout(prepare,0);
  if(opt.simulate){let d=0;const sp=opt.speed||12;sim=setInterval(()=>{d+=sp;if(d>main.total+40){clearInterval(sim);sim=null;return}const q=main.at(Math.min(d,main.total));fix(q[0],q[1],5)},opt.tick||1000)}
  else if(navigator.geolocation){watch=navigator.geolocation.watchPosition(ps=>fix(ps.coords.latitude,ps.coords.longitude,ps.coords.accuracy),err=>{$("nvIns").textContent=err.code===1?"Location is blocked. Allow location for this app in your phone settings.":"Waiting for GPS…"},{enableHighAccuracy:true,maximumAge:1000,timeout:20000})}
  else $("nvIns").textContent="This phone doesn't share its location with the app.";
  return true};
NAV.fix=fix;
NAV.stop=function(){NAV.active=false;try{window.PDTTS&&PDTTS.stop()}catch(e){}if(watch!=null)navigator.geolocation.clearWatch(watch);watch=null;if(sim)clearInterval(sim);sim=null;try{speechSynthesis.cancel()}catch(e){}lock?.release?.();lock=null;$("nav")?.classList.remove("on");onEndCb&&onEndCb()};
NAV.onEnd=f=>{onEndCb=f};
window.NAV=NAV;
})();
