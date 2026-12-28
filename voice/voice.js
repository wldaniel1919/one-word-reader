/* Read aloud: the voice made on the device, and the device's own voice. Both are held to a real words-a-minute figure, pauses included. */
export{line}from'./speakable.js';
const HERE=new URL('./',import.meta.url).href,STORE='read-voice-2',RATE=24000;
const FILES=[['ort.wasm',11241642],['kitten.onnx',28660925],['voices.bin',614400]];
/* name, description, place in voices.bin, words a minute when made at speed 1 */
export const VOICES={luna:['Luna','Woman, lower',0,170],rosie:['Rosie','Woman, higher',1,170],jasper:['Jasper','Man, higher',2,185],hugo:['Hugo','Man, lower',3,185]};
export const SIZE=FILES.reduce((a,f)=>a+f[1],0);
export async function ready(){try{const c=await caches.open(STORE);for(const[f]of FILES)if(!await c.match(HERE+f))return false;return true}catch{return false}}
export const remove=()=>caches.delete(STORE);
export async function download(progress,signal){
  const c=await caches.open(STORE);let done=0;
  for(const[f,n]of FILES){
    if(!await c.match(HERE+f)){
      const r=await fetch(HERE+f,{signal,cache:'no-store'});if(!r.ok||!r.body)throw Error('network');const rd=r.body.getReader(),parts=[];let got=0;
      for(;;){const{value,done:end}=await rd.read();if(end)break;parts.push(value);got+=value.length;progress(Math.min(1,(done+got)/SIZE))}
      const b=new Blob(parts);if(b.size!==n)throw Error('incomplete');await c.put(HERE+f,new Response(b,{headers:{'content-type':'application/octet-stream','content-length':b.size}}))}
    done+=n;progress(done/SIZE)}}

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

/* learns how fast a voice really talks: seconds for each unit of text at normal speed, and how much text there is in a word */
class Pace{
  constructor(wpm){this.u=60/wpm/7.2;this.n=0;this.t=7.2*80;this.w=80}
  see(l,sec){if(!(l.tot>12&&sec>.4&&l.idx))return;const x=Math.max(.5*this.u,Math.min(2*this.u,sec/l.tot)),a=Math.min(1,l.tot/60)*(this.n++<2?.6:.3);this.u+=a*(x-this.u);this.t+=l.tot;this.w+=l.idx.length;if(this.w>900){this.t*=.5;this.w*=.5}}
  get wpm(){return 60/(this.u*this.t/this.w)}}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/* The voice made on the device. It stays clear up to a brisk talking speed, so lines are made no faster than that and the rest is done by time-stretching. */
const FAST=1.2,CURVE=.86;
export class Voice{
  constructor(on){this.on=on;this.wpm=180;this.speed=0;this.lines=[];this.at=0;this.off=0;this.marks=[];this.src=new Set;this.st=new Stretch;this.run=false;this.wait=false}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(!this.ctx||this.ctx.state==='closed'){const A=window.AudioContext||window.webkitAudioContext;try{this.ctx=new A({sampleRate:RATE,latencyHint:'playback'})}catch{this.ctx=new A}
      this.ctx.onstatechange=()=>{if(this.run&&this.ctx.state==='interrupted')this.on.stopped?.()}}
    if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})}
  load(){
    return this.loading??=new Promise((ok,no)=>{
      const w=this.w=new Worker(new URL('worker.js',import.meta.url),{type:'module'});w.onerror=()=>{this.drop();no(Error('worker'))};
      w.onmessage=({data:d})=>{
        if(d.t==='ready')ok();if(d.t==='fail'){this.drop();no(Error(d.error))}
        const l=d.t==='line'&&this.lines.find(l=>l.id===d.id);if(!l)return;
        l.pcm=d.pcm;l.n=d.pcm.length;l.words=d.at;l.done=true;l.error=!l.n;const s=l.n/RATE;if(d.took>.1&&s){const g=s/d.took;this.speed=this.speed?.7*this.speed+.3*g:g}
        if(s)this.pace.see(l,(s+l.gap)*l.sp**CURVE);this.on.made?.(l)};
      w.postMessage({t:'load',store:STORE,here:HERE})})}
  drop(){this.w?.terminate();this.w=null;this.loading=null;this.ctx?.close().catch(()=>{});this.ctx=null}
  quiet(){for(const s of this.src){s.onended=null;try{s.stop()}catch{}}this.src.clear();this.marks=[];this.st.reset();this.next=0;this.fresh=true}
  clear(){this.w?.postMessage({t:'clear'});this.quiet();this.lines=[];this.at=this.off=0}
  /* l: {id, text, gap: seconds of silence after} */
  add(l,voice){const v=VOICES[voice];if(this.who!==voice){this.who=voice;this.pace=new Pace(v[3])}
    l.sp=clamp((this.wpm/this.pace.wpm)**(1/CURVE),.75,FAST);l.n=0;l.done=false;this.lines.push(l);this.w.postMessage({t:'say',id:l.id,text:l.text,voice:v[2],speed:l.sp})}
  ahead(){let s=0;for(let i=this.at;i<this.lines.length;i++)s+=this.lines[i].n;return(s-this.off)/RATE}
  waiting(){return this.lines.slice(this.at).filter(l=>!l.done).length}
  /* where printed word j starts, in samples */
  start(l,j){return Math.round((l.words[l.k?.[j]??0]||0)*RATE)}
  /* move within speech that already exists */
  jump(l,j){const i=this.lines.indexOf(l);if(i<0||!l.n)return false;this.quiet();this.at=i;this.off=Math.min(l.n-1,this.start(l,j));return true}
  play(){this.unlock();this.run=true;clearInterval(this.iv);this.iv=setInterval(()=>this.fill(),50);this.fill();this.tick()}
  pause(){this.run=false;clearInterval(this.iv);cancelAnimationFrame(this.raf);this.ctx?.suspend().catch(()=>{})}
  /* how much to stretch: whatever the line still needs, or a little less while the device is catching up */
  rate(l){const r=clamp(this.wpm/(this.pace.wpm*l.sp**CURVE),.6,2.3),made=this.lines.at(-1)?.done;return this.speed&&!made&&this.ahead()<6&&this.speed*.94<r?Math.max(.85,this.speed*.94):r}
  fill(){
    const c=this.ctx;if(!this.run||!c||c.state!=='running')return;
    if(this.next<c.currentTime+.02){ // nothing queued: starting, or ran dry
      const l=this.lines[this.at];
      if(!l&&this.lines.length&&this.on.more?.()===false)return this.on.finished?.();
      if(!l?.done){if(!this.wait){this.wait=true;this.on.wait?.(true)}return}
      this.next=c.currentTime+.08}
    if(this.wait){this.wait=false;this.on.wait?.(false)}
    while(this.next<c.currentTime+.55){
      const l=this.lines[this.at];if(!l?.done)break;const r=this.now=this.rate(l);let x,m;
      if(this.off<l.n){x=l.pcm.subarray(this.off,this.off+Math.round(RATE*.16*r));m={l,a:this.off};this.off+=x.length;m.b=this.off}
      else{x=new Float32Array(Math.round(RATE*l.gap));m={l,a:l.n,b:l.n,over:true};this.at++;this.off=0}
      const y=this.st.push(x,r);if(!y.length){if(m.over)this.marks.push({...m,t:this.next,d:0});continue}
      const b=c.createBuffer(1,y.length,RATE);b.copyToChannel(y,0);const s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(this.next);this.src.add(s);s.onended=()=>this.src.delete(s);
      this.marks.push({...m,t:this.next,d:b.duration});this.next+=b.duration}}
  tick(){
    if(!this.run)return;this.raf=requestAnimationFrame(()=>this.tick());const c=this.ctx,t=c.currentTime-(c.outputLatency||0);
    while(this.marks.length>1&&this.marks[1].t<=t)this.marks.shift();const m=this.marks[0];if(!m||m.t>t||!m.l.idx)return;
    const s=m.a+(m.b-m.a)*(m.d?Math.min(1,(t-m.t)/m.d):1)+480;let j=m.l.j||0;if(this.start(m.l,j)>s)j=0;while(j+1<m.l.idx.length&&this.start(m.l,j+1)<=s)j++;this.on.pos?.(m.l,j);
    if(this.at>40){const k=this.lines.indexOf(m.l);if(k>20){this.lines.splice(0,k-5);this.at-=k-5}}}
}

/* the device's own voice: rougher, but instant.
   iPhones need care here: speech asked for right after a cancel is dropped without any event, a synthesizer can be left
   paused, and Silent Mode mutes it unless the page is already playing media. */
function hush(){ // half a second of silence, looped, as a WAV
  const n=4000,b=new Uint8Array(44+n).fill(128),v=new DataView(b.buffer),w=(o,t)=>[...t].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
  w(0,'RIFF');v.setUint32(4,36+n,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,'data');v.setUint32(40,n,true);
  const a=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'})));a.loop=true;a.setAttribute('playsinline','');return a}
/* Asked for 1.5x, iPhones have spoken at about 2.5x: [what to ask for, what you get]. Not every version does, so Phone checks which curve fits. */
const EVEN=[[.1,.1],[10,10]],ODD=[[.1,.55],[.5,.77],[1,1],[1.08,1.24],[1.17,1.5],[1.25,1.71],[1.34,1.96],[1.5,2.49],[2,4],[10,20]];
const across=(C,x,f,t)=>{let i=1;while(i<C.length-1&&C[i][f]<x)i++;const a=C[i-1],b=C[i];return clamp(a[t]+(b[t]-a[t])*(x-a[f])/(b[f]-a[f]),a[t],b[t])};
export class Phone{
  constructor(on){this.on=on;this.wpm=180;this.pace=new Pace(175);this.curve=/Apple/.test(navigator.vendor||'')?ODD:EVEN;this.odds=0;this.q=[];this.run=false;this.k=0;this.cut=-1e4}
  static ok(){return'speechSynthesis'in window}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(navigator.maxTouchPoints>0){clearTimeout(this.off);this.bed??=hush();this.bed.play().catch(()=>{})}}
  load(){return Promise.resolve()}
  cancel(){const s=speechSynthesis;if(s.speaking||s.pending){s.cancel();this.cut=performance.now()}}
  clear(){this.k++;clearTimeout(this.wd);clearTimeout(this.later);clearInterval(this.iv);this.q=[];this.cur=null;this.was=null;this.cancel()}
  add(l){l.done=true;this.q.push(l);if(this.run&&!this.cur)this.go()}
  ahead(){return this.q.length*8}waiting(){return this.q.length}
  play(){this.run=true;if(!this.cur)this.go()}
  pause(){this.run=false;this.clear();clearTimeout(this.off);this.off=setTimeout(()=>this.bed?.pause(),600)}
  drop(){this.pause()}
  heard({l,rate},sec){
    if(this.curve===ODD&&rate>1.1&&l.tot>40){const off=C=>Math.abs(Math.log(sec*across(C,rate,0,1)/l.tot/.048));this.odds+=off(ODD)-off(EVEN);if(this.odds>.15){this.curve=EVEN;this.pace=new Pace(175)}}
    this.pace.see(l,sec*across(this.curve,rate,0,1))}
  go(){const l=this.cur=this.q.shift();if(!l){if(this.on.more?.()===false)this.on.finished?.();return}this.say(l,0)}
  say(l,tries){
    const k=this.k,since=performance.now()-this.cut;
    if(since<260){this.later=setTimeout(()=>{if(k===this.k)this.say(l,tries)},260-since);return}
    const s=speechSynthesis,u=new SpeechSynthesisUtterance(l.text),mine=()=>k===this.k&&this.keep===u,x=clamp(this.wpm/this.pace.wpm,.5,8);u.lang='en-US';u.rate=across(this.curve,x,1,0);
    // the system picks the voice; naming one that isn't really installed is silent, so only try that last
    if(tries>1){const vs=s.getVoices().filter(v=>/^en[-_]US/i.test(v.lang)),v=vs.find(v=>/samantha/i.test(v.name))||vs.find(v=>v.localService)||vs[0];if(v)u.voice=v}
    let begun=0,real=false;const put=j=>{if(l.idx)this.on.pos?.(l,j)};
    const start=()=>{if(!mine()||begun)return;begun=performance.now();clearTimeout(this.wd);
      if(this.was)this.heard(this.was,(begun-this.was.t)/1000);this.was={l,rate:u.rate,t:begun}; // start to start, so the pause between lines counts
      put(0);clearInterval(this.iv);this.iv=setInterval(()=>{if(!mine()||real||!l.idx)return;const at=(performance.now()-begun)/1000*x/this.pace.u;let j=0;while(j+1<l.idx.length&&l.cum[j+1]<=at)j++;put(j)},120)};
    const next=()=>{if(!mine())return;clearInterval(this.iv);clearTimeout(this.wd);this.on.made?.(l);if(this.run)this.go()};
    u.onstart=start;u.onboundary=e=>{if(!mine())return;start();if(e.name&&e.name!=='word'||!l.idx)return;real=true;let j=0;while(j+1<l.idx.length&&l.c[j+1]<=e.charIndex)j++;put(j)};
    u.onend=()=>{if(begun)next()};u.onerror=e=>{if(mine()&&begun&&!/interrupt|cancel/.test(e.error||''))next()};
    this.keep=u;if(s.paused)s.resume();s.speak(u);clearTimeout(this.wd);
    this.wd=setTimeout(()=>{if(!mine()||begun)return;s.cancel();this.cut=performance.now();this.keep=null;if(tries<2)this.say(l,tries+1);else{this.run=false;this.on.silent?.()}},1800)}
}
