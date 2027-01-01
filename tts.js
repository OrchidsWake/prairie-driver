/* Built-in voices: natural speech made on the phone, works offline once downloaded.
   Engine files are in ./tts/, the voice pack is downloaded once from huggingface and kept. */
window.PDTTS=(function(){
  const BASE=new URL("tts/",location.href).href;
  const HF="https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx";
  const VOICES=[["m-warm","Warm","male",882],["m-clear","Crisp","male",42],["m-bright","Bright","male",102],["m-calm","Flat","male",48],
                ["f-warm","Warm","female",144],["f-clear","Crisp","female",708],["f-bright","Bright","female",702],["f-calm","Flat","female",252]]
    .map(([id,label,g,sid])=>({id,label,gender:g,sid}));
  const CACHE="pd-voices";
  let ortP=null,sessP=null,cfg=null,phonMod=null,queue=Promise.resolve(),cur=null;
  const log=(...a)=>{try{console.log("[tts]",...a)}catch(e){}};
  function loadOrt(){return ortP||(ortP=new Promise((res,rej)=>{if(window.ort)return res(window.ort);const s=document.createElement("script");s.src=BASE+"ort.wasm.min.js";
    s.onload=()=>{ort.env.wasm.wasmPaths=BASE;ort.env.wasm.numThreads=1;res(ort)};s.onerror=()=>{ortP=null;rej(new Error("engine"))};document.head.appendChild(s)}))}
  async function getBuf(url,onp){let c=null;try{c=await caches.open(CACHE);const hit=await c.match(url);if(hit)return await hit.arrayBuffer()}catch(e){}
    const r=await fetch(url);if(!r.ok)throw new Error("download "+r.status);const total=+(r.headers.get("Content-Length")||0);
    const rd=r.body&&r.body.getReader();if(!rd){const b=await r.arrayBuffer();try{c&&await c.put(url,new Response(b))}catch(e){}return b}
    const parts=[];let got=0;for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onp&&onp(got,total)}
    const blob=new Blob(parts);try{c&&await c.put(url,new Response(blob))}catch(e){}return await blob.arrayBuffer()}
  async function isReady(){try{const c=await caches.open(CACHE);return !!(await c.match(HF))&&!!(await c.match(HF+".json"))}catch(e){return false}}
  function session(onp){return sessP||(sessP=(async()=>{const o=await loadOrt();
      cfg=JSON.parse(new TextDecoder().decode(await getBuf(HF+".json")));
      const model=await getBuf(HF,onp);return await o.InferenceSession.create(model,{executionProviders:["wasm"]})})().catch(e=>{sessP=null;throw e}))}
  async function phonemes(text){const m=await import(BASE+"piper.js");
    return await new Promise((resolve,reject)=>{let done=false;
      m.createPiperPhonemize({print:l=>{if(done)return;try{done=true;resolve(JSON.parse(l).phoneme_ids)}catch(e){reject(e)}},printErr:()=>{},
        locateFile:f=>f.endsWith(".wasm")?BASE+"piper_phonemize.wasm":f.endsWith(".data")?BASE+"piper_phonemize.data":f})
      .then(mod=>mod.callMain(["-l",(cfg&&cfg.espeak&&cfg.espeak.voice)||"en-us","--input",JSON.stringify([{text}]),"--espeak_data","/espeak-ng-data"])).catch(reject)})}
  async function synth(text,voiceId,rate){const v=VOICES.find(x=>x.id===voiceId)||VOICES[0];const s=await session();const o=window.ort;
    const ids=await phonemes(text);const inf=cfg.inference||{};
    const feeds={input:new o.Tensor("int64",BigInt64Array.from(ids.map(BigInt)),[1,ids.length]),input_lengths:new o.Tensor("int64",BigInt64Array.from([BigInt(ids.length)]),[1]),
      scales:new o.Tensor("float32",Float32Array.from([inf.noise_scale??.333,(inf.length_scale??1)/(rate||1),inf.noise_w??.333]),[3])};
    if(cfg.num_speakers>1||Object.keys(cfg.speaker_id_map||{}).length)feeds.sid=new o.Tensor("int64",BigInt64Array.from([BigInt(v.sid)]),[1]);
    const out=await s.run(feeds);return {pcm:out.output.data,sr:(cfg.audio&&cfg.audio.sample_rate)||22050}}
  function play({pcm,sr},vol,ac){return new Promise(res=>{try{const A=ac||new (window.AudioContext||window.webkitAudioContext)();if(A.state==="suspended")A.resume();
    const b=A.createBuffer(1,pcm.length,sr);b.copyToChannel(pcm instanceof Float32Array?pcm:Float32Array.from(pcm),0);
    const src=A.createBufferSource(),g=A.createGain();g.gain.value=vol??1;src.buffer=b;src.connect(g).connect(A.destination);cur=src;src.onended=()=>{if(cur===src)cur=null;res()};src.start()}catch(e){res()}})}
  function stop(){try{cur&&cur.stop()}catch(e){}cur=null}
  /* speak: newest message wins (like the phone voice's cancel) */
  let gen=0;
  function speak(text,{voice,rate,vol,ac,before}={}){const my=++gen;stop();
    const job=queue.then(async()=>{if(my!==gen)return;const a=await synth(text,voice,rate);if(my!==gen)return;if(before)await before();if(my!==gen)return;await play(a,vol,ac)});
    queue=job.catch(e=>{log(e)});return job}
  return {VOICES,isReady,download:onp=>session(onp).then(()=>true),speak,stop,synth,
    remove:async()=>{try{const c=await caches.open(CACHE);await c.delete(HF);await c.delete(HF+".json")}catch(e){}sessP=null}};
})();
