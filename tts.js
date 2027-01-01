/* Built-in voices: natural speech (Kokoro, Apache-2.0) made on the phone. Works offline once downloaded.
   Engine files are in ./tts2/. The voice model is downloaded once from huggingface and kept on the phone. */
window.PDTTS=(function(){
  const BASE=new URL("tts2/",location.href).href;
  const REPO="onnx-community/Kokoro-82M-v1.0-ONNX";
  const HFR="https://huggingface.co/"+REPO+"/resolve/main/";
  const MODEL=HFR+"onnx/model_quantized.onnx";
  const VOICES=[["m-warm","Warm","male","am_echo"],["m-crisp","Crisp","male","am_liam"],["m-bright","Bright","male","am_fenrir"],["m-flat","Flat","male","bm_george"],
                ["f-warm","Warm","female","af_kore"],["f-crisp","Crisp","female","af_sarah"],["f-bright","Bright","female","af_heart"],["f-flat","Flat","female","af_sky"]]
    .map(([id,label,gender,k])=>({id,label,gender,k}));
  const OLD={"m-calm":"m-flat","m-clear":"m-crisp","f-calm":"f-flat","f-clear":"f-crisp"};
  const vox=id=>VOICES.find(v=>v.id===(OLD[id]||id))||VOICES[4];
  let modP=null,ttsP=null,cur=null,busy=Promise.resolve();
  const log=(...a)=>{try{console.log("[tts]",...a)}catch(e){}};
  function mod(){return modP||(modP=import(BASE+"kokoro.web.js").then(m=>{m.env.wasmPaths=BASE;return m}).catch(e=>{modP=null;throw e}))}
  async function isReady(){try{const c=await caches.open("transformers-cache");if(!(await c.match(MODEL)))return false;
      const v=await caches.open("kokoro-voices");for(const x of VOICES)if(!(await v.match(HFR+"voices/"+x.k+".bin")))return false;return true}catch(e){return false}}
  function engine(onp){return ttsP||(ttsP=(async()=>{const m=await mod();const files={};
      const t=await m.KokoroTTS.from_pretrained(REPO,{dtype:"q8",device:"wasm",progress_callback:p=>{
        if(p&&p.status==="progress"&&p.file){files[p.file]=[p.loaded||0,p.total||0];let a=0,b=0;for(const k in files){a+=files[k][0];b+=files[k][1]}onp&&onp(a,b)}}});
      return t})().catch(e=>{ttsP=null;throw e}))}
  async function getVoices(){const c=await caches.open("kokoro-voices");for(const x of VOICES){const u=HFR+"voices/"+x.k+".bin";if(await c.match(u))continue;
      const r=await fetch(u);if(!r.ok)throw new Error("voice "+r.status);await c.put(u,r)}}
  /* made speech is kept so repeats and prepared directions play right away */
  const made=new Map(),MAX=60;
  const key=(t,v,r)=>v+"|"+(+r||1).toFixed(2)+"|"+t;
  /* one sentence is made at a time; a sentence that has to be said now jumps ahead of prepared ones */
  const jobs=[];let working=false;
  async function pump(){if(working)return;working=true;
    while(jobs.length){const i=jobs.findIndex(j=>j.urgent);const j=jobs.splice(i<0?0:i,1)[0];
      try{const t=await engine();const a=await t.generate(j.text,{voice:j.v.k,speed:j.speed});j.res({pcm:a.audio,sr:a.sampling_rate})}catch(e){j.rej(e)}}
    working=false}
  function synth(text,voiceId,rate,urgent){const v=vox(voiceId),k=key(text,v.id,rate);
    if(made.has(k)){const p=made.get(k);if(urgent&&p.job)p.job.urgent=true;return p}
    let job;const p=new Promise((res,rej)=>{job={text,v,speed:Math.max(.6,Math.min(1.6,+rate||1)),urgent:!!urgent,res,rej}});p.job=job;p.then(()=>{p.job=null},()=>{});
    jobs.push(job);made.set(k,p);p.catch(()=>made.delete(k));if(made.size>MAX)made.delete(made.keys().next().value);pump();return p}
  function prefetch(list,voiceId,rate){(list||[]).forEach(t=>{if(t)synth(t,voiceId,rate,false).catch(()=>{})})}
  function has(text,voiceId,rate){const p=made.get(key(text,vox(voiceId).id,rate));return !!(p&&!p.job)}
  function play({pcm,sr},vol,ac){return new Promise(res=>{try{const A=ac||new (window.AudioContext||window.webkitAudioContext)();if(A.state==="suspended")A.resume();
    const b=A.createBuffer(1,pcm.length,sr);b.copyToChannel(pcm instanceof Float32Array?pcm:Float32Array.from(pcm),0);
    const src=A.createBufferSource(),g=A.createGain();g.gain.value=vol??1;src.buffer=b;src.connect(g).connect(A.destination);cur=src;src.onended=()=>{if(cur===src)cur=null;res()};src.start()}catch(e){res()}})}
  function stop(){try{cur&&cur.stop()}catch(e){}cur=null}
  /* speak: newest message wins (like the phone voice's cancel) */
  let gen=0,playQ=Promise.resolve();
  function speak(text,{voice,rate,vol,ac,before,late,wait}={}){const my=++gen;stop();const p=synth(text,voice,rate,true);
    const job=playQ.then(async()=>{let a;if(late){let tm;a=await Promise.race([p,new Promise(r=>{tm=setTimeout(()=>r(null),wait||3000)})]);clearTimeout(tm);
        if(!a){if(my===gen){gen++;late()}return}}else a=await p;
      if(my!==gen)return;if(before)await before();if(my!==gen)return;await play(a,vol,ac)});
    playQ=job.catch(e=>log(e));return job}
  /* voices saved under the older names */
  try{const s=JSON.parse(localStorage.getItem("pd_voice")||"{}");const o=s.uri&&s.uri.slice(4);if(o&&OLD[o]){s.uri="app:"+OLD[o];localStorage.setItem("pd_voice",JSON.stringify(s))}}catch(e){}
  return {VOICES,isReady,speak,stop,synth,prefetch,has,
    download:async onp=>{await engine(onp);await getVoices();return true},
    remove:async()=>{try{await caches.delete("transformers-cache");await caches.delete("kokoro-voices")}catch(e){}ttsP=null;made.clear()}};
})();
