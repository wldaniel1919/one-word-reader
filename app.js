const $=i=>document.getElementById(i);
const PDFW='lib/pdf.worker.min.js';
const root=document.documentElement,calm=matchMedia('(prefers-reduced-motion:reduce)');
const SAMPLE=`How this works
Reading faster is mostly a matter of choosing. Some pages deserve every word, and some can go by quickly. You have two ways through a page, and you can switch between them at any point.
Flow keeps the whole page in view while a light moves along at your pace. Tap any word to read from there. If you lose the thread, just look back up the page, the way you would with a printed book.
Focus shows one word at a time in the same spot, so your eyes can rest. It suits a small screen and a simple, well-written text. Tap to pause and you will see the full sentence again.
Whenever a passage gets hard, press and hold anywhere on the page. The pace drops until you let go.
The blue ribbon at the bottom is the chapter you are in. It widens where the sentences run long and narrows where they are short, so you can see the slow water coming. Drag along it to move within the chapter, and use the bar beneath it to change chapters.
Now add a book of your own.`;

/* settings and places: the only things kept besides your books */
let S={mode:'flow',wpm:300,size:21,theme:'auto',breath:true,cite:false,von:false,eng:'',voice:'jasper',vw:200};
try{Object.assign(S,JSON.parse(ls.get('read-prefs')||ls.get('slip-prefs')))}catch{}
if(S.mode!=='focus')S.mode='flow';
const keepS=()=>ls.set('read-prefs',JSON.stringify(S));
const places=new Map(Object.entries((()=>{try{return JSON.parse(ls.get('ow-places'))||{}}catch{return{}}})()));
// a place goes with the file's size, so a renamed file keeps it; two books of the same size are told apart by name
const pkey=id=>{if(/^(sample$|paste\|)/.test(id))return id;const i=id.lastIndexOf('|'),k='f'+id.slice(i+1),own=k+'|'+id.slice(0,i);return places.has(own)?own:k},isFile=k=>/^f\d+(\||$)/.test(k);
const keepP=()=>ls.set('ow-places',JSON.stringify(Object.fromEntries(places)));
function note(b,force){
  if(!b||b.demo||b.gone||b.want!=null||!b.W.length||(!force&&b.pos===b.saw))return;
  const k=pkey(b.id),o=places.get(k),moved=b.pos!==b.saw;b.saw=b.pos;
  places.set(k,{pos:b.pos,n:b.done?b.W.length:o?.n||0,name:b.name,at:moved||!o?Date.now():o.at});keepP()}
const meta=b=>({id:b.id,name:b.name,n:b.W.length,pos:b.pos,pages:b.pages,chapters:b.chapters,at:Date.now(),pat:places.get(pkey(b.id))?.at||0});
function aim(b){const p=places.get(pkey(b.id));if(p?.pos>0){if(b.done)b.pos=Math.min(p.pos,b.W.length-1);else b.want=p.pos}b.saw=b.pos}

let cur=null,playing=false,due=0,rest=0,slow=false,savedAt=0,tick=0;const busy=new Map;
let sayT;function say(t){$('msg').textContent=t||'';$('msg').hidden=!t;if(t&&!$('read').hidden){$('where').textContent=t;clearTimeout(sayT);sayT=setTimeout(label,4500)}}

/* text shape */
const isStop=w=>/[.!?]["'”’)\]]*$/.test(w)&&!/^["'“‘(\[]*(?:[A-Z]|e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|Prof|Fig|al|cf|pp|p|vol|no)\.$/i.test(w);
const stopAt=i=>isStop(cur.W[i])||cur.P.has(i+1);
const last=()=>Math.max(0,cur.W.length-1);
function pstart(i,cap=3000){let s=i;while(s>0&&!cur.P.has(s)&&i-s<cap)s--;return s}
function pend(i,cap=3000){let e=i+1;while(e<cur.W.length&&!cur.P.has(e)&&e-i<cap)e++;return e}
function sstart(i){let s=i;while(s>0&&!cur.P.has(s)&&!isStop(cur.W[s-1])&&i-s<200)s--;return s}
function skipCite(i){
  if(!S.cite)return i;const W=cur.W;
  while(i<W.length&&/^[(\[]/.test(W[i])){let j=i,s='';for(;j<W.length&&j<i+60;j++){s+=(s?' ':'')+W[j];if(/[)\]][.,;:]*$/.test(W[j]))break}
    if(/^\[\d+(\s?[,–-]\s?\d+)*\][.,;:]*$/.test(s)||/^\((19|20)\d\d[a-z]?\)[.,;:]*$/.test(s)||/^\((see |e\.g\.,? |cf\.? )?[A-Z][^()]*[^\d\s],\s(19|20)\d\d[a-z]?[^()]*\)[.,;:]*$/.test(s))i=j+1;else break}
  return i}

/* timing: hyphenated words get twice the time; pauses come out of the same budget, so the speed shown is true */
const joined=w=>/[\p{L}\p{N}][-\u2010\u2011\u2013\u2014][\p{L}\p{N}]/u.test(w);
const wordT=w=>(joined(w)?2:w.length>8?1.3:1)+(/[,;:—–]["'”’)]*$/.test(w)?.35:0);
const restT=(b,i)=>!S.breath?0:b.P.has(i+1)?2.4:isStop(b.W[i])?1.6:0;
function average(b){const n=b.W.length,st=Math.max(1,n/9000|0);let a=0,c=0;for(let i=0;i<n;i+=st){a+=wordT(b.W[i])+restT(b,i);c++}b.avg=c?a/c:1}
/* the width of the ribbon: long sentences wide, short ones narrow, for words from a to z */
function measure(b,a0,z){
  const N=72,n=z-a0,v=[];for(let j=0;j<N;j++){const a=a0+(n*j/N|0),e=Math.min(z,Math.max(a+1,Math.min(a+500,a0+(n*(j+1)/N|0))));let q=0;for(let i=a;i<e;i++)if(isStop(b.W[i])||b.P.has(i+1))q++;v.push((e-a)/(q+1))}
  const o=[...v].sort((x,y)=>x-y),lo=o[N*.05|0],hi=o[N*.95|0];
  const y=v.map(x=>hi>lo?Math.min(1,Math.max(0,(x-lo)/(hi-lo))):.5);return y.map((x,i)=>.22+.78*((y[i-1]??x)+2*x+(y[i+1]??x))/4)}

/* chapters: from the file's own contents, or found by their headings when it has none */
const plain=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const NAMED=/^(abstract|foreword|preface|prologue|introduction|epilogue|afterword|appendix( [a-z\d]+)?|acknowledge?ments|references|bibliography|glossary|notes|index)\b/i;
const CHAP=/^(chapter|part|book|act|lesson|unit|module|lecture)\s+(\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty([- ]\w+)?)\b/i;
const PAPER=/^(\d+\.?\s+)?(abstract|introduction|background|literature review|related work|theoretical framework|methods?|methodology|materials and methods|results|findings|analysis|discussion|general discussion|limitations|implications|conclusions?|references)$/i;
function findChapters(b){
  const W=b.W,H=[],st=[...b.P].sort((x,y)=>x-y);
  const text=k=>{const s=st[k],e=st[k+1]??W.length;return e-s<=16&&!isStop(W[e-1])?W.slice(s,e).join(' '):''};
  for(let k=0;k<st.length;k++){const t=text(k);if(!t||/(\. ?){3,}|…/.test(t))continue;
    const kind=CHAP.test(t)?1:NAMED.test(t)&&t.length<60?2:PAPER.test(t)||/^\d{1,2}(\.\d{1,2})?\.?\s+\p{Lu}[\p{L}’'-]+/u.test(t)&&t.length<80&&!/\s\d+$/.test(t)?3:0;
    if(!kind)continue;let title=t;
    if(kind===1&&t.split(' ').length<=3){const x=text(k+1);if(x&&!CHAP.test(x)&&/^["“‘]?[\p{Lu}\d]/u.test(x))title+=': '+x}
    H.push({t:title,i:st[k],kind})}
  let L=H.filter(x=>x.kind===1).length>1?H.filter(x=>x.kind<3):H;
  // four or more headings almost on top of each other are a printed contents page or a list
  const keep=[];for(let a=0;a<L.length;){let z=a;while(z+1<L.length&&L[z+1].i-L[z].i<40)z++;const run=L.slice(a,z+1),head=x=>plain(x.t).split(' ').slice(0,x.kind===1?2:4).join(' ');
    if(z-a<3)keep.push(...run);else{const x=run[run.length-1];if(run.slice(0,-1).some(y=>head(y)===head(x)))keep.push(x)} // the real first chapter, right after its own listing
    a=z+1}
  const seen=new Set;L=keep.filter(x=>{const q=plain(x.t);return!seen.has(q)&&seen.add(q)});
  return L.length>1?L.slice(0,400).map(({t,i})=>({t,i})):[]}
function prep(b){
  let L=b.chapters.filter(x=>x.t?.trim()&&x.i<b.W.length);
  if(L.length<2)L=findChapters(b);
  else if(b.pages.length>1)for(const x of L){ // bookmarks point at a page: move to the heading on it
    const q=plain(x.t).split(' ').slice(0,5);let g=0,h=b.pages.length-1;while(g<h){const m=(g+h+1)>>1;b.pages[m]<=x.i?g=m:h=m-1}
    const end=b.pages[g+1]??b.W.length;for(let j=x.i;j<end;j++)if(b.P.has(j)&&plain(b.W.slice(j,j+q.length+2).join(' ')).startsWith(q.join(' '))){x.i=j;break}}
  b.chapters=L.map((x,n)=>({x,n})).sort((p,q)=>p.x.i-q.x.i||p.n-q.n).map(o=>o.x);b.list=null}
/* what the slider and the arrows go by: whole chapters. Sections count only when the top level is Part One, Part Two. A long book with no chapters gets even stretches instead */
function chaps(b){
  if(!b.done)return[];if(b.list)return b.list;const n=b.W.length,all=b.chapters,top=all.filter(x=>!/^\u2003/.test(x.t));
  if(all.length)return b.list=top.length<3||top.filter(x=>/^(part|book|unit|volume|section)\b/i.test(x.t.trim())).length>1?all:top;
  const k=n<9000?0:Math.round(n/5000);let L=[];for(let j=0;j<k;j++){let i=n*j/k|0;const f=i;while(i>0&&!b.P.has(i)&&f-i<400)i--;while(i>0&&!b.P.has(i)&&!isStop(b.W[i-1]))i--;L.push({t:`Part ${j+1} of ${k}`,i,part:true})}
  return b.list=L}
function at(b,L=b.chapters){let l=-1,h=L.length-1;while(l<h){const m=(l+h+1)>>1;L[m].i<=b.pos?l=m:h=m-1}return l}
/* the first word of the chapter you're in, and the first word after it */
function span(b){const L=chaps(b),k=at(b,L),n=b.done?b.W.length:Math.max(b.W.length,places.get(pkey(b.id))?.n||0);return[k<0?0:L[k].i,L.find(x=>x.i>b.pos)?.i??n]}
const mins=n=>{const m=n/pace();return m<1?'under a minute':m<60?`${Math.round(m)} min`:`${m/60|0} h ${Math.round(m%60)} min`};
function chapter(d){
  const b=cur;if(!b)return;const L=chaps(b);if(!L.length)return;const k=at(b,L);
  if(d>0){const x=L.find(x=>x.i>b.pos);if(x)go(x.i)}
  else{const s=k<0?0:L[k].i;if(b.pos-s>25)return go(s);let j=k-1;while(j>=0&&L[j].i>=s)j--;go(j>=0?L[j].i:0)}}

/* opening books */
/* one file opens straight away; several are added one after another while you stay on the shelf */
const line=[];let adding=false;
async function openFiles(fs){
  fs=[...fs];if(!adding&&fs.length<2)return fs[0]&&openFile(fs[0]);
  line.push(...fs);if(adding)return;adding=true;if(!$('read').hidden)leave();
  let n=0,added=0,had=0,lock=null;const bad=[];try{lock=await navigator.wakeLock?.request('screen')}catch{}
  while(line.length){const f=line.shift();n++;$('msg').hidden=false;$('msg').textContent=`Adding ${n} of ${n+line.length}: ${f.name.replace(/\.[^.]+$/,'')}. Keep Read open.`;
    const k=pkey(f.name+'|'+f.size),fresh=!places.has(k),q=await openFile(f,true),o=places.get(k);if(fresh&&o&&!o.pos)o.at=1e6-n; // new books go below the ones being read
    if(q===true)had++;else if(q)bad.push(q);else if(mem.text.has(f.name+'|'+f.size))bad.push(`${f.name}: there wasn’t room to store it.`);else added++}
  adding=false;keepP();shelf();lock?.release().catch(()=>{});
  const t=[`${added} added.`];if(had)t.push(`${had} already on your shelf.`);if(bad.length)t.push(`${bad.length} couldn’t be added:`);$('msg').hidden=false;$('msg').textContent=[t.join(' '),...bad].join('\n')}
async function openFile(f,quiet){
  let bad;const ext=f.name.split('.').pop().toLowerCase(),id=f.name+'|'+f.size;if(!quiet)say('');
  if(/^(mobi|azw\d?|kfx|prc)$/.test(ext)){const t='Kindle files can’t be opened here. Convert a copy-protection-free book to EPUB first.';return quiet?`${f.name}: ${t}`:say(t)}
  if(busy.has(id))return quiet||enter(busy.get(id));
  if(await get('text',id)&&(quiet||await openSaved(id)))return quiet;
  if([...busy.keys(),...(await all()).map(m=>m.id)].some(x=>x!==id&&x.endsWith('|'+f.size)))places.has(pkey(id))&&pkey(id)==='f'+f.size&&places.set(`f${f.size}|${f.name}`,{pos:0,n:0,name:f.name,at:quiet?1:Date.now()});
  const b=make(id,f.name.replace(/\.[^.]+$/,''));b.prog='Opening';busy.set(id,b);aim(b);if(!quiet)enter(b);
  try{
    const sig=new TextDecoder('latin1').decode(await f.slice(0,1024).arrayBuffer());
    if(sig.includes('%PDF-'))await readPdf(b,f);
    else if(sig.startsWith('PK')&&(ext==='epub'||sig.includes('epub')))await readEpub(b,f);
    else if(/^(txt|md|markdown|text|html?|xhtml)$/.test(ext)){const t=await f.text();addText(b,/html?$/.test(ext)?textOf(new DOMParser().parseFromString(t,'text/html').body):t.replace(/\r/g,'').replace(/([^\n])\n(?=[^\n])/g,'$1 '))}
    else throw Error('That file type isn’t supported. Use PDF, EPUB, TXT, Markdown or HTML.');
    if(!b.W.length||b.warn==='scan')throw Error('No text was found. If this is a scan, run it through OCR first.');
    await finish(b);
  }catch(e){b.gone=true;if(cur===b){stop();cur=null;leave()}bad=`${b.name}: ${e.message}`;if(!quiet)say(bad)}
  busy.delete(id);shelf();return bad}
async function finish(b){
  b.done=true;b.prog='';average(b);if(b.want!=null){b.pos=Math.min(b.want,b.W.length-1);b.want=null;b.saw=b.pos}
  prep(b);note(b,true);navigator.storage?.persist?.().catch(()=>{});
  if(!b.demo){await put('text',{id:b.id,t:pack(b)});await put('meta',meta(b))}
  if(cur===b){if(!playing)draw();label();if(b.warn)say(b.warn);ls.set('ow-open',b.id)}}
async function openSaved(id){
  if(busy.has(id)){enter(busy.get(id));return true}
  if(cur?.id===id&&cur.done){enter(cur);return true}
  const m=await get('meta',id),t=await get('text',id);if(!m||!t)return false;
  const b=Object.assign(make(id,m.name),{pages:m.pages||[],chapters:m.chapters||[],pos:m.pos,done:true});unpack(b,t.t);
  const k=pkey(id),p=places.get(k),at=m.pat??m.at;if(!p||p.at<at)places.set(k,{pos:m.pos,n:m.n,name:m.name,at});
  prep(b);aim(b);average(b);enter(b);ls.set('ow-open',id);return true}
function demo(){const b=make('demo','How this works');b.demo=true;addText(b,SAMPLE);b.done=true;average(b);return b}
function grew(b){ // called by the PDF and EPUB readers as text arrives
  if(b.want!=null&&b.W.length>b.want){b.pos=b.want;b.want=null;b.saw=b.pos;if(cur===b){R=null;draw()}}
  if(cur!==b)return;if(!R&&b.want==null)draw();else grow();label()}
async function save(){const b=cur;savedAt=performance.now();if(!b||b.gone)return;note(b);if(b.done&&!b.demo)await put('meta',meta(b))}

/* views */
function enter(b){if(cur!==b){stop();save()}cur=b;R=null;$('home').hidden=true;$('read').hidden=false;if(location.hash!=='#read')location.hash='read';seaOff();mode(S.mode);draw();label();tint()}
function leave(){stop();save().then(shelf);$('read').hidden=true;$('home').hidden=false;if(location.hash==='#read')history.replaceState(null,'',location.pathname);seaOn();tint()}
function mode(m){S.mode=m;keepS();for(const x of $('modes').children)x.setAttribute('aria-pressed',x.dataset.m===m);$('page').hidden=m==='focus';$('one').hidden=m!=='focus'}
function draw(){if(!cur)return;if(!cur.W.length||cur.want!=null){$('text').replaceChildren();$('wp').textContent=$('wm').textContent=$('wq').textContent=$('sent').textContent='';ribbon();return}
  cur.pos=Math.min(cur.pos,last());if(S.mode==='focus')focusWord(cur.pos),sentence();else light(cur.pos,true);ribbon()}
function label(){
  const b=cur;if(!b||$('read').hidden)return;const n=b.W.length;
  const L=chaps(b),k=at(b,L),nx=L.find(x=>x.i>b.pos),[a,z]=span(b),here=Math.round(100*(b.pos-a)/Math.max(1,z-1-a)),all=Math.round(100*b.pos/Math.max(1,n-1));
  $('where').textContent=b.name;$('ct').textContent=L.length?(k<0?'Before the first chapter':L[k].t.trim()):b.pages.length>1?'Go to a page':'Chapters';
  $('cl').textContent=L.length?`${mins((nx?.i??n)-b.pos)} left in ${L[0].part?'this part':'chapter'}`.replace(/^u/,'U'):b.done?'No chapters found':'Looking for chapters';
  $('cp').disabled=!L.length||b.pos===0;$('cn').disabled=!nx;$('pc').textContent=L.length?`${here}% of ${L[0].part?'part':'chapter'}`:all+'%';
  const m=(n-b.pos)/pace(),h=m/60|0;
  $('left').textContent=b.prog?(b.want!=null?b.prog.replace('Loading','Finding your place,'):b.prog):(L.length?all+'% of book, ':'')+(m<1?'under a minute left':h?`${h} h ${Math.round(m%60)} min left`:`${Math.round(m)} min left`).replace(/^u/,L.length?'u':'U');
  $('stream').setAttribute('aria-valuenow',here);$('stream').setAttribute('aria-label',L.length&&!L[0].part?'Place in chapter':'Place in this part')}

/* the page: a window of paragraphs around your place */
let R=null;const beam=document.createElement('div');beam.id='beam';
function block(s,cap=400){
  let e=s+1;const W=cur.W,n=W.length;while(e<n&&!cur.P.has(e)&&!(e-s>=cap&&isStop(W[e-1]))&&e-s<cap*2)e++;
  const p=document.createElement('p'),top=cur.P.has(s)||s===0;
  if(top&&e-s<=12&&!isStop(W[e-1])&&e<n&&/^[\p{Lu}\d]/u.test(W[s]))p.className='h';
  let q=null;for(let i=s;i<e;i++){if(!q||isStop(W[i-1])){q=document.createElement('span');q.className='s';p.append(q)}
    const w=document.createElement('span');w.textContent=W[i];w.dataset.i=i;R.el.set(i,w);q.append(w,' ')}
  return{p,s,e}}
function build(i){
  let s=pstart(i,400);for(let k=0;k<5&&s>0&&i-s<260;k++)s=pstart(s-1,400);
  R={el:new Map,from:s,to:s,on:null};$('text').replaceChildren(beam);grow(i)}
function grow(i=cur.pos){if(!R||S.mode==='focus')return;while(R.to<cur.W.length&&R.to<i+700&&!(R.to>i+120&&!cur.done&&!cur.P.has(R.to)&&cur.W.length-R.to<400)){const b=block(R.to);$('text').append(b.p);R.to=b.e}}
function earlier(){if(!R||R.from<=0)return;const pg=$('page'),h=pg.scrollHeight,s=pstart(R.from-1,400),to=R.from;let at=s;const f=document.createDocumentFragment();while(at<to){const b=block(at);if(b.e>to){for(const w of[...b.p.querySelectorAll('[data-i]')])if(+w.dataset.i>=to)w.remove();b.e=to}f.append(b.p);at=b.e}
  R.from=s;$('text').prepend(f);for(let i=to;i<R.to&&i<to+800;i++){} pg.scrollTop+=pg.scrollHeight-h;place(cur.pos)}
function place(i){const w=R.el.get(i);if(!w)return null;const y=w.offsetTop;beam.classList.toggle('cut',y!==R.y);R.y=y;beam.style.width=w.offsetWidth+8+'px';beam.style.height=w.offsetHeight+'px';beam.style.transform=`translate(${w.offsetLeft-4}px,${w.offsetTop}px)`;return w}
function light(i,jump){
  if(!R||!R.el.has(i)||R.el.size>9000){build(i);jump=true}else if(R.to<i+350)grow(i);
  const w=place(i);if(!w)return 0;const q=w.parentNode;if(R.on!==q){R.on?.classList.remove('on');q.classList.add('on');R.on=q}
  const pg=$('page'),H=pg.clientHeight,y=w.offsetTop-pg.scrollTop;
  if(jump||y>H*.66||y<H*.05){const to=Math.max(0,w.offsetTop-H*(jump?.3:.16));if(jump||calm.matches){if(jump!=='stay'||y>H*.8||y<0)pg.scrollTop=to;return 0}pg.scrollTo({top:to,behavior:'smooth'});return 420}
  return 0}

/* one word at a time */
const orp=w=>{const m=w.match(/[\p{L}\p{N}]/u),s=m?m.index:0,l=w.slice(s).replace(/[^\p{L}\p{N}]+$/u,'').length;return s+Math.max(0,Math.min(5,Math.round(l*.42-.5)))};
function focusWord(i){
  const t=cur.W[i]||'',o=orp(t),W=$('one').clientWidth||360;$('wp').textContent=t.slice(0,o);$('wm').textContent=t.slice(o,o+1);$('wq').textContent=t.slice(o+1);
  const f=Math.min(S.size*3.1,W/5.6,W*.57/(.56*Math.max(t.length-o,1)),W*.37/(.56*Math.max(o+.5,1)));$('word').style.fontSize=f+'px';
  const h=$('wm').offsetWidth/2;$('wp').style.right=`calc(60% + ${h}px)`;$('wq').style.left=`calc(40% + ${h}px)`}
function sentence(){const i=cur.pos,s=sstart(i);let e=i+1;while(e<cur.W.length&&!stopAt(e-1)&&e-i<60)e++;const m=document.createElement('b');m.textContent=cur.W[i];$('sent').replaceChildren(cur.W.slice(Math.max(s,i-45),i).join(' ')+' ',m,' '+cur.W.slice(i+1,e).join(' '))}

/* playing */
let wl=null;
function start(lead=300){
  if(playing||!cur?.W.length)return;if(cur.want!=null)return say('Your place is still loading');if(cur.done&&cur.pos>=last())cur.pos=0;
  if(S.von&&A)return talk();
  playing='first';rest=0;due=performance.now()+lead;if(S.mode==='focus'){focusWord(cur.pos);$('sent').textContent=''}else light(cur.pos,'stay');ui();requestAnimationFrame(frame);
  navigator.wakeLock?.request('screen').then(l=>playing?wl=l:l.release()).catch(()=>{})}
function stop(){if(!playing)return;if(playing==='voice')hush();playing=false;rest=0;slow=false;$('read').classList.remove('blank','easing');wl?.release().catch(()=>{});wl=null;ui();label();ribbon();if(S.mode==='focus')sentence();save()}
function ui(){const p=!!playing;$('read').classList.toggle('run',p);$('read').classList.toggle('rest',!p);$('go').setAttribute('aria-label',p?'Pause':'Play');$('gi').setAttribute('d',p?'M7 4.5h2.6a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM14.4 4.5H17a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-2.6a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z':'M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.9-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7z')}
function frame(now){
  if(!playing||playing==='voice')return;
  if(now>=due){
    const c=$('read').classList,late=now-due>200?now:due;
    if(rest){if(S.mode==='focus')c.add('blank');due=late+rest;rest=0;return requestAnimationFrame(frame)}
    const b=cur;let i=playing==='first'?b.pos:b.pos+1;if(playing!=='first')i=skipCite(i);playing=true;c.remove('blank');
    if(i>=b.W.length){if(b.done){b.pos=last();return stop()}due=now+150;return requestAnimationFrame(frame)}
    b.pos=i;const hold=S.mode==='focus'?(focusWord(i),0):light(i),u=60000/S.wpm/b.avg*(slow?1.8:1);
    rest=restT(b,i)*u;due=late+wordT(b.W[i])*u+hold;
    if(now-tick>250){tick=now;label();ribbon()}if(now-savedAt>4000)save()}
  requestAnimationFrame(frame)}
function go(i){if(!cur?.W.length)return;if(cur.want!=null)cur.want=null;cur.pos=Math.max(0,Math.min(i,last()));$('read').classList.remove('blank');if(playing==='voice'){S.mode==='focus'?focusWord(cur.pos):light(cur.pos,R?.el.has(cur.pos)?undefined:true);clearTimeout(vt);seeking=true;vt=setTimeout(()=>{seeking=false;if(playing==='voice'&&!hopTo(cur.pos))speakFrom(cur.pos)},160)}else if(playing){playing='first';rest=0;due=performance.now()+150;if(S.mode!=='focus')light(cur.pos,R?.el.has(cur.pos)?undefined:true);else focusWord(cur.pos)}else{draw();save()}label();ribbon()}
function hop(d){let i=cur.pos;if(d>0){while(i<last()&&!stopAt(i))i++;go(i+1)}else{const s=sstart(i);go(i-s>2||s===0?s:sstart(s-1))}}
const pace=()=>S.von?S.vw:S.wpm,stepBy=()=>S.von?10:25;
function speed(v){
  if(S.von)S.vw=Math.max(110,Math.min(most(),v));else S.wpm=Math.max(100,Math.min(900,v));keepS();respeed(350);
  const p=pace(),w=S.von?p<=200?'easy':p<=300?'brisk':'fast':p<=350?'steady':p<=500?'fast':'gist only',r=$('rate'),q=$('sr');r.textContent=p;const s=document.createElement('small');s.textContent=w;r.append(s);r.setAttribute('aria-label',`Speed: ${p} words a minute, ${w}`);
  q.min=S.von?110:100;q.max=most();q.step=stepBy();q.value=p;$('scale').hidden=S.von;$('sv').textContent=p;
  $('sn').textContent=S.von?`The voice is timed to match this number, pauses included. Ordinary talking is about 150 to 180.${S.eng==='phone'?' The first few sentences may drift while it learns your phone’s voice.':' It is clearest up to about 340.'}`:p<=350?'Up to 350, people understood one-word reading as well as normal reading.':p<=500?'Past 350, understanding started to drop. Good for easy or familiar text.':'This fast, expect the gist and not the details.';label()}

/* read aloud: the voice sets the pace, and the words follow it */
let A=null,V=null,Vk='',tk=null,vt=0,vi=0,rt=0;
const setRate=()=>{if(V)V.wpm=S.vw*(slow?.65:1)};
/* the phone can't change speed in the middle of a line, so start again from the word it's on */
const respeed=ms=>{setRate();clearTimeout(rt);if(Vk==='phone'&&playing==='voice'&&!tk?.sample)rt=setTimeout(()=>{if(playing==='voice'&&!seeking)speakFrom(cur.pos)},ms)};
const most=()=>S.von?S.eng==='phone'?500:400:900;
const pill=t=>{$('slow').textContent=t||'Slower';$('read').classList.toggle('easing',!!t)};
const heard={
  pos(l,j){if(playing!=='voice'||seeking||!l.idx)return;if(!l.seen){l.seen=1;pill(slow?'Slower':'')}
    if(l.j!==j||cur.pos!==l.idx[j]){l.j=j;cur.pos=l.idx[j];if(document.hidden)0;else S.mode==='focus'?focusWord(cur.pos):light(cur.pos)}
    const now=performance.now();if(now-tick>250){tick=now;if(!document.hidden){label();ribbon()}controls();feed()}if(now-savedAt>4000)save()},
  made(l){if(l.error){if(playing==='voice'&&(bad=(bad||0)+1)>2){bad=0;stop();tk=null;say('The voice ran into a problem. Tap play to try again.')}return feed()}bad=0;feed()},
  more(){if(!tk||tk.sample)return false;feed();return V.waiting()>0||!!V.cur||!cur.done||V.lines?.length>V.at},
  finished(){if(tk?.sample){tk=null;V.pause();return}if(playing==='voice'){cur.pos=last();stop();tk=null}},
  wait(on){if(playing==='voice')pill(on?'Making speech':'')},
  silent(){const t='Your phone didn’t start speaking. Close Read fully, open it again and try once more.';if($('dvoice').open)$('vh').textContent=t;else{stop();tk=null;say('Your phone didn’t start speaking. Close Read and try again.')}},
  stopped(){stop()},playing(){controls(true)}};
function voiceOf(){if(V&&Vk===S.eng)return V;const old=V;old?.clear();Vk=S.eng;V=S.eng==='natural'?new A.Voice(heard):new A.Phone(heard);V.unlock();old?.drop();tk=null;return V}
/* lock screen: what is playing, and its buttons. iPhones want the buttons set again each time the sound starts */
let shown='';
function controls(now){
  const m=navigator.mediaSession;if(!m||Vk!=='natural'||!tk||tk.sample||playing!=='voice')return;const L=chaps(cur),k=at(cur,L),c=k<0?'':L[k].t.trim(),key=cur.id+c;if(!now&&key===shown)return;shown=key;
  try{m.metadata=new MediaMetadata({title:cur.name,artist:c||'Read',artwork:[{src:new URL('icons/icon-512.png',location.href).href,sizes:'512x512',type:'image/png'}]});m.playbackState='playing';
    const set=(a,f)=>{try{m.setActionHandler(a,f)}catch{}};set('play',()=>start());set('pause',()=>stop());set('previoustrack',()=>$('back').click());set('nexttrack',()=>$('fwd').click());set('seekbackward',null);set('seekforward',null);set('seekto',null);
    const[a,z]=span(cur),w=60/S.vw;m.setPositionState({duration:Math.max(1,(z-a)*w),position:Math.max(0,Math.min(z-a,cur.pos-a))*w,playbackRate:1})}catch{}}
/* the next stretch to say: a sentence or so, never across a paragraph */
function nextLine(){
  const b=cur,W=b.W,n=W.length;
  for(;;){let i=skipCite(tk.next);if(i>=n||!b.done&&n-i<80)return null;
    const idx=[];let c=0,brk=false;
    for(;;){idx.push(i);c+=W[i].length+1;const at=i+1,to=skipCite(at),cited=to>at&&isStop(W[to-1]||'');brk=b.P.has(to)||to>=n;
      const end=brk||(isStop(W[i])||cited)&&c>=(tk.first?12:Vk==='phone'&&S.vw>240?90:45)||c>165&&/[,;:—–]$/.test(W[i])||c>225;i=to;if(end)break}
    tk.next=i;const q=A.line(idx.map(k=>W[k]));if(!q.text)continue;tk.first=false;
    const cum=[];let t=0;for(const w of q.w){cum.push(t);t+=w}
    return{id:++vi,text:q.text,c:q.c,k:q.k,idx,cum,tot:Math.max(1,t),gap:brk?(S.breath?.45:.2):(S.breath?.16:.06)}}}
function feed(){if(!tk||tk.sample||!V||playing!=='voice'||Vk==='natural'&&!V.up)return;let k=4;while(k--&&V.waiting()<3&&V.ahead()<(Vk==='natural'?150:45)){const l=nextLine();if(!l)break;V.add(l,S.voice)}}
function speakFrom(i){
  const me=tk={b:cur,next:i,first:true,voice:S.voice};V.clear();setRate();const go=()=>{if(tk!==me||playing!=='voice')return;feed();V.play()};
  if(Vk!=='natural'||V.up)return go();
  pill('Waking the voice');ls.set('voice-try','1');V.load(S.voice).then(()=>{V.up=true;ls.set('voice-try','');go()},()=>{ls.set('voice-try','');V.up=false;if(tk===me){stop();say('The voice couldn’t start. Try again, or use the phone’s own voice.')}})}
function hopTo(i){if(Vk!=='natural'||!tk)return false;const l=V.lines.find(l=>l.done&&l.idx?.includes(i));if(!l)return false;l.j=l.idx.indexOf(i);return V.jump(l,l.j)}
function talk(){
  const v=voiceOf();v.unlock();playing='voice';if(S.mode==='focus')$('sent').textContent='';else light(cur.pos,'stay');ui();setRate();clearInterval(talk.t);talk.t=setInterval(feed,600);
  navigator.wakeLock?.request('screen').then(l=>playing?wl=l:l.release()).catch(()=>{});
  const same=Vk==='natural'&&tk&&!tk.sample&&tk.b===cur&&tk.voice===S.voice&&V.lines.length;
  if(same&&(tk.pos===cur.pos||hopTo(cur.pos)))return V.play();
  const s=sstart(cur.pos);speakFrom(tapped===cur.pos||cur.pos-s>14?cur.pos:s);tapped=-1}
let tapped=-1,seeking=false,bad=0;
function hush(){clearInterval(talk.t);clearTimeout(vt);clearTimeout(rt);seeking=false;V.pause();if(Vk==='natural'&&tk)tk.pos=cur.pos;else tk=null;pill('');try{if(navigator.mediaSession)navigator.mediaSession.playbackState='paused'}catch{}}
function ear(){const e=$('ear');e.setAttribute('aria-pressed',S.von);e.setAttribute('aria-label',S.von?'Read aloud is on':'Read aloud')}
function aloud(on){const p=playing;stop();S.von=on;keepS();ear();speed(pace());if(on||p)start(400)}
async function voices(){
  sheet('dvoice');if(!A)try{A=await import('./voice/voice.js')}catch{return $('vp').textContent='Connect to the internet once to set this up.'}
  const have=await A.ready(),mb=Math.round(A.SIZE/1e6);$('vl').hidden=$('vx').hidden=!have;$('vd').hidden=have;if(!getting)$('vd').textContent=`Download (${mb} MB)`;
  if(!getting)$('vp').textContent=have?'Made on your phone, so nothing you read is sent anywhere. These keep reading when you lock your phone or switch apps. Tap one to hear it and use it.':'Smoother than most built-in voices, and it keeps reading when you lock your phone or switch apps. It needs one download and then works offline. The speech is made on your phone, so nothing you read is sent anywhere.';
  $('vl').replaceChildren(...Object.entries(A.VOICES).map(([k,[n,d]])=>{const q=document.createElement('button'),t=document.createElement('span'),m=document.createElement('small');t.textContent=n;m.textContent=d;q.append(t,m);q.setAttribute('aria-pressed',S.eng==='natural'&&S.voice===k);q.onclick=()=>pickVoice(k);return q}));
  $('vph').hidden=!A.Phone.ok();$('vph').setAttribute('aria-pressed',S.eng==='phone')}
function pickVoice(k){
  $('vh').textContent='Can’t hear it? Turn up the volume, and check that Silent Mode is off.';
  S.eng=k==='phone'?'phone':'natural';if(k!=='phone')S.voice=k;S.von=true;keepS();ear();const v=voiceOf();v.unlock();v.clear();speed(S.vw);v.wpm=180;
  for(const q of $('vl').children)q.setAttribute('aria-pressed',k!=='phone'&&q.firstChild.textContent===A.VOICES[k][0]);$('vph').setAttribute('aria-pressed',k==='phone');
  const me=tk={sample:true},hi=()=>{if(tk!==me)return;v.add({id:++vi,text:k==='phone'?'This is how your phone reads.':`Hi, I'm ${A.VOICES[k][0]}. This is how I sound when I read to you.`,gap:.1},S.voice);v.play()};
  if(k==='phone')return hi();const p=$('vp'),was=p.textContent;if(!v.up)p.textContent='Waking the voice. The first time takes a few seconds.';ls.set('voice-try','1');
  v.load(S.voice).then(()=>{v.up=true;ls.set('voice-try','');p.textContent=was;hi()},()=>{ls.set('voice-try','');p.textContent='The voice couldn’t start on this phone. Try again, or use the phone’s own voice below.'})}
let getting=null;
async function getVoice(){
  if(getting){getting.abort();return}const g=getting=new AbortController,mb=A.SIZE/1e6;$('vb').hidden=false;$('vp').textContent='Keep the app open while it downloads.';
  const show=f=>{$('vb').firstChild.style.width=100*f+'%';$('vd').textContent=`Cancel (${Math.round(f*mb)} of ${Math.round(mb)} MB)`};show(0);navigator.storage?.persist?.().catch(()=>{});
  let bad='';try{await A.download(show,g.signal)}catch(e){bad=g.signal.aborted?'Stopped. It will pick up where it left off.':e.name==='QuotaExceededError'?'There isn’t enough free space on this phone.':'The download was interrupted. Tap to pick up where it left off.'}
  getting=null;$('vb').hidden=true;if($('dvoice').open)await voices();if(bad)$('vp').textContent=bad}

/* the ribbon */
function ribbon(){
  const c=$('stream'),w=c.clientWidth,h=c.clientHeight;if(!w||!cur)return;const d=Math.min(3,devicePixelRatio||1);if(c.width!==w*d|0||c.height!==h*d|0){c.width=w*d;c.height=h*d}
  const g=c.getContext('2d'),[a,z]=span(cur),key=a+'-'+z;if(cur.done&&cur.ribOf!==key){cur.ribOf=key;cur.rib=measure(cur,a,z)}const v=cur.rib||Array(72).fill(.4),cs=getComputedStyle(root),N=v.length;g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  const X=i=>8+(w-16)*i/(N-1),mid=i=>h/2+Math.sin(i*.42)*h*.09,A=h*.34,f=Math.max(0,Math.min(1,(cur.pos-a)/Math.max(1,z-1-a))),px=8+(w-16)*f;
  g.beginPath();g.moveTo(X(0),mid(0)-v[0]*A);for(let i=1;i<N;i++){const a=(X(i-1)+X(i))/2;g.bezierCurveTo(a,mid(i-1)-v[i-1]*A,a,mid(i)-v[i]*A,X(i),mid(i)-v[i]*A)}
  for(let i=N-1;i>=0;i--){if(i===N-1){g.lineTo(X(i),mid(i)+v[i]*A);continue}const a=(X(i+1)+X(i))/2;g.bezierCurveTo(a,mid(i+1)+v[i+1]*A,a,mid(i)+v[i]*A,X(i),mid(i)+v[i]*A)}g.closePath();
  g.save();g.clip();g.fillStyle=pick('--line');g.fillRect(0,0,w,h);g.fillStyle=pick('--blue');g.fillRect(0,0,px,h);
  g.restore();
  g.fillStyle=pick('--ink');g.beginPath();g.roundRect(px-2,2,4,h-4,2);g.fill()}
const probe=document.createElement('i');probe.style.display='none';document.body.append(probe);
const pick=v=>{probe.style.color=`var(${v})`;return getComputedStyle(probe).color};
let drag=false;const seek=e=>{const q=$('stream').getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-q.left-8)/(q.width-16))),[a,z]=span(cur);go(Math.max(a,sstart(a+Math.round(f*(z-1-a)))))};
$('stream').onpointerdown=e=>{if(!cur?.done)return;stop();drag=true;$('stream').setPointerCapture(e.pointerId);seek(e)};
$('stream').onpointermove=e=>{if(drag)seek(e)};$('stream').onpointerup=$('stream').onpointercancel=()=>drag=false;
$('stream').onkeydown=e=>{const k={ArrowLeft:-.01,ArrowRight:.01,PageDown:-.1,PageUp:.1}[e.key];if(k){e.preventDefault();e.stopPropagation();const[a,z]=span(cur);go(Math.max(a,Math.min(z-1,cur.pos+Math.round(k*(z-a)))))}};

/* touch: tap to pause, hold to slow, tap a word to read from it */
let P=null;
$('view').addEventListener('pointerdown',e=>{if(e.button)return;P={x:e.clientX,y:e.clientY,was:!!playing,t:setTimeout(()=>{if(playing){slow=true;respeed(0);pill('Slower')}},260)}});
$('view').addEventListener('pointermove',e=>{if(P&&!slow&&Math.hypot(e.clientX-P.x,e.clientY-P.y)>12){clearTimeout(P.t);if(P.was&&S.mode!=='focus')stop();P.moved=true}});
const lift=e=>{if(!P)return;const p=P;P=null;clearTimeout(p.t);if(slow){slow=false;respeed(0);pill('');return}if(e.type==='pointercancel'){if(p.was&&S.mode!=='focus')stop();return}if(p.moved)return;
  if(p.was)return stop();const d=e.target.dataset?.i;if(S.mode!=="focus"&&d!=null){const i=+d;tapped=i;go(i);start(500)}else if(S.mode==='focus')start()};
$('view').addEventListener('pointerup',lift);$('view').addEventListener('pointercancel',lift);$('view').addEventListener('contextmenu',e=>e.preventDefault());
$('view').addEventListener('wheel',()=>{if(playing&&S.mode!=='focus')stop()},{passive:true});
$('page').addEventListener('scroll',()=>{if(playing||!R)return;const p=$('page');if(p.scrollTop<300&&R.from>0)earlier();else if(p.scrollTop+p.clientHeight*2>p.scrollHeight)grow(R.to)},{passive:true});

/* controls */
$('go').onclick=()=>playing?stop():start();$('back').onclick=()=>hop(-1);$('fwd').onclick=()=>hop(1);$('dn').onclick=()=>speed(pace()-stepBy());$('up').onclick=()=>speed(pace()+stepBy());$('ear').onclick=()=>S.eng&&A?aloud(!S.von):voices();$('vset').onclick=()=>{$('dset').close();voices()};$('vph').onclick=()=>pickVoice('phone');$('vd').onclick=getVoice;
$('vx').onclick=async()=>{const x=$('vx');if(x.textContent!=='Tap again to remove'){x.textContent='Tap again to remove';setTimeout(()=>x.textContent='Remove download',3000);return}V?.clear();V?.drop?.();V=null;Vk='';tk=null;if(S.eng==='natural'){S.eng='';S.von=false;keepS();ear();speed(pace())}await A.remove();x.textContent='Remove download';voices()};
$('dvoice').addEventListener('close',()=>{if(tk?.sample){tk=null;V.clear();V.pause()}});
$('modes').onclick=e=>{const m=e.target.dataset.m;if(!m)return;const p=playing;stop();mode(m);R=null;draw();label();if(p)start(600)};
$('out').onclick=()=>leave();addEventListener('hashchange',()=>{if(location.hash!=='#read'&&!$('read').hidden)leave()});
const sheet=d=>{stop();$(d).showModal()};
for(const d of document.querySelectorAll('dialog')){d.addEventListener('click',e=>{if(e.target===d||e.target.classList.contains('close'))d.close()})}
$('aa').onclick=()=>sheet('dset');$('rate').onclick=()=>sheet('dspd');$('sr').oninput=e=>speed(+e.target.value);$('bwhy').onclick=()=>sheet('why');$('bpaste').onclick=()=>sheet('dpaste');
function contents(){
  const b=cur;if(!b?.W.length)return;const L=b.done?b.chapters:[],k=L.length?at(b):-1,n=b.W.length;
  $('toc').replaceChildren(...L.map((x,i)=>{const l=document.createElement('li'),q=document.createElement('button'),t=document.createElement('span'),m=document.createElement('small');
    t.textContent=x.t.trim();m.textContent=mins((L.slice(i+1).find(y=>y.i>x.i)?.i??n)-x.i).replace('under a minute','1 min');if(/^\u2003/.test(x.t))q.classList.add('sub');if(i<k)q.classList.add('done');if(i===k){q.classList.add('cur');q.setAttribute('aria-current','true')}
    q.onclick=()=>{$('dtoc').close();go(x.i)};q.append(t,m);l.append(q);return l}));
  $('none').hidden=L.length>0;$('none').textContent=b.done?'No chapters were found in this book. '+(b.pages.length>1?'You can still jump to a page.':'Drag the ribbon to move through it.'):'Chapters appear once the book has finished loading.';
  $('ff').hidden=L.length<20;$('find').value='';
  $('pgl').hidden=b.pages.length<2;let g=0;for(let i=0;i<b.pages.length&&b.pages[i]<=b.pos;i++)g=i;$('pg').value=g+1;$('pg').max=b.pages.length;$('pgt').textContent=`Go to page (of ${b.pages.length.toLocaleString()})`;
  sheet('dtoc');$('toc').querySelector('.cur')?.scrollIntoView({block:'center'})}
$('where').onclick=$('cb').onclick=contents;$('cp').onclick=()=>chapter(-1);$('cn').onclick=()=>chapter(1);
$('find').oninput=e=>{const q=plain(e.target.value);for(const l of $('toc').children)l.hidden=!plain(l.firstChild.firstChild.textContent).includes(q)};
$('pg').onchange=e=>{const b=cur;$('dtoc').close();go(b.pages[Math.max(1,Math.min(+e.target.value||1,b.pages.length))-1])};
$('size').oninput=e=>{S.size=+e.target.value;keepS();look();if(cur)draw()};$('theme').onchange=e=>{S.theme=e.target.value;keepS();look();ribbon();shelf()};
$('breath').onchange=e=>{S.breath=e.target.checked;keepS();if(cur)average(cur)};$('cite').onchange=e=>{S.cite=e.target.checked;keepS()};
$('usep').onclick=async()=>{const t=$('paste').value.trim();if(!t)return;$('paste').value='';const b=make('paste|'+Date.now(),t.slice(0,50).replace(/\s+/g,' '));addText(b,t);await finish(b);enter(b);shelf()};
$('add').onclick=()=>$('file').click();$('file').onchange=e=>{const f=[...e.target.files];e.target.value='';openFiles(f)};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();openFiles([...e.dataTransfer.files])});
addEventListener('keydown',e=>{if($('read').hidden||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.key===' '&&e.target.matches('button'))return;
  const k={' ':()=>playing?stop():start(),ArrowLeft:()=>hop(-1),ArrowRight:()=>hop(1),ArrowUp:()=>speed(pace()+stepBy()),ArrowDown:()=>speed(pace()-stepBy()),v:()=>$('ear').click(),'[':()=>chapter(-1),']':()=>chapter(1),c:contents,1:()=>$('modes').children[0].click(),2:()=>$('modes').children[1].click(),Escape:leave}[e.key];if(k){e.preventDefault();k()}});
addEventListener('pagehide',()=>note(cur));addEventListener('visibilitychange',()=>{if(document.hidden){if(!(playing==='voice'&&Vk==='natural'))stop();save()}else if(playing==='voice'){S.mode==='focus'?focusWord(cur.pos):light(cur.pos);label();ribbon();navigator.wakeLock?.request('screen').then(l=>playing?wl=l:l.release()).catch(()=>{})}});
new ResizeObserver(()=>{if(!$('read').hidden&&cur&&!playing){R&&S.mode!=='focus'?light(cur.pos,true):draw()}ribbon()}).observe($('view'));
const darkQ=matchMedia('(prefers-color-scheme:dark)');darkQ.addEventListener('change',()=>{ribbon();tint();shelf()});
const isDark=()=>S.theme==='dark'||S.theme==='auto'&&darkQ.matches;
function tint(){document.querySelector('meta[name=theme-color]').content=$('read').hidden?(isDark()?'#02040b':'#1a5cff'):isDark()?'#000000':'#ffffff'}
function look(){if(S.theme==='auto')root.removeAttribute('data-theme');else root.dataset.theme=S.theme;root.style.setProperty('--fs',S.size+'px');$('size').value=S.size;$('theme').value=S.theme;$('breath').checked=S.breath;$('cite').checked=S.cite;tint()}

/* art: flowing bands, drawn from the book's name */
const seed=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.codePointAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}};
const PAL=[['#0b3bd1','#1a5cff','#4d86ff','#0a1f66','#8db4ff'],['#050914','#0c1c4d','#1a5cff','#071030','#3f7bff'],['#1a5cff','#0a1330','#0f3fd6','#5f97ff','#050a1c'],['#0a1330','#122a75','#2f6dff','#050914','#a9c6ff'],['#2f6dff','#1448e0','#0a1b5c','#79a6ff','#0b1230']];
function art(name){const r=seed(name),p=PAL[r()*PAL.length|0],a=r()*6.28,k=1+r()*1.6,am=18+r()*26,tl=(r()-.5)*70;let o=`<rect width="200" height="300" fill="${p[0]}"/>`;
  for(let j=0;j<4;j++){const y=118+j*44+r()*18,f=x=>y+Math.sin(a+j*.7+x/200*3.14*k)*am+tl*(x/200-.5);let d=`M0 300V${f(0).toFixed(1)}`;for(let x=0;x<200;x+=25){const m=(f(x+25)-f(x-25))/6,n=(f(x+50)-f(x))/6;d+=`C${(x+8.33).toFixed(1)} ${(f(x)+m).toFixed(1)} ${(x+16.67).toFixed(1)} ${(f(x+25)-n).toFixed(1)} ${x+25} ${f(x+25).toFixed(1)}`}
    o+=`<path d="${d}V300Z" fill="${p[1+j%4]}"/>`}
  return`<svg viewBox="0 0 200 300" preserveAspectRatio="none" aria-hidden="true">${o}</svg>`}
let seaR=0,seaT=0;
function sea(t){
  const c=$('sea'),w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio||1);if(w){if(c.width!==(w*d|0)||c.height!==(h*d|0)){c.width=w*d;c.height=h*d}
    const g=c.getContext('2d'),dk=isDark(),q=t/9000;g.setTransform(d,0,0,d,0,0);g.fillStyle=dk?'#02040b':'#1a5cff';g.fillRect(0,0,w,h);
    const C=dk?['#06102e','#0a1d58','#0f2f94','#1a5cff','#0a1744','#040a1e']:['#2f6dff','#4b83ff','#1450ea','#0c3cc4','#082a94','#061c66'];
    C.forEach((col,j)=>{const y0=h*(.14+j*.135),am=h*(.05+.012*j);g.beginPath();g.moveTo(0,h);for(let x=0;x<=w+12;x+=12){const u=x/Math.max(w,420);g.lineTo(x,y0+Math.sin(u*4.2+q*(1+j*.13)+j*1.3)*am+Math.sin(u*8.5-q*.7+j)*am*.32+u*h*.05)}g.lineTo(w,h);g.closePath();g.fillStyle=col;g.fill()})}}
function seaLoop(t){seaR=requestAnimationFrame(seaLoop);if(t-seaT<33)return;seaT=t;sea(t)}
function seaOn(){seaOff();if(calm.matches)sea(4000);else seaR=requestAnimationFrame(seaLoop)}function seaOff(){cancelAnimationFrame(seaR)}
new ResizeObserver(()=>{if(calm.matches)sea(4000)}).observe($('hero'));

/* the shelf */
async function shelf(){
  const L=(await all()).filter(m=>m.id!=='sample').map(m=>({...m,p:places.get(pkey(m.id))})),got=new Set(L.map(m=>pkey(m.id)));
  for(const[k,v]of places)if(isFile(k)&&!got.has(k))L.push({id:k,name:v.name,n:v.n,pos:v.pos,p:v,away:true,at:v.at});
  L.sort((a,b)=>(b.p?.at||b.at)-(a.p?.at||a.at));
  const pc=m=>Math.round(100*(m.p?.pos??m.pos)/Math.max(1,m.n-1));
  const open=m=>m.away&&!busy.size?$('file').click():openSaved(m.id);
  const f=L.find(m=>!m.away);$('nt').textContent=f?f.name:'Choose how closely to read';
  if(f){const v=(f.n-(f.p?.pos??f.pos))/pace(),h=v/60|0;$('np').textContent=`${pc(f)}% read. ${h?`About ${h} h ${Math.round(v%60)} min left`:`About ${Math.max(1,Math.round(v))} min left`} ${S.von?'read aloud':'at'} ${S.von?'at '+S.vw:S.wpm} words a minute.`;$('ng').textContent='Keep reading';$('ng').onclick=()=>open(f)}
  else{$('np').textContent='Follow a light down the page, or focus on one word at a time. Add a PDF or EPUB, or try the two-minute tour.';$('ng').textContent='Take the tour';$('ng').onclick=()=>enter(demo())}
  $('edit').hidden=!L.length;
  $('shelf').replaceChildren(...L.map(m=>{const l=document.createElement('li'),o=document.createElement('button'),c=document.createElement('span'),t=document.createElement('b'),i=document.createElement('i'),s=document.createElement('small'),x=document.createElement('button');
    o.className='open';c.className='cover';c.style.display='block';c.innerHTML=art(m.name);t.textContent=m.name;i.style.width=pc(m)+'%';c.append(t,i);s.textContent=m.away?'Place saved. Tap to add the file again.':pc(m)>=99?'Finished':`${pc(m)}% read`;o.append(c,s);o.onclick=()=>open(m);
    x.className='x';x.textContent='✕';x.setAttribute('aria-label','Remove '+m.name);x.onclick=async()=>{if(!x.classList.contains('sure')){x.classList.add('sure');x.textContent='Remove?';return}
      if(cur?.id===m.id){cur.gone=true;cur=null}places.delete(m.away?m.id:pkey(m.id));keepP();if(!m.away)await del(m.id);shelf()};l.append(o,x);return l}));
  if(!L.length){const l=document.createElement('li'),o=document.createElement('button'),c=document.createElement('span'),t=document.createElement('b'),s=document.createElement('small');o.className='open';c.className='cover';c.style.display='block';c.innerHTML=art('tour');t.textContent='How this works';c.append(t);s.textContent='Two-minute tour';o.append(c,s);o.onclick=()=>enter(demo());l.append(o);$('shelf').append(l)}}
$('edit').onclick=()=>{const e=$('home').classList.toggle('edit');$('edit').textContent=e?'Done':'Edit';if(!e)shelf()};

/* clear what earlier versions left on this device */
keepS();for(const k of['lab-log','lab-prefs','ow-prefs','slip-prefs'])try{localStorage.removeItem(k)}catch{}
del('sample');places.delete('sample');keepP();
if(location.hash)history.replaceState(null,'',location.pathname);
if(ls.get('voice-try')==='1'){ls.set('voice-try','');S.von=false;keepS();setTimeout(()=>say('The natural voice closed the app last time, so read aloud is off. The phone’s own voice should work.'),600)}
look();speed(pace());ear();ui();shelf();seaOn();
window.caches?.delete('read-voice-1').catch(()=>{}); // the first natural voice, 140 MB
import('./voice/voice.js').then(async m=>{A=m;if(!m.VOICES[S.voice])S.voice='jasper';if(S.eng==='natural'&&!await m.ready()){S.eng='';S.von=false;ear()}keepS();speed(pace())}).catch(()=>{});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
