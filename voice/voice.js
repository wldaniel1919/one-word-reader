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

/* learns how fast a voice really talks: seconds for each unit of text at normal speed, and how much text there is in a word */
class Pace{
  constructor(wpm){this.u=60/wpm/7.2;this.n=0;this.t=7.2*80;this.w=80}
  see(l,sec){if(!(l.tot>12&&sec>.4&&l.idx))return;const x=Math.max(.5*this.u,Math.min(2*this.u,sec/l.tot)),a=Math.min(1,l.tot/60)*(this.n++<2?.6:.3);this.u+=a*(x-this.u);this.t+=l.tot;this.w+=l.idx.length;if(this.w>900){this.t*=.5;this.w*=.5}}
  get wpm(){return 60/(this.u*this.t/this.w)}}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/* sound -> a WAV file the browser can play */
function wav(parts,rate){
  const n=parts.reduce((a,p)=>a+p.length,0),b=new DataView(new ArrayBuffer(44+2*n)),w=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');b.setUint32(4,36+2*n,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,rate,true);b.setUint32(28,2*rate,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,2*n,true);
  const o=new Int16Array(b.buffer,44);let k=0;for(const p of parts)for(let i=0;i<p.length;i++)o[k++]=Math.max(-1,Math.min(1,p[i]))*32767;
  return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}))}
let silent;const quietURL=()=>silent??=wav([new Float32Array(8000)],8000);

/* The voice made on the device. It stays clear up to a brisk talking speed, so lines are made no faster than that and the player speeds up the rest.
   It plays through one plain audio element, because that is the only kind of sound an iPhone keeps playing once the app is in the background.
   The element loops and is never left to run out: iPhones close the sound for good when a track ends in the background. Each
   stretch of speech has silence after it, and the next one is put in during that silence. With nothing ready, it plays silence. */
const FAST=1.2,CURVE=.86,TAIL=4;
export class Voice{
  constructor(on){this.on=on;this.wpm=180;this.speed=0;this.lines=[];this.at=0;this.off=0;this.run=false;this.wait=false;this.seg=null;this.pace=new Pace(180)}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(this.el)return;const e=this.el=new Audio;e.loop=true;e.preservesPitch=e.webkitPreservesPitch=true;e.setAttribute('playsinline','');
    e.ontimeupdate=()=>this.tick();e.onplaying=()=>this.on.playing?.();
    e.onpause=()=>setTimeout(()=>{if(this.run&&e.paused)this.on.stopped?.()},400); // a call, or headphones pulled out
    this.put(quietURL())}
  put(url){const e=this.el;e.src=url;this.last=0;e.play().catch(x=>{if(this.run&&x.name==='NotAllowedError')this.on.stopped?.()})}
  load(){
    return this.loading??=new Promise((ok,no)=>{
      const w=this.w=new Worker(new URL('worker.js',import.meta.url),{type:'module'});w.onerror=()=>{this.drop();no(Error('worker'))};
      w.onmessage=({data:d})=>{
        if(d.t==='ready')ok();if(d.t==='fail'){this.drop();no(Error(d.error))}
        const l=d.t==='line'&&this.lines.find(l=>l.id===d.id);if(!l)return;
        l.pcm=d.pcm;l.n=d.pcm.length;l.words=d.at;l.done=true;l.error=!l.n;const s=l.n/RATE;if(d.took>.1&&s){const g=s/d.took;this.speed=this.speed?.7*this.speed+.3*g:g}
        if(s)this.pace.see(l,(s+l.gap)*l.sp**CURVE);this.on.made?.(l);this.tick()};
      w.postMessage({t:'load',store:STORE,here:HERE})})}
  drop(){this.run=false;clearInterval(this.iv);this.lose();this.el?.pause();this.el=null;this.w?.terminate();this.w=null;this.loading=null}
  lose(){if(this.seg)URL.revokeObjectURL(this.seg.url);this.seg=null}
  quiet(){this.lose();if(this.el)this.run?this.put(quietURL()):this.el.pause()}
  clear(){this.w?.postMessage({t:'clear'});this.quiet();this.lines=[];this.at=this.off=0}
  /* l: {id, text, gap: seconds of silence after} */
  add(l,voice){const v=VOICES[voice];if(this.who!==voice){this.who=voice;this.pace=new Pace(v[3])}
    l.sp=clamp((this.wpm/this.pace.wpm)**(1/CURVE),.75,FAST);l.n=0;l.done=false;this.lines.push(l);this.w.postMessage({t:'say',id:l.id,text:l.text,voice:v[2],speed:l.sp})}
  /* seconds of speech ready and not yet heard */
  ahead(){let s=this.seg?Math.max(0,this.seg.end-this.el.currentTime):0;for(let i=this.at;i<this.lines.length;i++)s+=this.lines[i].n/RATE;return s-this.off/RATE}
  waiting(){return this.lines.slice(this.at).filter(l=>!l.done).length}
  /* where printed word j starts, in samples */
  start(l,j){return Math.round((l.words[l.k?.[j]??0]||0)*RATE)}
  /* move within speech that already exists */
  jump(l,j){const i=this.lines.indexOf(l);if(i<0||!l.n)return false;this.quiet();this.at=i;this.off=Math.min(l.n-1,this.start(l,j));return true}
  play(){this.unlock();this.run=true;clearInterval(this.iv);this.iv=setInterval(()=>this.tick(),60);if(this.seg)this.el.play().catch(()=>this.on.stopped?.());else this.next()}
  pause(){this.run=false;clearInterval(this.iv);this.el?.pause()}
  rate(l){const r=clamp(this.wpm/(this.pace.wpm*l.sp**CURVE),.6,2.3),made=this.lines.at(-1)?.done;return this.speed&&!made&&this.ahead()<6&&this.speed*.94<r?Math.max(.85,this.speed*.94):r}
  tune(l){const r=this.now=Math.round(this.rate(l)*50)/50,e=this.el;if(Math.abs(e.playbackRate-r)>.01){e.defaultPlaybackRate=r;e.playbackRate=r}}
  /* everything that is ready, as one piece */
  next(){
    if(this.at>40){this.lines.splice(0,this.at-10);this.at=10}
    const parts=[],in_=[];let n=0;
    while(this.lines[this.at]?.done&&n<RATE*40){const l=this.lines[this.at++];if(l.n){in_.push({l,at:n,from:this.off});const x=l.pcm.subarray(this.off),g=new Float32Array(Math.round(RATE*l.gap));parts.push(x,g);n+=x.length+g.length}this.off=0}
    if(!n){
      if(this.at>=this.lines.length&&this.lines.length&&this.on.more?.()===false)return this.on.finished?.();
      if(this.seg||!this.wait){const had=this.seg;this.lose();if(had||!/^blob/.test(this.el.src))this.put(quietURL());this.wait=true;this.on.wait?.(true)}return}
    parts.push(new Float32Array(RATE*TAIL));const old=this.seg;this.seg={in:in_,end:n/RATE,url:wav(parts,RATE)};this.put(this.seg.url);if(old)URL.revokeObjectURL(old.url);this.tune(in_[0].l);
    if(this.wait){this.wait=false;this.on.wait?.(false)}}
  tick(){
    const e=this.el,g=this.seg;if(!this.run||!e)return;if(!g)return this.lines[this.at]?.done||this.at>=this.lines.length&&this.lines.length?this.next():undefined;
    const t=e.currentTime;if(t>=g.end||t<this.last-1)return this.next();this.last=t;
    const s=t*RATE;let m=g.in[0];for(const x of g.in)if(x.at<=s)m=x;this.tune(m.l);if(!m.l.idx)return;
    const q=s-m.at+m.from+480;let j=m.l.j||0;if(this.start(m.l,j)>q)j=0;while(j+1<m.l.idx.length&&this.start(m.l,j+1)<=q)j++;this.on.pos?.(m.l,j)}
}

/* the device's own voice: rougher, but instant.
   iPhones need care here: speech asked for right after a cancel is dropped without any event, a synthesizer can be left
   paused, and Silent Mode mutes it unless the page is already playing media. */
/* Asked for 1.5x, an iPhone speaks at about 2.5x: [what to ask for, what you get]. Pace corrects what is left. */
const EVEN=[[.1,.1],[10,10]],ODD=[[.1,.55],[.5,.77],[1,1],[1.08,1.24],[1.17,1.5],[1.25,1.71],[1.34,1.96],[1.5,2.49],[2,4]];
const across=(C,x,f,t)=>{let i=1;while(i<C.length-1&&C[i][f]<x)i++;const a=C[i-1],b=C[i];return clamp(a[t]+(b[t]-a[t])*(x-a[f])/(b[f]-a[f]),a[t],b[t])};
export class Phone{
  constructor(on){this.on=on;this.wpm=180;this.pace=new Pace(175);this.curve=/Apple/.test(navigator.vendor||'')?ODD:EVEN;this.q=[];this.run=false;this.k=0;this.cut=-1e4}
  static ok(){return'speechSynthesis'in window}
  /* must be called from a tap */
  unlock(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(navigator.maxTouchPoints>0){clearTimeout(this.off);this.bed??=Object.assign(new Audio(quietURL()),{loop:true});this.bed.play().catch(()=>{})}}
  load(){return Promise.resolve()}
  cancel(){const s=speechSynthesis;if(s.speaking||s.pending){s.cancel();this.cut=performance.now()}}
  clear(){this.k++;clearTimeout(this.wd);clearTimeout(this.later);clearInterval(this.iv);this.q=[];this.cur=null;this.was=null;this.cancel()}
  add(l){l.done=true;this.q.push(l);if(this.run&&!this.cur)this.go()}
  ahead(){return this.q.length*8}waiting(){return this.q.length}
  play(){this.run=true;if(!this.cur)this.go()}
  pause(){this.run=false;this.clear();clearTimeout(this.off);this.off=setTimeout(()=>this.bed?.pause(),600)}
  drop(){this.pause()}
  heard({l,rate},sec){this.pace.see(l,sec*across(this.curve,rate,0,1))}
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
