/* On-device speech with Pocket TTS (Kyutai, CC BY 4.0).
   Adapted from the Pocket TTS web demo by KevinAHM (Apache 2.0): English only, one line at a time,
   its own tokenizer, and a language model that keeps only the state it needs instead of copying all of it each step. */
import * as ort from './ort.min.mjs';
const post=(m,t)=>self.postMessage(m,t||[]);
const RATE=24000,DIM=32,COND=1024,EMBED_AT=171;
let main,flow,dec,embed,tok,decSpec,voices={},queue=[],epoch=0,busy=false,up=false,files;

/* tokenizer: unigram pieces, best path */
let pieces,maxLen=0;
function loadTok(t){pieces=new Map;const special=new Set(t.t);t.p.forEach((p,i)=>{if(!special.has(i)){pieces.set(p,[i,t.s[i]]);maxLen=Math.max(maxLen,p.length)}});tok={bytes:t.p.indexOf('<0x00>')}}
function encode(text){
  const s=[...('\u2581'+text.trim().replace(/\s+/g,'\u2581'))],n=s.length,best=new Float64Array(n+1).fill(-Infinity),back=Array(n+1);best[0]=0;
  for(let i=0;i<n;i++){if(best[i]===-Infinity)continue;let w='',one=false;
    for(let j=i+1;j<=n&&j-i<=maxLen;j++){w+=s[j-1];const p=pieces.get(w);if(!p)continue;if(j===i+1)one=true;const v=best[i]+p[1];if(v>best[j]){best[j]=v;back[j]=[i,[p[0]]]}}
    if(!one){const v=best[i]-30;if(v>best[i+1]){best[i+1]=v;back[i+1]=[i,[...new TextEncoder().encode(s[i])].map(b=>tok.bytes+b)]}}}
  const out=[];for(let i=n;i>0;i=back[i][0])out.unshift(...back[i][1]);return out}

const f16=h=>{const s=h>>15?-1:1,e=h>>10&31,m=h&1023;return e?s*2**(e-15)*(1+m/1024):s*2**-14*m/1024};
let HT;function half(buf){HT??=Float32Array.from({length:65536},(_,i)=>f16(i));const u=new Uint16Array(buf),o=new Float32Array(u.length);for(let i=0;i<u.length;i++)o[i]=HT[u[i]];return o}
const T=(t,d,s)=>new ort.Tensor(t,d,s);

async function load({cache,urls,here}){
  const c=await caches.open(cache),get=async(u,as)=>{const r=await c.match(u);if(!r)throw Error('missing '+u);return r[as]()};
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=await get(here+'ort.wasm','arrayBuffer');
  const near=async(f,as)=>{const x=await fetch(here+f);if(!x.ok)throw Error('missing '+f);return x[as]()};
  loadTok(await near('tok.json','json'));decSpec=await near('decoder.json','json');files={c,here};
  const o={executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:true};
  embed=new Float32Array((await get(urls.embed,'arrayBuffer')).slice(EMBED_AT,EMBED_AT+4001*COND*4));
  flow=await ort.InferenceSession.create(new Uint8Array(await get(urls.flow,'arrayBuffer')),o);post({t:'step',n:1});
  dec=await ort.InferenceSession.create(new Uint8Array(await get(urls.dec,'arrayBuffer')),o);post({t:'step',n:2});
  main=await ort.InferenceSession.create(new Uint8Array(await near('main.onnx','arrayBuffer')),{...o,externalData:[{path:'weights.bin',data:new Uint8Array(await get(urls.main,'arrayBuffer'))}]});
  ort.env.wasm.wasmBinary=undefined}

async function voice(v){
  if(voices[v])return voices[v];
  let r=await files.c.match(files.here+v+'.bin');if(!r){const u=files.here+v+'.bin',x=await fetch(u);if(!x.ok)throw Error('voice');await files.c.put(u,x.clone());r=x}
  const a=half(await r.arrayBuffer()),per=a.length/6;voices={[v]:{len:per/2048,layers:Array.from({length:6},(_,i)=>a.subarray(i*per,(i+1)*per))}};return voices[v]}

const yieldNow=()=>new Promise(r=>setTimeout(r,0));
/* one line of speech, handed over in pieces as it is made */
async function speak(job,mine){
  const v=await voice(job.voice),ids=encode(job.text),nv=v.len,cap=nv+ids.length+520,ROW=1024;
  // state per layer: [2, 1, length, 16, 64], held here and passed as exactly what is in use
  const K=v.layers.map(l=>{const k=new Float32Array(cap*ROW),w=new Float32Array(cap*ROW);k.set(l.subarray(0,nv*ROW));w.set(l.subarray(nv*ROW));return[k,w]});let len=nv;
  const none=new Float32Array(0),off={};
  async function step(seq,txt,n){
    const f={sequence:seq,text_embeddings:txt};
    for(let i=0;i<6;i++){const a=new Float32Array(2*len*ROW);a.set(K[i][0].subarray(0,len*ROW));a.set(K[i][1].subarray(0,len*ROW),len*ROW);const b='state_'+3*i;f[b]=T('float32',a,[2,1,len,16,64]);f['state_'+(3*i+1)]=T('float32',none,[0]);f['state_'+(3*i+2)]=T('int64',BigInt64Array.of(BigInt(len)),[1])}
    const r=await main.run(f);
    for(let i=0;i<6;i++){const d=r['out_state_'+3*i+'_n'].data;K[i][0].set(d.subarray(0,n*ROW),len*ROW);K[i][1].set(d.subarray(n*ROW),len*ROW)}
    len+=n;return r}
  const te=new Float32Array(ids.length*COND);ids.forEach((t,i)=>te.set(embed.subarray(t*COND,(t+1)*COND),i*COND));
  const E0=T('float32',none,[1,0,DIM]),T0=T('float32',none,[1,0,COND]);
  await step(E0,T('float32',te,[1,ids.length,COND]),ids.length);
  let ds={};for(const[i,,ty,sh,fill]of decSpec){const n=sh.reduce((a,b)=>a*b,1);ds[i]=T(ty,ty==='int64'?new BigInt64Array(n):ty==='bool'?new Uint8Array(n).fill(fill==='ones'?1:0):new Float32Array(n).fill(fill==='nan'?NaN:fill==='ones'?1:0),sh)}
  const S=T('float32',Float32Array.of(0),[1,1]),U=T('float32',Float32Array.of(1),[1,1]),std=Math.sqrt(job.temp??.45);
  const after=job.text.split(/\s+/).length<=4?3:1;let x=T('float32',new Float32Array(DIM).fill(NaN),[1,1,DIM]),pend=[],end=-1,sent=0,limit=Math.min(500,40+ids.length*9);
  for(let k=0;k<limit;k++){
    if(k%3===0){await yieldNow();if(mine!==epoch)return}
    const r=await step(x,T0,1);if(end<0&&r.eos_logit.data[0]>-4)end=k;const last=end>=0&&k>=end+after||k===limit-1;
    const l=new Float32Array(DIM);for(let i=0;i<DIM;i++){const u=1-Math.random(),q=Math.random();l[i]=Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*q)*std}
    const d=(await flow.run({c:r.conditioning,s:S,t:U,x:T('float32',l.slice(),[1,DIM])})).flow_dir.data;for(let i=0;i<DIM;i++)l[i]+=d[i];
    pend.push(l);x=T('float32',l,[1,1,DIM]);
    if(last||pend.length>=(sent?12:job.first?3:8)){
      const n=pend.length,z=new Float32Array(n*DIM);pend.forEach((p,i)=>z.set(p,i*DIM));pend=[];
      const o=await dec.run({latent:T('float32',z,[1,n,DIM]),...ds});for(const[i,q]of decSpec)ds[i]=o[q];
      const pcm=new Float32Array(o.audio_frame.data);sent+=pcm.length;if(mine!==epoch)return;post({t:'pcm',id:job.id,pcm},[pcm.buffer])}
    if(last)break}
  return sent}
async function pump(){
  if(busy||!up)return;busy=true;
  while(queue.length){const j=queue.shift(),e=epoch,t=performance.now();try{const n=await speak(j,e);if(e===epoch)post({t:'end',id:j.id,sec:n/RATE,took:(performance.now()-t)/1000})}catch(x){if(e===epoch)post({t:'end',id:j.id,sec:0,took:0,error:String(x)})}}
  busy=false}
self.onmessage=async({data:m})=>{
  if(m.t==='load')try{await load(m);await voice(m.voice);up=true;post({t:'ready'});pump()}catch(x){post({t:'fail',error:String(x)})}
  if(m.t==='say'){queue.push(m);pump()}
  if(m.t==='clear'){epoch++;queue=[]}
  if(m.t==='encode')post({t:'ids',ids:m.texts.map(encode)})};
