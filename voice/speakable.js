/* turns words as printed into words as spoken, keeping track of which printed word each came from */
const ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '),TENS='  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function num(n){if(n<20)return ONES[n];if(n<100)return TENS[n/10|0]+(n%10?' '+ONES[n%10]:'');if(n<1000)return ONES[n/100|0]+' hundred'+(n%100?' '+num(n%100):'');for(const[v,w]of[[1e12,'trillion'],[1e9,'billion'],[1e6,'million'],[1e3,'thousand']])if(n>=v)return num(Math.floor(n/v))+' '+w+(n%v?' '+num(n%v):'');return''}
const year=n=>n%1000<10&&n>=2000?num(n):n%100===0?num(n/100)+' hundred':num(n/100|0)+' '+(n%100<10?'oh ':'')+num(n%100);
const digits=s=>[...s].map(d=>d==='0'?'oh':ONES[d]).join(' ');
function ordinal(n){const s=num(n),L={one:'first',two:'second',three:'third',five:'fifth',eight:'eighth',nine:'ninth',twelve:'twelfth'};return s.replace(/\w+$/,w=>L[w]||(w.endsWith('y')?w.slice(0,-1)+'ieth':w+'th'))}
const GREEK={α:'alpha',β:'beta',γ:'gamma',δ:'delta',ε:'epsilon',ζ:'zeta',η:'eta',θ:'theta',κ:'kappa',λ:'lambda',μ:'mu',ν:'nu',ξ:'xi',π:'pi',ρ:'rho',σ:'sigma',τ:'tau',φ:'phi',ϕ:'phi',χ:'chi',ψ:'psi',ω:'omega',Δ:'delta',Σ:'sigma',Ω:'omega',Θ:'theta',Φ:'phi',Γ:'gamma',Λ:'lambda',Ψ:'psi'};
const SYM={'=':' equals ','<':' less than ','>':' greater than ','≤':' at most ','≥':' at least ','≠':' not equal to ','≈':' about ','±':' plus or minus ','×':' times ','÷':' divided by ','+':' plus ','−':' minus ','&':' and ','%':' percent','°':' degrees','§':' section ','@':' at ','²':' squared','³':' cubed','→':' to ','∞':' infinity ','√':' root ','∑':' sum ','•':'','·':'','†':'','‡':'','*':'','#':' number ','_':' ','^':' ','|':' ','~':' about ','\\':' ','©':'','®':'','™':''};
const ABBR={'e.g.':'for example','i.e.':'that is','etc.':'et cetera','vs.':'versus','vs':'versus','al.':'al','cf.':'compare','fig.':'figure','figs.':'figures','eq.':'equation','ch.':'chapter','vol.':'volume','pp.':'pages','no.':'number','dr.':'Doctor','mr.':'Mister','mrs.':'Missus','ms.':'Miz','prof.':'Professor','st.':'Saint','approx.':'approximately','w/':'with','w/o':'without','ed.':'edition','eds.':'editors','jr.':'junior','sr.':'senior'};
export function speakable(raw){
  let w=raw.normalize('NFKC').replace(/[\u2018\u2019\u201b\u2032`´]/g,"'").replace(/[\u201c-\u201f\u2033«»"]/g,'').replace(/[\u2010\u2011]/g,'-').replace(/\u2026/g,'...').replace(/\u00ad|[\u200b-\u200f\ufeff]/g,'');
  const open=/^[(\[{]/.test(w),shut=/[)\]}][.,;:!?]*$/.test(w);w=w.replace(/[(\[{)\]}]/g,'');
  const tail=(w.match(/[.,;:!?]+$/)||[''])[0],core=w.slice(0,w.length-tail.length),low=(core+(tail[0]==='.'?'.':'')).toLowerCase();
  let t,end=tail.replace(/\.{2,}/,'.');
  if(/^(https?:|www\.)/i.test(core))t='link';
  else if(ABBR[low]){t=ABBR[low];end=tail.replace(/^\./,'')}
  else if(ABBR[core.toLowerCase()])t=ABBR[core.toLowerCase()];
  else t=core.replace(/[–—]/g,(m,i)=>/\d/.test(core[i-1])&&/\d/.test(core[i+1])?' to ':', ').replace(/(\d)-(?=\d)/g,'$1 to ').replace(/^-(?=[.\d])/,'minus ')
    .replace(/([$£€])(\d[\d,]*)(?:\.(\d\d))?(?!\d)/g,(m,c,a,b)=>a.replace(/,/g,'')+' '+({'$':'dollars','£':'pounds','€':'euros'})[c]+(b&&+b?' '+(+b):''))
    .replace(/(\d+)(st|nd|rd|th)\b/gi,(m,n)=>ordinal(+n)).replace(/\b(1[1-9]|20)(\d\d)(s?)\b(?![.,]?\d)/g,(m,a,b,s)=>{const y=year(+(a+b));return s?y.replace(/y$/,'ie')+'s':y})
    .replace(/\d{1,3}(,\d{3})+/g,m=>m.replace(/,/g,'')).replace(/(\d*)\.(\d+)/g,(m,a,b)=>(a&&a!=='0'?num(+a):a?'zero':'')+' point '+digits(b)).replace(/\d+/g,m=>m.length>13?digits(m):num(+m))
    .replace(/[α-ωϕΔΣΩΘΦΓΛΨ]/g,c=>' '+GREEK[c]+' ').replace(/\//g,' ').replace(/[=<>≤≥≠≈±×÷+−&%°§@²³→∞√∑•·†‡*#_^|~\\©®™]/g,c=>SYM[c]??' ')
    .replace(/[^\p{Script=Latin}\d\s'.,;:!?-]/gu,' ');
  t=t.replace(/\s+/g,' ').replace(/ ,/g,',').trim();if(!/[\p{L}\d]/u.test(t))return'';
  return(open?'\u0001':'')+t+(end||(shut?',':''))}
/* a line of printed words -> what to say, and how long each word should take */
const syllables=s=>{const x=s.toLowerCase().replace(/[^a-z]/g,'');if(!x)return 1;let n=(x.match(/[aeiouy]+/g)||[]).length;if(n>1&&/e$/.test(x)&&!/(le|ye)$/.test(x))n--;return Math.max(1,n)};
export function line(words){
  let text='';const w=[];
  for(const x of words){if(/^[–—-]+$/.test(x)){if(text&&!/[.,;:!?]$/.test(text))text+=',';w.push(.5);continue}
    let t=speakable(x),n=0;if(t[0]==='\u0001'){t=t.slice(1);if(text&&!/[.,;:!?]$/.test(text)){text+=',';}}
    if(t){text+=(text?' ':'')+t;const parts=t.split(/\s+/);n=parts.reduce((a,p)=>a+.62+.78*syllables(p)+.025*p.replace(/[^\p{L}\d]/gu,'').length,0);if(/[,:;]/.test(t.slice(-1)))n+=.45;if(/[.!?]$/.test(t))n+=.9}w.push(n)}
  text=text.replace(/;/g,',').replace(/,+(?=[.!?,])/g,'');if(text&&!/[.!?]$/.test(text))text=text.replace(/[,:]$/,'')+'.';
  if(text)text=text[0].toUpperCase()+text.slice(1);return{text,w}}
