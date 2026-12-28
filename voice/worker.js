/* On-device speech with Kitten TTS (KittenML, Apache 2.0): one line in, its sound and the start of each word out. */
import * as ort from './ort.min.mjs';
import{phonemize}from'./phonemizer.js';
const post=(m,t)=>self.postMessage(m,t||[]),FRAME=600,ROWS=300,WIDE=256;
let net,styles,queue=[],busy=false,epoch=0;

/* the model's alphabet */
const ID=new Map;[...'$;:,.!?¡¿—…"«»"" ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘\'\u0329\'ᵻ'].forEach((c,i)=>ID.set(c,i));

/* text -> model input, and which spoken word each piece belongs to */
async function pieces(text){
  const id=[0],own=[-1],put=(s,w)=>{for(const c of s){const i=ID.get(c);if(i!=null){id.push(i);own.push(w)}}};let at=0;
  for(const m of text.matchAll(/(\S.*?)(?:([,.!?;:])[,.!?;:]*(?=\s|$)|$)/g)){
    const words=m[1].split(/\s+/),said=(await phonemize(m[1],'en-us')).join(' ').trim().split(/\s+/);
    // usually one for one; when words were run together, share them out by length
    const size=words.map(w=>w.length),all=size.reduce((a,b)=>a+b,0),len=said.join('').length;let k=0;
    said.forEach((p,j)=>{let w=j;if(said.length!==words.length){let x=k/len*all;w=0;while(w<words.length-1&&x>=size[w])x-=size[w++]}k+=p.length;
      for(const s of p.match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)||[]){if(id.length>1)put(' ',at+w);put(s,at+w)}});
    if(m[2])put(' '+m[2],at+words.length-1);at+=words.length}
  id.push(10,0);own.push(-1,-1);return{id,own,n:at}}

async function make({id:line,text,voice,speed}){
  const{id,own,n}=await pieces(text),r=(voice*ROWS+Math.min(ROWS-1,text.length))*WIDE;
  const q=await net.run({input_ids:new ort.Tensor('int64',BigInt64Array.from(id,BigInt),[1,id.length]),style:new ort.Tensor('float32',styles.slice(r,r+WIDE),[1,WIDE]),speed:new ort.Tensor('float32',[speed],[1])});
  let y=q.waveform.data;const d=q.duration.data,at=new Float32Array(n).fill(-1);let t=0;own.forEach((w,i)=>{if(w>=0&&at[w]<0&&id[i]!==16)at[w]=t;t+=Number(d[i])*FRAME});
  for(let i=n-1,x=t;i>=0;i--)at[i]<0?at[i]=x:x=at[i];
  // cut the silence at both ends
  let a=0,b=y.length;const loud=i=>{let s=0;for(let k=i;k<i+240;k++)s+=y[k]*y[k];return s>240*.006**2};while(a+240<b&&!loud(a))a+=240;while(b-240>a&&!loud(b-240))b-=240;a=Math.max(0,a-960);b=Math.min(y.length,b+1200);
  y=y.slice(a,b);for(let i=0;i<240&&i<y.length;i++){y[i]*=i/240;y[y.length-1-i]*=i/240}
  return{pcm:y,at:at.map(x=>Math.max(0,x-a)/24000)}}

async function pump(){
  if(busy)return;busy=true;
  while(queue.length){const j=queue.shift(),e=epoch,t=performance.now();let r;try{r=await make(j)}catch(x){r={pcm:new Float32Array(0),at:[],error:String(x?.message||x)}}
    if(e===epoch)post({t:'line',id:j.id,took:(performance.now()-t)/1000,...r},[r.pcm.buffer]);await new Promise(r=>setTimeout(r))}
  busy=false}

const half=h=>{const s=h>>15?-1:1,e=h>>10&31,m=h&1023;return e?s*2**(e-15)*(1+m/1024):s*2**-14*m/1024};
self.onmessage=async({data:m})=>{
  if(m.t==='say'){queue.push(m);pump()}
  if(m.t==='clear'){queue=[];epoch++}
  if(m.t==='load')try{
    const c=await caches.open(m.store),get=async f=>{const r=await c.match(m.here+f);if(!r)throw Error('missing '+f);return r.arrayBuffer()};
    ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=await get('ort.wasm');
    styles=Float32Array.from(new Uint16Array(await get('voices.bin')),half);
    net=await ort.InferenceSession.create(new Uint8Array(await get('kitten.onnx')),{executionProviders:['wasm'],graphOptimizationLevel:'all'});ort.env.wasm.wasmBinary=undefined;
    await make({id:0,text:'Hi.',voice:0,speed:1});post({t:'ready'})
  }catch(x){post({t:'fail',error:String(x?.message||x)})}};
