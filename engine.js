/* On-device storage, and reading PDF, EPUB and HTML into words. */
/* storage: IndexedDB, with an in-memory fallback */
const mem={meta:new Map,text:new Map};let dbp;
const db=()=>dbp??=new Promise(r=>{try{const q=indexedDB.open('oneword',1);q.onupgradeneeded=()=>{q.result.createObjectStore('meta',{keyPath:'id'});q.result.createObjectStore('text',{keyPath:'id'})};q.onsuccess=()=>r(q.result);q.onerror=q.onblocked=()=>r(null)}catch{r(null)}});
async function tx(store,mode,fn){const d=await db();if(!d)return;return new Promise((r,j)=>{const t=d.transaction(store,mode),q=fn(t.objectStore(store));t.oncomplete=()=>r(q.result);t.onerror=t.onabort=()=>j(t.error)})}
async function put(s,v){mem[s].set(v.id,v);try{await tx(s,'readwrite',o=>o.put(v));if(await db())mem.text.delete(v.id)}catch{say('This browser had no room to keep the book. It stays readable until you close the page.')}}
async function get(s,id){return mem[s].get(id)??await tx(s,'readonly',o=>o.get(id)).catch(()=>null)}
async function all(){const m=new Map((await tx('meta','readonly',o=>o.getAll()).catch(()=>[])??[]).map(x=>[x.id,x]));for(const[k,v]of mem.meta)m.set(k,v);return[...m.values()].sort((a,b)=>b.at-a.at)}
async function del(id){mem.meta.delete(id);mem.text.delete(id);for(const s of['meta','text'])await tx(s,'readwrite',o=>o.delete(id)).catch(()=>{})}
const ls={get(k){try{return localStorage.getItem(k)}catch{}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

/* book model: W words, P indexes that begin a paragraph */
const make=(id,name)=>({id,name,W:[],P:new Set,pages:[],chapters:[],pos:0,done:false,avg:1});
const clean=s=>s.replace(/[\ufb00-\ufb06]/g,c=>c.normalize('NFKC')).replace(/[\u00ad\u200b\ufeff\u0000]/g,'');
function add(b,line,brk){
  const w=clean(line).split(/\s+/).filter(Boolean);if(!w.length)return;
  const last=b.W.length-1;
  if(!brk&&last>=0&&/[a-z]-$/.test(b.W[last])&&/^[a-z]/.test(w[0]))b.W[last]=b.W[last].slice(0,-1)+w.shift();
  if(brk||last<0)b.P.add(b.W.length);
  for(const x of w)b.W.push(x);
}
const addText=(b,t)=>{for(const p of t.split(/\n+/))add(b,p,true)};
function pack(b){let s=[],q=[];b.W.forEach((w,i)=>{if(i&&b.P.has(i)){s.push(q.join(' '));q=[]}q.push(w)});s.push(q.join(' '));return s.join('\n')}
function unpack(b,t){for(const p of t.split('\n')){b.P.add(b.W.length);for(const w of p.split(' '))if(w)b.W.push(w)}}
/* PDF: read in slices, page by page */
function pageLines(items){
  const rot=items.filter(i=>i.str?.trim()&&Math.abs(i.transform[1])>Math.abs(i.transform[0])).length,real=items.filter(i=>i.str?.trim()).length;
  const L=[];let c=null;
  for(const it of items){
    if(it.str===undefined)continue;
    const[a,bb,,,x,y]=it.transform,h=it.height||Math.hypot(a,bb)||10;
    if(rot&&rot<real/2&&Math.abs(bb)>Math.abs(a))continue;
    if(rot>=real/2&&real){if(!c)L.push(c={t:'',y:0,h:10,x0:0,x1:0});c.t+=it.str+(it.hasEOL?' ':'');continue}
    if(it.str.trim()){
      if(!c||Math.abs(y-c.y)>.5*Math.max(h,c.h)||x<c.x1-3*h){L.push(c={t:'',y,h,x0:x,x1:x})}
      else if(x-c.x1>.15*h&&!/\s$/.test(c.t))c.t+=' ';
      c.t+=it.str;c.x1=x+it.width;c.h=Math.max(c.h,h);
    }else if(c&&it.str)c.t+=' ';
    if(it.hasEOL)c=null;
  }
  return L.filter(l=>l.t.trim());
}
const key=t=>t.trim().toLowerCase().replace(/\d+/g,'#').replace(/\s+/g,' ');
const bare=k=>/^[\W_]*(page )?(#|[ivxl]+)( of #)?[\W_]*$/.test(k);
const edge=(L,i)=>i<2||i>=L.length-2;
async function readPdf(b,file){
  if(!window.pdfjsLib)throw Error('The PDF engine did not load. Check your connection and reload.');
  pdfjsLib.GlobalWorkerOptions.workerSrc=PDFW;
  const range=new pdfjsLib.PDFDataRangeTransport(file.size,new Uint8Array(await file.slice(0,65536).arrayBuffer()));
  const task=pdfjsLib.getDocument({range,disableAutoFetch:true,disableStream:true,isEvalSupported:false,useSystemFonts:true,verbosity:0});
  range.requestDataRange=(s,e)=>file.slice(s,e).arrayBuffer().then(a=>range.onDataRange(s,new Uint8Array(a)),()=>task.destroy());
  task.onPassword=()=>{task.destroy();b.locked=true};
  let doc;try{doc=await task.promise}catch(e){throw Error(b.locked?'This PDF is password-protected. Save an unlocked copy and open that.':'This PDF could not be read. It may be damaged.')}
  const n=doc.numPages,seen=new Map;let buf=[],bad=0,lh=0;
  const flush=()=>{
    for(const{L}of buf)new Set(L.filter((_,i)=>edge(L,i)).map(l=>key(l.t))).forEach(k=>seen.set(k,(seen.get(k)||0)+1));
    for(const{L:raw}of buf){
      b.pages.push(b.W.length);
      const L=raw.filter((l,i)=>{const k=key(l.t);return!(edge(raw,i)&&(bare(k)||seen.get(k)>=3))});
      const wide=Math.max(0,...L.map(l=>l.x1-l.x0));let p=null;
      for(const l of L){
        const end=b.W[b.W.length-1]||'',stop=/[.!?:]["'”’)\]]*$/.test(end);let brk=false;
        if(p){const g=p.y-l.y;brk=g>1.9*Math.max(p.h,l.h)||Math.abs(l.h-p.h)>.2*p.h&&g>0&&Math.abs(l.h-p.h)>1.5||stop&&(p.x1-p.x0<.85*wide||l.x0-p.x0>.8*l.h&&g>0)}
        else brk=stop||lh>0&&Math.abs(l.h-lh)>Math.max(1.5,.2*lh); // a heading at the top of a page
        add(b,l.t,brk);p=l;lh=l.h;
      }
    }
    buf=[];average(b);grew(b);
  };
  for(let i=1;i<=n;i++){
    try{const pg=await doc.getPage(i),tc=await pg.getTextContent();buf.push({L:pageLines(tc.items)});pg.cleanup()}catch{buf.push({L:[]});bad++}
    if(buf.length>=(i<=10?10:25)||i===n){b.prog=`Loading page ${i.toLocaleString()} of ${n.toLocaleString()}`;flush();if(i%200===0)await doc.cleanup().catch(()=>{})}
  }
  try{
    const o=await doc.getOutline()||[];
    const walk=async(a,d)=>{for(const x of a){let t=x.dest;if(typeof t==='string')t=await doc.getDestination(t);if(t?.[0]!=null){const pi=typeof t[0]==='number'?t[0]:await doc.getPageIndex(t[0]).catch(()=>-1);if(pi>=0&&b.chapters.length<600)b.chapters.push({t:'\u2003'.repeat(d)+x.title,i:b.pages[pi]??0})}if(d<1&&x.items)await walk(x.items,d+1)}};
    await walk(o,0);
  }catch{}
  await task.destroy();
  if(b.W.length<n*8)b.warn=b.W.length<20?'scan':`Very little text was found in ${n} pages, so parts of this PDF are probably scanned images. Run it through OCR first to read those.`;
  else if(bad)b.warn=`${bad} of ${n} pages could not be read and were skipped.`;
}

/* EPUB and HTML */
const BLOCK=new Set('p div section article h1 h2 h3 h4 h5 h6 li blockquote tr dt dd figcaption pre aside header footer ul ol table hr br'.split(' '));
function textOf(node){let s='';const go=n=>{if(n.nodeType===3){s+=n.data.replace(/\s+/g,' ');return}if(n.nodeType!==1&&n.nodeType!==9)return;const t=n.localName;if(/^(script|style|head|nav|svg|math)$/.test(t))return;const k=BLOCK.has(t);if(k)s+='\n';for(const c of n.childNodes)go(c);if(k)s+='\n';else if(t==='td'||t==='th')s+=' '};go(node);return s}
const xml=(t,type)=>{const d=new DOMParser().parseFromString(t,type);return d.getElementsByTagName('parsererror').length?new DOMParser().parseFromString(t,'text/html'):d};
const els=(d,n)=>[...d.getElementsByTagNameNS('*',n)];
const res=(base,h)=>decodeURIComponent(new URL(h,'http://x/'+base).pathname.slice(1));
async function readEpub(b,file){
  if(!window.JSZip)throw Error('The EPUB engine did not load. Check your connection and reload.');
  let z;try{z=await JSZip.loadAsync(file)}catch{throw Error('This EPUB could not be opened. It may be damaged.')}
  const rd=async p=>(await(z.file(p)||z.file(encodeURI(p)))?.async('string'))??'';
  const enc=await rd('META-INF/encryption.xml');
  if(/\.x?html?["']/i.test(enc))throw Error('This EPUB is copy-protected (DRM), so its text cannot be read here.');
  const opfp=els(xml(await rd('META-INF/container.xml'),'text/xml'),'rootfile')[0]?.getAttribute('full-path');
  if(!opfp)throw Error('This file is not a valid EPUB.');
  const opf=xml(await rd(opfp),'text/xml'),man={};
  for(const i of els(opf,'item'))man[i.getAttribute('id')]={p:res(opfp,i.getAttribute('href')),m:i.getAttribute('media-type'),pr:i.getAttribute('properties')||''};
  const ti=els(opf,'title')[0]?.textContent.trim();if(ti)b.name=ti;
  const lab={},put1=(p,t)=>{if(p&&t&&!lab[p])lab[p]=t.trim().replace(/\s+/g,' ')};
  for(const m of Object.values(man)){try{
    if(m.pr.includes('nav'))for(const a of els(xml(await rd(m.p),'application/xhtml+xml'),'a'))a.getAttribute('href')&&put1(res(m.p,a.getAttribute('href')),a.textContent);
    else if(m.m==='application/x-dtbncx+xml')for(const a of els(xml(await rd(m.p),'text/xml'),'navPoint'))put1(res(m.p,els(a,'content')[0].getAttribute('src')),els(a,'text')[0].textContent);
  }catch{}}
  const sp=els(opf,'itemref');let k=0;
  for(const r of sp){
    const m=man[r.getAttribute('idref')];k++;if(!m||m.pr.includes('nav'))continue;
    const d=xml(await rd(m.p),'application/xhtml+xml'),at=b.W.length;
    addText(b,textOf(d.body||els(d,'body')[0]||d));
    if(b.W.length>at){const h=lab[m.p]||(els(d,'h1')[0]||els(d,'h2')[0])?.textContent.trim().replace(/\s+/g,' ');if(h)b.chapters.push({t:h.slice(0,120),i:at})}
    if(k%5===0||k===sp.length){b.prog=`Loading section ${k} of ${sp.length}`;average(b);grew(b);await new Promise(r=>setTimeout(r))}
  }
}

