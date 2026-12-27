/* Read aloud: makes speech on the device, plays it at any pace without changing its pitch, and reports where it is. */
export{line}from'./speakable.js';
const HERE=new URL('./',import.meta.url).href,STORE='read-voice-1',RATE=24000;
const HF='https://huggingface.co/spaces/KevinAHM/pocket-tts-web/resolve/d0c0c79b7712256a32d691c67f20b8ae2e020d00/onnx/english_2026-04/';
export const VOICES={alba:['Alba','Conversational',183],marius:['Marius','Light and quick',203],javert:['Javert','Deep and unhurried',135],fantine:['Fantine','Bright',178],eponine:['Eponine','Even',165],azelma:['Azelma','Clear and measured',153]};
const BIG={main:['flow_lm_main_int8.onnx',76341079,'f9bd8106b79a0192c1c43399ab938fb24900a95c1c599870d75a884e99000116'],dec:['mimi_decoder_int8.onnx',22684077,'3630450a3297a101792a6ac66619ebc70ab916b265e6220c2afaef8b1673f925'],embed:['text_conditioner_int8.onnx',16388384,'24c0642bff11a4e1435c004d0c2aa6c68e093fadfa35f0f0dba849ac67f25ac3'],flow:['flow_lm_flow_int8.onnx',9962530,'3dd781ee5abee9e195320bf0106bebd6372a852b3b36352524ee78b40554635d']};
const ORT=[HERE+'ort.wasm',11241642];
export const SIZE=Object.values(BIG).reduce((a,b)=>a+b[1],ORT[1])+3.4e6;
export async function ready(){try{const c=await caches.open(STORE);for(const u of[ORT[0],...Object.values(BIG).map(b=>HF+b[0])])if(!await c.match(u))return false;return true}catch{return false}}
export const remove=()=>caches.delete(STORE);
export async function download(voice,progress,signal){
  const c=await caches.open(STORE),L=[[ORT[0],ORT[1]],[HERE+voice+'.bin',0],...Object.values(BIG).map(([f,n,h])=>[HF+f,n,h])];let done=0;
  for(const[u,n,h]of L){
    if(await c.match(u)){done+=n;progress(done/SIZE);continue}
    const r=await fetch(u,{signal,cache:'no-store'});if(!r.ok||!r.body)throw Error('network');const rd=r.body.getReader(),parts=[];let got=0;
    for(;;){const{value,done:end}=await rd.read();if(end)break;parts.push(value);got+=value.length;progress(Math.min(1,(done+got)/SIZE))}
    const b=new Blob(parts);if(n&&b.size!==n)throw Error('incomplete');
    if(h){const d=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');if(d!==h)throw Error('damaged')}
    await c.put(u,new Response(b,{headers:{'content-type':'application/octet-stream','content-length':b.size}}));done+=n||got}
  progress(1)}

/* time-stretch by overlapping matched slices (WSOLA) */
export class Stretch{
  constructor(){this.H=360;this.S=200;this.win=Float32Array.from({length:720},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/720));this.reset()}
  reset(){this.buf=new Float32Array(0);this.pos=0;this.prev=-1;this.tail=new Float32Array(this.H)}
  push(x,rate){
    const{H,S,win}=this,b=new Float32Array(this.buf.length+x.length);b.set(this.buf);b.set(x,this.buf.length);const out=[];
    while(this.pos+S+2*H+H<b.length){
      let at=Math.round(this.pos);
      if(this.prev>=0){const want=this.prev+H;let best=-1e9,lo=Math.max(0,at-S),hi=at+S;
        const score=(k,st)=>{let c=0,e=1e-6;for(let i=0;i<H;i+=st){c+=b[want+i]*b[k+i];e+=b[k+i]*b[k+i]}return c/Math.sqrt(e)};
        for(let k=lo;k<=hi;k+=8){const v=score(k,4);if(v>best){best=v;at=k}}const m=at;best=-1e9;for(let k=Math.max(0,m-7);k<=m+7;k++){const v=score(k,2);if(v>best){best=v;at=k}}}
      const o=new Float32Array(H);for(let i=0;i<H;i++){o[i]=this.tail[i]+b[at+i]*win[i];this.tail[i]=b[at+H+i]*win[H+i]}
      out.push(o);this.prev=at;this.pos+=H*rate}
    const cut=Math.max(0,Math.min(Math.floor(this.pos)-S-1,this.prev));if(cut>0){this.buf=b.slice(cut);this.pos-=cut;this.prev-=cut}else this.buf=b;
    const r=new Float32Array(out.length*H);out.forEach((o,i)=>r.set(o,i*H));return r}}

/* seconds of actual speech up to each 20 ms step, so words don't advance during silences */
export function voiced(l){
  const e=l.env,n=e.length;if(l.vn===n)return l.v;let top=.05;for(const x of e)top=Math.max(top,x);const on=e.map(x=>x>.035*top);
  for(let i=0,p=-1;i<n;i++)if(on[i]){if(p>=0&&i-p<=6)for(let j=p+1;j<i;j++)on[j]=true;p=i}
  const v=new Float32Array(n);let s=0;for(let i=0;i<n;i++){if(on[i])s+=.02;v[i]=s}l.vn=n;return l.v=v}

export class Voice{
  constructor(on){this.on=on;this.rate=1;this.speed=0;this.lines=[];this.at=0;this.off=0;this.marks=[];this.src=new Set;this.st=new Stretch;this.run=false;this.wait=false}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(!this.ctx||this.ctx.state==='closed'){const A=window.AudioContext||window.webkitAudioContext;try{this.ctx=new A({sampleRate:RATE,latencyHint:'playback'})}catch{this.ctx=new A}
      this.ctx.onstatechange=()=>{if(this.run&&this.ctx.state==='interrupted'){this.on.stopped?.()}}}
    if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})}
  load(voice){
    if(this.loading)return this.loading;
    return this.loading=new Promise((ok,no)=>{
      const w=this.w=new Worker(new URL('worker.js',import.meta.url),{type:'module'});w.onerror=()=>{this.drop();no(Error('worker'))};
      w.onmessage=({data:d})=>{
        if(d.t==='step')this.on.step?.(d.n);if(d.t==='ready')ok();if(d.t==='fail'){this.drop();no(Error(d.error))}
        const l=this.lines.find(l=>l.id===d.id);if(!l)return;
        if(d.t==='pcm'){l.pcm.push(d.pcm);l.n+=d.pcm.length;for(let i=0;i+480<=d.pcm.length;i+=480){let e=0;for(let j=i;j<i+480;j++)e+=d.pcm[j]**2;l.env.push(Math.sqrt(e/480))}}
        if(d.t==='end'){l.done=true;if(d.error)l.error=true;if(d.took>.2){const g=d.sec/d.took;this.speed=this.speed?.7*this.speed+.3*g:g}this.on.made?.(l)}};
      w.postMessage({t:'load',cache:STORE,here:HERE,voice,urls:Object.fromEntries(Object.entries(BIG).map(([k,b])=>[k,HF+b[0]]))})})}
  drop(){this.w?.terminate();this.w=null;this.loading=null;this.ctx?.close().catch(()=>{});this.ctx=null}
  clear(){this.w?.postMessage({t:'clear'});for(const s of this.src){s.onended=null;try{s.stop()}catch{}}this.src.clear();this.lines=[];this.at=this.off=0;this.marks=[];this.st.reset();this.next=0;this.fresh=true}
  /* l: {id, text, gap: seconds of silence after} */
  add(l,voice){Object.assign(l,{pcm:[],env:[],n:0,done:false});this.lines.push(l);this.w.postMessage({t:'say',id:l.id,text:l.text,voice,first:this.lines.length===1})}
  ahead(){let s=0;for(let i=this.at;i<this.lines.length;i++)s+=this.lines[i].n;return(s-this.off)/RATE}
  waiting(){return this.lines.slice(this.at).filter(l=>!l.done).length}
  /* move within speech that already exists; f is how far into the line */
  jump(l,f){const i=this.lines.indexOf(l);if(i<0||!l.done||!l.n)return false;for(const s of this.src){s.onended=null;try{s.stop()}catch{}}this.src.clear();this.at=i;this.off=Math.floor(l.n*f);this.marks=[];this.st.reset();this.next=0;this.fresh=true;return true}
  play(){this.unlock();this.run=true;clearInterval(this.iv);this.iv=setInterval(()=>this.fill(),50);this.fill();this.tick()}
  pause(){this.run=false;clearInterval(this.iv);cancelAnimationFrame(this.raf);this.ctx?.suspend().catch(()=>{})}
  /* slow down a little rather than stop if the device can't make speech this fast */
  pace(l){const target=l?.rate??this.rate,a=this.ahead(),left=this.lines.at(-1)?.done;return this.speed&&!left&&a<7&&this.speed*.92<target?Math.max(.55,this.speed*.92):target}
  take(n){const l=this.lines[this.at],o=new Float32Array(Math.min(n,l.n-this.off));let k=0,p=0;for(const c of l.pcm){if(k<o.length&&this.off+k<p+c.length){const s=this.off+k-p,m=Math.min(c.length-s,o.length-k);o.set(c.subarray(s,s+m),k);k+=m}p+=c.length}return o}
  fill(){
    const c=this.ctx;if(!this.run||!c||c.state!=='running')return;
    if(this.next<c.currentTime+.02){ // nothing queued: starting, or ran dry
      if(this.at>=this.lines.length&&this.lines.length&&this.on.more?.()===false)return this.on.finished?.();
      const a=this.ahead(),l=this.lines[this.at],need=this.fresh?.7:this.speed&&this.speed<this.rate?2.5:1;
      if(!l||a<need&&!l.done){if(!this.wait){this.wait=true;this.on.wait?.(true)}return}
      this.next=c.currentTime+.08}
    if(this.wait){this.wait=false;this.on.wait?.(false)}this.fresh=false;
    while(this.next<c.currentTime+.55){
      const l=this.lines[this.at];if(!l)break;const r=this.now=this.pace(l);let x,m;
      if(this.off<l.n){x=this.take(Math.round(RATE*.16*r));m={l,a:this.off};this.off+=x.length;m.b=this.off}
      else if(l.done){x=new Float32Array(Math.round(RATE*Math.max(.09,l.gap)));m={l,a:l.n,b:l.n,over:true};this.at++;this.off=0}
      else break;
      const y=this.st.push(x,r);if(!y.length){if(m.over)this.marks.push({...m,t:this.next,d:0});continue}
      const b=c.createBuffer(1,y.length,RATE);b.copyToChannel(y,0);const s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(this.next);this.src.add(s);s.onended=()=>this.src.delete(s);
      this.marks.push({...m,t:this.next,d:b.duration});this.next+=b.duration}}
  tick(){
    if(!this.run)return;this.raf=requestAnimationFrame(()=>this.tick());const c=this.ctx,t=c.currentTime-(c.outputLatency||0);
    while(this.marks.length>1&&this.marks[1].t<=t)this.marks.shift();const m=this.marks[0];if(!m||m.t>t)return;
    const f=m.d?Math.min(1,(t-m.t)/m.d):1,s=m.a+(m.b-m.a)*f;const v=voiced(m.l);this.on.pos?.(m.l,v[Math.min(v.length-1,Math.floor(s/480))]||0,m.l.done?v[v.length-1]:0);
    if(this.at>40){const k=this.lines.indexOf(m.l);if(k>20){this.lines.splice(0,k-5);this.at-=k-5}}}
}

/* the device's own voice: rougher, but instant.
   iPhones need care here: speech asked for right after a cancel is dropped without any event, a synthesizer can be left
   paused, and Silent Mode mutes it unless the page is already playing media. */
function hush(){ // half a second of silence, looped, as a WAV
  const n=4000,b=new Uint8Array(44+n).fill(128),v=new DataView(b.buffer),w=(o,t)=>[...t].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
  w(0,'RIFF');v.setUint32(4,36+n,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,'data');v.setUint32(40,n,true);
  const a=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'})));a.loop=true;a.setAttribute('playsinline','');return a}
export class Phone{
  constructor(on){this.on=on;this.rate=1;this.q=[];this.run=false;this.k=0;this.cut=-1e4}
  static ok(){return'speechSynthesis'in window}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(navigator.maxTouchPoints>0){clearTimeout(this.off);this.bed??=hush();this.bed.play().catch(()=>{})}}
  load(){return Promise.resolve()}
  cancel(){const s=speechSynthesis;if(s.speaking||s.pending){s.cancel();this.cut=performance.now()}}
  clear(){this.k++;clearTimeout(this.wd);clearTimeout(this.later);clearInterval(this.iv);this.q=[];this.cur=null;this.cancel()}
  add(l){l.done=true;this.q.push(l);if(this.run&&!this.cur)this.go()}
  ahead(){return this.q.length*8}waiting(){return this.q.length}
  play(){this.run=true;if(!this.cur)this.go()}
  pause(){this.run=false;this.clear();clearTimeout(this.off);this.off=setTimeout(()=>this.bed?.pause(),600)}
  drop(){this.pause()}
  go(){const l=this.cur=this.q.shift();if(!l){if(this.on.more?.()===false)this.on.finished?.();return}this.say(l,0)}
  say(l,tries){
    const k=this.k,since=performance.now()-this.cut;
    if(since<260){this.later=setTimeout(()=>{if(k===this.k)this.say(l,tries)},260-since);return}
    const s=speechSynthesis,u=new SpeechSynthesisUtterance(l.text),mine=()=>k===this.k&&this.keep===u;u.lang='en-US';u.rate=Math.max(.5,Math.min(3,this.rate));
    // the system picks the voice; naming one that isn't really installed is silent, so only try that last
    if(tries>1){const vs=s.getVoices().filter(v=>/^en[-_]US/i.test(v.lang)),v=vs.find(v=>/samantha/i.test(v.name))||vs.find(v=>v.localService)||vs[0];if(v)u.voice=v}
    let begun=0,real=false;const est=l.text.length/15/u.rate*1000;
    const start=()=>{if(!mine()||begun)return;begun=performance.now();clearTimeout(this.wd);this.on.pos?.(l,0,1);clearInterval(this.iv);this.iv=setInterval(()=>{if(!mine())return;if(!real)this.on.pos?.(l,Math.min(.98,(performance.now()-begun)/est),1)},120)};
    const next=()=>{if(!mine())return;clearInterval(this.iv);clearTimeout(this.wd);this.on.made?.(l);if(this.run)this.go()};
    u.onstart=start;u.onboundary=e=>{if(!mine())return;start();if(e.name&&e.name!=='word')return;real=true;this.on.pos?.(l,e.charIndex/l.text.length,1)};
    u.onend=()=>{if(begun)next()};u.onerror=e=>{if(mine()&&begun&&!/interrupt|cancel/.test(e.error||''))next()};
    this.keep=u;if(s.paused)s.resume();s.speak(u);clearTimeout(this.wd);
    this.wd=setTimeout(()=>{if(!mine()||begun)return;s.cancel();this.cut=performance.now();this.keep=null;if(tries<2)this.say(l,tries+1);else{this.run=false;this.on.silent?.()}},1800)}
}
