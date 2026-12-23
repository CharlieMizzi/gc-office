/* GC Projects Office: bookkeeping, time sheets, site log, materials, budgets and suppliers per project. */
'use strict';
{
/* ---------- helpers ---------- */
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);const x=new Date(y,m-1,d+n);return x.getFullYear()+'-'+pad(x.getMonth()+1)+'-'+pad(x.getDate())};
const EUR=new Intl.NumberFormat('en-MT',{style:'currency',currency:'EUR'});
const eur=n=>EUR.format(n||0);
const h=n=>(Math.round((n||0)*100)/100).toLocaleString('en-MT',{maximumFractionDigits:2});
const fdate=s=>{if(!s)return'';const [y,m,d]=s.split('-');return d&&m&&y?`${d}/${m}/${y}`:s};
const tot=r=>num(r.net)+num(r.vat);
const mins=t=>{if(!t)return null;const [a,b]=t.split(':').map(Number);return a*60+(b||0)};
const fieldHrs=r=>{const a=mins(r.tin),b=mins(r.tout);if(a==null||b==null)return 0;let m=b-a;if(m<0)m+=1440;return Math.max(0,m-num(r.brk))/60};
const rate=id=>num(D.people.get(id)?.rate);
/* Project balance (excl. VAT): contract + agreed variations - paid. Paid = paid before the app + Revenue marked Paid in Bookkeeping. */
const vOK=v=>v.approved===true||v.approved==='true'||(v.approved==null&&v.status==='Agreed');
const vBilled=v=>v.billed===true||v.billed==='true';
const retHeld=p=>p.retDone===true||p.retDone==='true'?0:num(p.retention);
const MONEYISH=['retDate','retDone'];const seeF=f=>FULL()||(f[2]!=='money'&&!MONEYISH.includes(f[0]));
const vOpen=v=>!vOK(v)&&v.status!=='Rejected';
const bal=pid=>{const p=D.projects.get(pid)||{};const vars=rows('variations').filter(v=>v.project===pid&&vOK(v)).reduce((t,v)=>t+num(v.amount),0);
 const rv=rows('txns').filter(x=>x.project===pid&&x.kind==='Revenue');const inApp=rv.filter(x=>x.status==='Paid').reduce((t,x)=>t+num(x.net),0);
 const part=rv.filter(x=>x.status==='Part paid').length;const paid=num(p.paidBefore)+inApp;const total=num(p.value)+vars;
 const pend=rows('variations').filter(v=>v.project===pid&&vOpen(v)).reduce((t,v)=>t+num(v.amount),0);
 const tobill=rows('variations').filter(v=>v.project===pid&&vOK(v)&&!vBilled(v)).reduce((t,v)=>t+num(v.amount),0);
 return {contract:num(p.value),vars,pend,tobill,total,paid,inApp,before:num(p.paidBefore),bal:total-paid,part}};
const isInt=r=>!r.project&&r.kind!=='Revenue';
const tproj=r=>r.project?pname(r.project):r.kind!=='Revenue'?'Internal expense':'';
const pname=id=>{const p=D.projects.get(id);return p?((p.code?p.code+' · ':'')+p.name):''};
const person=id=>Array.isArray(id)?id.map(x=>D.people.get(x)?.name||'').filter(Boolean).join(', '):(D.people.get(id)?.name||'');
const permitTag=r=>!r.permit?'':r.permitDone?'<span class="tag g">Permit done</span>':'<span class="tag r">Permit needed</span>';
const toolLoc=r=>[r.where==='On site'||r.where==='With person'||r.where==='In van'?'':r.where,pname(r.project),person(r.person)].filter(Boolean).join(' · ')||r.where||'';
const locTag=r=>`<span class="tag ${({'In store':'','On site':'b','With person':'g','In van':'g','Under repair':'a','Lost':'r','Retired':''})[r.where]||''}">${esc(r.where||'?')}</span> ${esc([pname(r.project),person(r.person)].filter(Boolean).join(' · '))}`;
const supPhone=n=>{const x=rows('suppliers').find(s=>String(s.name).toLowerCase()===String(n||'').toLowerCase());return x?.phone||''};
const isPer=t=>t==='person'||t==='people';
const ids=v=>Array.isArray(v)?v:(v?[v]:[]);
const rows=k=>[...D[k].entries()].map(([id,r])=>({...r,_id:id}));
const inPf=r=>!ui.pf||r.project===ui.pf;
const toast=m=>{const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',3200)};
const field=(k,key)=>S[k].f.find(f=>f[0]===key);
const show=(k,key,r)=>{const f=field(k,key);const v=r[key];if(!f)return esc(v);
  if(k==='projects'&&key==='status'&&v)return `<span class="tag ${stat(v)?.color??''}">${esc(v)}</span>`;
  switch(f[2]){case'date':return esc(fdate(v));case'project':return k==='txns'&&!v&&r.kind!=='Revenue'?'<span class="tag">Internal expense</span>':esc(pname(v));case'person':case'people':return esc(person(v));case'check':return v?'Yes':'';case'money':return v===''||v==null?'':esc(eur(num(v)));
   case'select':return v?`<span class="tag ${tagc(v)}">${esc(v)}</span>`:'';default:return esc(v)}};
const tagc=v=>({Revenue:'g',Expense:'b',Paid:'g',Unpaid:'r','Part paid':'a',Issue:'r','Health & safety':'r',High:'r',Open:'a','In progress':'b',Requested:'a',Booked:'b',Confirmed:'g','To do':'',Waiting:'a',Done:'g',Resolved:'g',Active:'g',Complete:'g',Quoting:'b','On hold':'a',Snagging:'a',Needed:'r',Quoted:'a',Ordered:'b',Delivered:'g','On site':'g',Inactive:'',Instruction:'b'}[v]||'');

/* ---------- config ---------- */
const DEF_STATUS=[{name:'Quoting',color:'b'},{name:'Active',color:'g'},{name:'On hold',color:'a'},{name:'Snagging',color:'a'},{name:'Complete',color:'',closed:1}];
const COLORS=[['g','Green'],['b','Blue'],['a','Amber'],['r','Red'],['','Grey']];
const statuses=()=>{const it=D.settings?.get('projectStatus')?.items;return Array.isArray(it)&&it.length?it:DEF_STATUS};
const stat=n=>statuses().find(x=>x.name===n);
const isClosed=n=>!!stat(n)?.closed;
/* VAT: type the gross (incl. VAT) and the net and VAT are worked out. Malta rates. */
const VAT_RATES=['18%','12%','7%','5%','0%'];
const r2=n=>Math.round(n*100)/100;
const splitVat=(gross,rate)=>{const g=num(gross),p=num(String(rate??'18').replace('%',''));const net=r2(g/(1+p/100));return {net,vat:r2(g-net)}};
const vatFill=row=>{if(row.gross===''||row.gross==null)return row;const {net,vat}=splitVat(row.gross,row.vatrate||'18%');row.net=String(net);row.vat=String(vat);return row};
const COST_CATS=['Materials','Labour','Subcontract','Plant & tools','Transport','Fuel','Permits & fees','Overheads','Other'];
const REV_CATS=['Deposit','Stage payment','Final invoice','Variation','Retention release','Other income'];
const TOOL_CATS=['Power tool','Hand tool','Plant / machine','Ladder / scaffold','Measuring / laser','Safety','Other'];
const TOOL_PLACES=['In store','On site','With person','In van','Under repair','Lost','Retired'];
const BUDGET_CATS=['Labour','Materials','Subcontract','Plant & tools','Transport','Permits & fees','Overheads','Contingency'];
const STAGES=['Site set-up','Demolition / strip-out','Excavation','Structure','Masonry','Roofing','First fix (plumbing & electrical)','Plastering','Screeding','Tiling','Second fix','Joinery','Painting & finishes','Snagging','Handover'];
/* Lists Charles can edit in Settings. Each: [id, label, defaults, [collection, field, filter]] */
const LISTS=[['cost','Bookkeeping: expense categories',COST_CATS,['txns','category',r=>r.kind!=='Revenue']],
 ['rev','Bookkeeping: revenue categories',REV_CATS,['txns','category',r=>r.kind==='Revenue']],
 ['budget','Budget categories',BUDGET_CATS,['budget','category']],
 ['activity','Management time: activities',['Site visit','Planning','Quoting / estimating','Client meeting','Supplier meeting','Design','Admin','Travel'],['mgmt','activity']],
 ['logtype','Site log: entry types',['Daily info','Instruction','Issue','Delivery','Health & safety','Variation request'],['logs','type']],
 ['matkind','Materials & tools: types',['Material','Tool','Plant hire'],['materials','kind']],
 ['bookkind','Subcontractors: types',['Subcontractor','Supplier delivery','Plant hire','Service'],['bookings','kind']],
 ['bookstatus','Subcontractors: statuses',['Requested','Quoted','Booked','Confirmed','On site','Done','Cancelled'],['bookings','status'],'Keep “Done” and “Cancelled” with those names: Done bookings drop off the Overview, and Cancelled ones are left out of costs and reports.'],
 ['toolcat','Tool log: categories',TOOL_CATS,['tools','category']],
 ['stage','Project plan: stage names',STAGES,['phases','name']],
 ['vartype','Variations: types',['Variation','Change of scope','Extra work'],['variations','type']]];
const LST=id=>{const v=D.settings?.get('lists')?.items?.[id];return Array.isArray(v)&&v.length?v:(LISTS.find(x=>x[0]===id)?.[2]||[])};

/* field: [key,label,type,required,options/extra] */
const S={
 txns:{t:'Bookkeeping',one:'transaction',c:'var(--blue)',sub:'Daily expenses and revenue, per project. Amounts in euro.',
  f:[['date','Date','date',1],['kind','Type','select',1,['Expense','Revenue']],['project','Project','project'],['category','Category','select',1,()=>[...LST('cost'),...LST('rev')]],['party','Supplier / client','supplierlist'],['ref','Invoice / receipt no.','text'],['desc','Description','text'],['gross','Gross amount € (incl. VAT)','money'],['vatrate','VAT rate','select',0,VAT_RATES],['net','Net amount €','money',1],['vat','VAT €','money'],['status','Payment','select',0,['Paid','Unpaid','Part paid']],['method','Method','select',0,['Bank transfer','Card','Cash','Cheque','Direct debit']],['notes','Notes','textarea']],
  cols:['date','kind','project','category','party','desc','status',{k:'total',l:'Total €',n:1,v:r=>tot(r),fmt:eur}],
  def:()=>({date:today(),kind:'Expense',status:'Paid',method:'Bank transfer',vatrate:'18%'})},
 field:{t:'Field time',one:'time entry',c:'var(--amber)',sub:'Admin records each field worker\'s time in and out, and the project they worked on.',
  f:[['date','Date','date',1],['person','Worker','person',1,'Field worker'],['project','Project','project',1],['tin','Time in','time',1],['tout','Time out','time',1],['brk','Break (minutes)','number'],['task','Work done','text'],['notes','Notes','textarea']],
  cols:['date','person','project','tin','tout',{k:'hrs',l:'Hours',n:1,v:r=>fieldHrs(r),fmt:h},{k:'cost',l:'Cost €',n:1,v:r=>fieldHrs(r)*rate(r.person),fmt:eur},'task'],
  def:()=>({date:today(),tin:'07:00',tout:'16:00',brk:30})},
 mgmt:{t:'Management time',one:'time entry',c:'var(--red)',sub:'Managers record the hours they spend on each project.',
  f:[['date','Date','date',1],['person','Name','person',1,'Management'],['project','Project','project',1],['hours','Hours','number',1],['activity','Activity','select',0,()=>LST('activity')],['notes','Notes','textarea']],
  cols:['date','person','project','activity',{k:'hours',l:'Hours',n:1,v:r=>num(r.hours),fmt:h},{k:'cost',l:'Cost €',n:1,v:r=>num(r.hours)*rate(r.person),fmt:eur},'notes'],
  def:()=>({date:today(),activity:'Site visit'})},
 tasks:{t:'Tasks',one:'task',c:'var(--blue)',sub:'Book tasks for each project: who does what, and by when.',
  f:[['project','Project','project',1],['title','Task','text',1],['owner','Assigned to','people'],['start','Start','date'],['due','Due','date'],['status','Status','select',1,['To do','In progress','Waiting','Done']],['priority','Priority','select',0,['Low','Normal','High']],['notes','Notes','textarea']],
  cols:['due','project','title','owner','status','priority','start'],
  def:()=>({status:'To do',priority:'Normal',start:today()})},
 logs:{t:'Site log',one:'log entry',c:'var(--green)',sub:'Daily information, instructions and issues for each project.',
  f:[['date','Date','date',1],['project','Project','project',1],['type','Type','select',1,()=>LST('logtype')],['title','Title','text',1],['detail','Details','textarea'],['priority','Priority','select',0,['Low','Normal','High']],['status','Status','select',0,['Open','In progress','Resolved']],['owner','Assigned to','person']],
  cols:['date','project','type','title','priority','status','owner'],
  def:()=>({date:today(),type:'Daily info',priority:'Normal',status:'Open'})},
 materials:{t:'Materials & tools',one:'item',c:'var(--amber)',sub:'What each project needs, and by when.',
  f:[['project','Project','project',1],['kind','Type','select',1,()=>LST('matkind')],['item','Item','text',1],['qty','Quantity','number'],['unit','Unit','text'],['needed','Needed on site by','date'],['supplier','Supplier','supplierlist'],['cost','Estimated cost €','money'],['status','Status','select',0,['Needed','Quoted','Ordered','Delivered','On site','Returned','Cancelled']],['notes','Notes','textarea']],
  cols:['needed','project','kind','item',{k:'qtyu',l:'Qty',v:r=>(r.qty??'')+' '+(r.unit||'')},'supplier','status',{k:'cost',l:'Est. €',n:1,v:r=>num(r.cost),fmt:eur}],
  def:()=>({kind:'Material',status:'Needed'})},
 budget:{t:'Budgets',one:'budget line',c:'var(--blue)',sub:'Budget per project and category, compared with actual cost from bookkeeping and time sheets.',
  f:[['project','Project','project',1],['category','Category','select',1,()=>LST('budget')],['desc','Description','text'],['amount','Budget €','money',1]],
  cols:['project','category','desc',{k:'amount',l:'Budget €',n:1,v:r=>num(r.amount),fmt:eur}],
  def:()=>({category:'Materials'})},
 bookings:{t:'Subcontractors & suppliers',one:'booking',c:'var(--green)',sub:'Book subcontractors and suppliers on a project, and track them from request to done.',
  f:[['project','Project','project',1],['kind','Type','select',1,()=>LST('bookkind')],['supplier','Company','supplierlist',1],['work','Work / scope','text',1],['start','Start / delivery date','date'],['end','Finish date','date'],['status','Status','select',1,()=>LST('bookstatus')],['permit','Local permit needed','check'],['permitDone','Permit obtained','check'],['cost','Agreed price €','money'],['notes','Notes','textarea']],
  cols:['start','project','kind','supplier','work','end','status',{k:'pm',l:'Permit',html:1,v:r=>permitTag(r)},{k:'ph',l:'Phone',v:r=>supPhone(r.supplier)},{k:'cost',l:'Price €',n:1,v:r=>num(r.cost),fmt:eur}],
  def:()=>({kind:'Subcontractor',status:'Requested'})},
 suppliers:{t:'Suppliers',one:'supplier',c:'var(--green)',sub:'Supplier and subcontractor contacts and information.',
  f:[['name','Company','text',1],['type','Type','select',0,['Supplier','Subcontractor','Both']],['trade','Supplies / trade','text'],['contact','Contact person','text'],['phone','Phone','text'],['email','Email','text'],['website','Website','text'],['vatno','VAT no.','text'],['address','Address','text'],['terms','Payment terms','text'],['rating','Rating','select',0,['★★★★★','★★★★','★★★','★★','★']],['notes','Notes','textarea']],
  cols:['name','type','trade','contact','phone','email','terms','rating'],
  def:()=>({})},
 projects:{t:'Projects',one:'project',c:'var(--red)',sub:'Your jobs. Every other page links back to these.',
  f:[['code','Code','text'],['name','Project name','text',1],['client','Client','text'],['site','Site address','text'],['status','Status','select',0,()=>statuses().map(x=>x.name)],['start','Start','date'],['end','Target finish','date'],['value','Contract value € (excl. VAT)','money'],['paidBefore','Paid before using this app € (excl. VAT)','money'],['retention','Retention held by the client € (excl. VAT)','money'],['retDate','Retention can be collected from','date'],['retDone','Retention collected','check'],['notes','Scope and notes','textarea']],
  cols:['code','name','client','site','status','start','end',{k:'value',l:'Contract €',n:1,v:r=>num(r.value),fmt:eur},{k:'vars',l:'Variations €',n:1,v:r=>bal(r._id).vars,fmt:eur},{k:'tobill',l:'Var. to bill €',n:1,v:r=>bal(r._id).tobill,fmt:eur},{k:'ret',l:'Retention €',n:1,v:r=>retHeld(r),fmt:eur},{k:'retd',l:'Retention due',html:1,v:r=>retHeld(r)?(r.retDate&&r.retDate<=today()?`<span class="tag r">Collect now (${esc(fdate(r.retDate))})</span>`:esc(fdate(r.retDate)||'No date')):''},{k:'paid',l:'Paid €',n:1,v:r=>bal(r._id).paid,fmt:eur},{k:'bal',l:'Balance €',n:1,v:r=>bal(r._id).bal,fmt:eur}],
  def:()=>({status:statuses().find(x=>!x.closed)?.name||''})},
 tools:{t:'Tool log',one:'tool',c:'var(--amber)',sub:'Every company tool and where it is now. Record a move whenever a tool goes to a site, a person, the van, the store or for repair.',
  f:[['name','Tool','text',1],['tag','Tool no. / serial','text'],['category','Category','select',0,()=>LST('toolcat')],['where','Where is it now','select',1,TOOL_PLACES],['project','Project / site','project'],['person','With person','person'],['since','Since','date'],['value','Value €','money'],['notes','Notes','textarea']],
  cols:['tag','name','category',{k:'loc',l:'Where now',html:1,v:r=>locTag(r)},{k:'since',l:'Since',v:r=>fdate(r.since)},{k:'mb',l:'Moved by',v:r=>r.movedBy||r.updatedBy||''}],
  def:()=>({where:'In store',since:today()})},
 variations:{t:'QS',one:'variation / extra work',c:'var(--red)',sub:'Variations, changes of scope and extra works for every project. Tick Approved once the client agrees, and Billed once it is invoiced. The same entries show inside each project.',
  f:[['project','Project','project',1],['varno','Variation no.','text'],['type','Type','select',1,()=>LST('vartype')],['date','Date','date',1],['desc','What changed','text',1],['amount','Amount € (excl. VAT, minus for work taken out)','money',1],['ref','Reference','text'],['approved','Approved by the client','check'],['billed','Billed to the client (invoiced)','check'],['todo','To be done (adds it to Tasks and the Project plan, without a date)','check'],['notes','Notes','textarea']],
  cols:['varno',{k:'type',l:'Type',v:r=>r.type||'Variation'},'date','project','desc',{k:'amount',l:'Amount €',n:1,v:r=>num(r.amount),fmt:eur},{k:'ok',l:'Approved',html:1,v:r=>vOK(r)?'<span class="tag g">✓ Approved</span>':r.status==='Rejected'?'<span class="tag">Rejected</span>':'<span class="tag a">Not yet</span>'},{k:'bl',l:'Billed',html:1,v:r=>vBilled(r)?'<span class="tag g">✓ Billed</span>':vOK(r)?'<span class="tag a">Still to bill</span>':''}],def:()=>({date:today(),type:LST('vartype')[0]||'Variation',approved:false,billed:false})},
 phases:{t:'Project stages',one:'stage',c:'var(--red)',sub:'',
  f:[['project','Project','project',1],['name','Stage','text',1],['start','Start','date',1],['end','Finish','date'],['status','Status','select',0,['Planned','In progress','Done','Delayed']],['who','Who is doing it (crew or subcontractor)','supplierlist'],['notes','Notes','textarea']],
  cols:['project','name','start','end','status','who'],def:()=>({status:'Planned'})},
 toolmoves:{t:'Tool moves',one:'move',c:'var(--amber)',sub:'',
  f:[['date','Date','date',1],['time','Time','time'],['tool','Tool','text',1],['from','From','text'],['where','To','select',0,TOOL_PLACES],['project','Project / site','project'],['person','With person','person'],['by','Recorded by','text'],['notes','Notes','text']],cols:['date'],def:()=>({})},
 people:{t:'People',one:'person',c:'var(--mute)',sub:'Workers and managers.',
  f:[['name','Name','text',1],['role','Role','select',1,['Field worker','Management','Office']],['trade','Trade','text'],['rate','Hourly cost €','money'],['phone','Phone','text'],['active','Status','select',0,['Active','Inactive']]],
  cols:['name','role','trade','phone',{k:'rate',l:'Hourly €',n:1,v:r=>num(r.rate),fmt:eur},'active'],
  def:()=>({role:'Field worker',active:'Active'})}
};
const FULL=()=>acct?.role==='full';
const tabs=()=>TABS.filter(t=>FULL()||!['txns','budget','reports','settings','variations'].includes(t[0]));
const TABS=[['overview','Overview','var(--blue)'],['reports','Reports'],['projects','Projects'],['variations','QS'],['timeline','Project plan'],['schedule','Schedule'],['tasks','Tasks'],['txns','Bookkeeping'],['field','Field time'],['mgmt','Management time'],['logs','Site log'],['materials','Materials & tools'],['bookings','Subcontractors'],['tools','Tool log'],['budget','Budgets'],['suppliers','Suppliers'],['people','People'],['settings','Settings']];

/* ---------- state ---------- */
const D={settings:new Map(),plan:new Map()};for(const k in S)D[k]=new Map();
const ALL=()=>[...Object.keys(S),'settings','plan'];
const loaded={};let canWrite=true;
const ui={q:'',from:'',to:'',sort:{},pf:'',modal:null};
try{ui.pf=localStorage.getItem('gc_pf')||'';ui.group=!!localStorage.getItem('gc_grp')}catch(e){}

/* ---------- cost maths ---------- */
function costs(pid){
 const bc=LST('budget');const c={};bc.forEach(x=>c[x]=0);let rev=0,exp=0,fh=0,mh=0,lab=0;
 for(const r of D.txns.values()){if(pid&&r.project!==pid)continue;
  if(r.kind==='Revenue'){rev+=num(r.net);continue}
  exp+=num(r.net);const cat=bc.includes(r.category)?r.category:(r.category==='Fuel'&&bc.includes('Transport')?'Transport':bc.includes('Overheads')?'Overheads':'Other');c[cat]=(c[cat]||0)+num(r.net)}
 for(const r of D.field.values()){if(pid&&r.project!==pid)continue;const x=fieldHrs(r);fh+=x;lab+=x*rate(r.person)}
 for(const r of D.mgmt.values()){if(pid&&r.project!==pid)continue;const x=num(r.hours);mh+=x;lab+=x*rate(r.person)}
 c.Labour=(c.Labour||0)+lab;let bud=0;const b={};bc.forEach(x=>b[x]=0);
 for(const r of D.budget.values()){if(pid&&r.project!==pid)continue;bud+=num(r.amount);b[r.category]=(b[r.category]||0)+num(r.amount)}
 const cost=exp+lab;return{c,b,rev,exp,lab,cost,bud,fh,mh,margin:rev-cost}}

/* ---------- render ---------- */
function view(){const v=(location.hash||'').slice(1);return tabs().some(t=>t[0]===v)?v:'overview'}
/* side menu on computers: slides over the page from the left. Opens with the
   menu button (or the mouse at the left edge) and slides away by itself once
   you pick a page, click in the page or start typing. */
{const b=document.body;const bar=document.querySelector('header .bar');const fit=()=>document.documentElement.style.setProperty('--hh',bar.offsetHeight+'px');fit();try{new ResizeObserver(fit).observe(bar)}catch(x){addEventListener('resize',fit)}
 const m=$('menu'),nav=$('nav');const wide=()=>matchMedia('(min-width:900px)').matches;
 const set=on=>{b.classList.toggle('side',on);m.setAttribute('aria-expanded',on?'true':'false')};set(false);
 m.addEventListener('click',e=>{e.stopPropagation();set(!b.classList.contains('side'))});
 nav.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});
 document.addEventListener('pointerdown',e=>{if(b.classList.contains('side')&&!nav.contains(e.target)&&e.target!==m&&!m.contains(e.target))set(false)},true);
 document.addEventListener('keydown',e=>{if(b.classList.contains('side')&&!nav.contains(e.target))set(false)},true);
 let t;document.addEventListener('pointermove',e=>{if(!wide()||e.pointerType!=='mouse')return;clearTimeout(t);if(e.clientX<6&&e.clientY>bar.offsetHeight&&!b.classList.contains('side')&&!$('dlg').classList.contains('open'))t=setTimeout(()=>set(true),250)});
 let u;nav.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&wide())u=setTimeout(()=>set(false),600)});nav.addEventListener('pointerenter',()=>clearTimeout(u))}
function renderNav(){const v=view();$('nav').innerHTML=tabs().map(([k,l])=>`<a href="#${k}" class="${k===v?'on':''}" style="--c:${S[k]?S[k].c:'var(--blue)'}">${l}</a>`).join('');
 const o=['<option value="">All projects</option>',...rows('projects').sort((a,b)=>String(a.code||a.name).localeCompare(b.code||b.name)).map(p=>`<option value="${esc(p._id)}" ${p._id===ui.pf?'selected':''}>${esc(pname(p._id))}${isClosed(p.status)?' ('+esc(p.status.toLowerCase())+')':''}</option>`)];$('pf').innerHTML=o.join('')}
function render(){renderNav();const v=view();document.body.classList.toggle('amber',!!S[v]&&S[v].c==='var(--amber)');document.documentElement.style.setProperty('--c',S[v]?S[v].c:'var(--blue)');
 if(v==='reports'){$('main').innerHTML=reportsView();return}
 if(v==='schedule'){$('main').innerHTML=scheduleView();return}
 if(v==='timeline'){$('main').innerHTML=timelineView();return}
 if(v==='settings'){$('main').innerHTML=settingsView();return}
 $('main').innerHTML=v==='overview'?overview():(v==='budget'?budgetView():'')+table(v);
 if(document.activeElement?.id==='q'){}
}
function table(k){const s=S[k];const hasDate=k!=='tools'&&s.f.some(f=>f[2]==='date');const hasProj=s.f.some(f=>f[2]==='project');
 let list=rows(k).filter(r=>!hasProj||inPf(r));
 const dk=s.f.find(f=>f[2]==='date')?.[0];
 if(dk&&ui.from)list=list.filter(r=>(r[dk]||'')>=ui.from);if(dk&&ui.to)list=list.filter(r=>(r[dk]||'')<=ui.to);
 if(ui.q){const q=ui.q.toLowerCase();list=list.filter(r=>s.f.some(f=>{const v=f[2]==='project'?(k==='txns'?tproj(r):pname(r[f[0]])):isPer(f[2])?person(r[f[0]]):r[f[0]];return String(v??'').toLowerCase().includes(q)}))}
 const cols=s.cols.map(c=>typeof c==='string'?{k:c,l:field(k,c)[1].replace(' €',''),f:1}:c).filter(c=>FULL()||!(c.fmt===eur||field(k,c.k)?.[2]==='money'));
 const st=ui.sort[k]||{k:cols[0].k,d:dk===cols[0].k||cols[0].k==='needed'?-1:1};
 const sc=cols.find(c=>c.k===st.k)||cols[0];const val=r=>sc.v?sc.v(r):(field(k,sc.k)?.[2]==='project'?pname(r[sc.k]):isPer(field(k,sc.k)?.[2])?person(r[sc.k]):r[sc.k]??'');
 list.sort((a,b)=>{const x=val(a),y=val(b);return (typeof x==='number'?x-y:String(x).localeCompare(String(y)))*st.d});
 const sums=cols.map(c=>c.n&&c.fmt?list.reduce((t,r)=>t+c.v(r),0):null);
 const tbl=L=>{const S2=cols.map(c=>c.n&&c.fmt?L.reduce((t,r)=>t+c.v(r),0):null);return `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c=>`<th data-s="${c.k}" class="${c.n?'n':''}">${esc(c.l)}${st.k===c.k?(st.d>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead>
 <tbody>${L.map(r=>`<tr data-id="${esc(r._id)}" tabindex="0">${cols.map(c=>`<td class="${c.n?'n':''}">${c.html?c.v(r):c.v?esc(c.fmt?c.fmt(c.v(r)):c.v(r)):show(k,c.k,r)}</td>`).join('')}</tr>`).join('')}</tbody>
 ${S2.some(x=>x!=null)?`<tfoot><tr>${cols.map((c,i)=>`<td class="${c.n?'n':''}">${i===0?L.length+(L.length===1?' row':' rows'):S2[i]!=null?esc(c.fmt(S2[i])):''}</td>`).join('')}</tr></tfoot>`:''}</table></div>`};
 const groups=L=>{const m=new Map();L.forEach(r=>{const p=r.project||'';if(!m.has(p))m.set(p,[]);m.get(p).push(r)});return [...m.entries()].sort((a,b)=>(a[0]?pname(a[0]):'~').localeCompare(b[0]?pname(b[0]):'~'))};
 let extra='',after='';
 if(k==='txns'){let e=0,r=0;list.forEach(x=>x.kind==='Revenue'?r+=num(x.net):e+=num(x.net));extra=`<div class="kpis"><div class="kpi" style="--k:var(--green)"><b>${eur(r)}</b><span>Revenue (net)</span></div><div class="kpi" style="--k:var(--red)"><b>${eur(e)}</b><span>Expenses (net)${(()=>{const i=list.filter(isInt).reduce((t,x)=>t+num(x.net),0);return i?` · ${eur(i)} internal`:''})()}</span></div><div class="kpi" style="--k:var(--blue)"><b>${eur(r-e)}</b><span>Difference</span></div><div class="kpi" style="--k:var(--amber)"><b>${eur(list.filter(x=>x.status==='Unpaid'||x.status==='Part paid').reduce((t,x)=>t+tot(x),0))}</b><span>Unpaid / part paid (gross)</span></div></div>`}
 if(k==='field'||k==='mgmt'){const by={};list.forEach(r=>{const n=person(r.person)||'Unknown';by[n]=(by[n]||0)+(k==='field'?fieldHrs(r):num(r.hours))});const mx=Math.max(1,...Object.values(by));const ent=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,12);
  extra=ent.length?`<h2>Hours by person${ui.from||ui.to?'':' (all dates)'}</h2><div class="bars">${ent.map(([n,v])=>`<div class="brow"><span>${esc(n)}</span><div class="track"><div class="fill" style="width:${v/mx*100}%;background:${S[k].c}"></div></div><b>${h(v)} h</b></div>`).join('')}</div><h2>Entries</h2>`:''}
 if(k==='projects'&&FULL()){const L=list.filter(p=>!isClosed(p.status));const t=L.reduce((a,p)=>{const B=bal(p._id);a.t+=B.total;a.p+=B.paid;a.b+=B.bal;a.v+=B.tobill;a.r+=retHeld(p);if(retHeld(p)&&p.retDate&&p.retDate<=today())a.rd+=retHeld(p);return a},{t:0,p:0,b:0,v:0,r:0,rd:0});extra=`<div class="kpis"><div class="kpi" style="--k:var(--blue)"><b>${eur(t.t)}</b><span>Contracts + approved variations (open projects)</span></div><div class="kpi" style="--k:var(--green)"><b>${eur(t.p)}</b><span>Paid so far</span></div><div class="kpi" style="--k:var(--red)"><b>${eur(t.b)}</b><span>Balance still to be paid</span></div><div class="kpi" style="--k:var(--amber)"><b>${eur(t.v)}</b><span>Variations still to bill</span></div><div class="kpi" style="--k:var(--mute)"><b>${eur(t.r)}</b><span>Retentions held${t.rd?` (${eur(t.rd)} can be collected now)`:''}</span></div></div><p class="note">All excl. VAT. Paid = “paid before using this app” on the project, plus Revenue marked Paid in Bookkeeping. Variations still to bill = approved but not yet ticked as Billed. Retentions stay in the balance until collected; when the client pays one, record it as Revenue (Retention release) marked Paid and tick Retention collected. Open a project to add variations.</p>`}
 if(k==='variations'){let a=0,p=0,b=0,d=0;list.forEach(v=>{const m=num(v.amount);if(vOK(v)){a+=m;vBilled(v)?d+=m:b+=m}else if(vOpen(v))p+=m});extra=`<div class="kpis"><div class="kpi" style="--k:var(--blue)"><b>${eur(a)}</b><span>Approved</span></div><div class="kpi" style="--k:var(--amber)"><b>${eur(p)}</b><span>Not yet approved</span></div><div class="kpi" style="--k:var(--red)"><b>${eur(b)}</b><span>Approved, still to bill</span></div><div class="kpi" style="--k:var(--green)"><b>${eur(d)}</b><span>Billed</span></div></div><p class="note">All excl. VAT. Ticking Billed does not create a Bookkeeping entry and nothing is sent to the Cashflow app or Zoho Books.</p>`}
 if(k==='tools'){const c={};rows('tools').forEach(r=>c[r.where]=(c[r.where]||0)+1);const mv=rows('toolmoves').filter(x=>!ui.pf||x.project===ui.pf).sort((a,b)=>(b.at||b.date+(b.time||'')).localeCompare(a.at||a.date+(a.time||''))).slice(0,15);
  extra=`<div class="kpis">${[['In store','var(--mute)'],['On site','var(--blue)'],['With person','var(--green)'],['Under repair','var(--amber)'],['Lost','var(--red)']].filter(([w])=>c[w]||w!=='Lost').map(([w,col])=>`<div class="kpi" style="--k:${col}"><b>${c[w]||0}</b><span>${w}</span></div>`).join('')}</div><div class="tools"><button class="btn p" id="tmove" ${canWrite?'':'disabled'}>Move tools</button><span class="note">Tick several tools and send them to a site, a person or back to the store in one go.</span></div>`;
  after=mv.length?`<h2>Latest moves</h2><div class="scroll"><table><thead><tr><th>When</th><th>Tool</th><th>From</th><th>To</th><th>By</th></tr></thead><tbody>${mv.map(x=>{const t=D.tools.get(x.tool);return `<tr data-id="${esc(x.tool)}" data-k="tools" tabindex="0"><td>${esc(fdate(x.date))} ${esc(x.time||'')}</td><td>${esc(t?((t.tag?t.tag+' · ':'')+t.name):(x.toolName||'Deleted tool'))}</td><td>${esc(x.from||'')}</td><td>${esc(toolLoc(x))}</td><td>${esc(x.by||'')}</td></tr>`}).join('')}</tbody></table></div>`:''}
 if(k==='materials'){const t=today(),w=addDays(t,7);const due=list.filter(r=>r.needed&&r.needed<=w&&!['Delivered','On site','Returned','Cancelled'].includes(r.status));
  extra=due.length?`<p class="sub"><span class="tag r">${due.length} due within 7 days and not yet delivered</span></p>`:''}
 return `${k==='budget'?'':`<h1>${s.t}</h1><p class="sub">${s.sub}</p>`}${extra}
 <div class="tools acts1"><button class="btn p" id="add" ${canWrite?'':'disabled'}>+ Add ${s.one}</button>${k==='field'?`<button class="btn p" id="crew" ${canWrite?'':'disabled'}>Enter a day for the whole crew</button>`:''}${BULK.includes(k)?`<button class="btn" id="bulk" ${canWrite?'':'disabled'}>Bulk entry (many rows)</button><label class="btn filebtn" ${canWrite?'':'hidden'}>Import from Excel<input type="file" id="xlsin" accept=".xlsx,.xls,.csv" class="sr"></label>`:''}<button class="btn" id="csv">Export CSV</button>${k==='projects'&&FULL()?'<button class="btn p" id="mst">Edit statuses</button>':''}</div>
 <div class="tools"><input class="q" id="q" type="search" placeholder="Search ${s.t.toLowerCase()}" value="${esc(ui.q)}" aria-label="Search">
 ${hasDate?`<input type="date" id="from" value="${ui.from}" aria-label="From date"><input type="date" id="to" value="${ui.to}" aria-label="To date">`:''}
 ${hasProj?`<select id="tpf" aria-label="Project"><option value="">All projects</option>${rows('projects').filter(p=>!isClosed(p.status)||p._id===ui.pf).sort((a,b)=>pname(a._id).localeCompare(pname(b._id))).map(p=>`<option value="${esc(p._id)}" ${p._id===ui.pf?'selected':''}>${esc(pname(p._id))}</option>`).join('')}</select><label class="ck"><input type="checkbox" id="tgrp" ${ui.group?'checked':''}> Group by project</label>`:''}
</div>
 ${list.length?(ui.group&&hasProj?groups(list).map(([pid,g])=>`<h2 class="grp"><span class="dot" style="--pc:${pid?pcol(pid):'#8a939e'}"></span>${esc(pid?pname(pid):k==='txns'?'Internal (no project)':'No project')} <span class="note">${g.length} ${g.length===1?esc(s.one):esc(s.one)+'s'}${k==='tasks'?' · '+g.filter(x=>x.status!=='Done').length+' open':''}</span></h2>`+tbl(g)).join(''):tbl(list))
 :`<div class="empty">${loaded[k]?`Nothing here yet${ui.q||ui.from||ui.to||ui.pf?' for this filter':''}. Use “Add ${s.one}” to start.`:'Loading…'}</div>`}${after}`}

function overview(){if(!FULL())return staffOverview();const pid=ui.pf;const C=costs(pid);const t=today(),w=addDays(t,7);
 const issues=rows('logs').filter(r=>inPf(r)&&r.status!=='Resolved'&&(r.type==='Issue'||r.type==='Health & safety'||r.priority==='High'));
 const due=rows('materials').filter(r=>inPf(r)&&r.needed&&r.needed<=w&&!['Delivered','On site','Returned','Cancelled'].includes(r.status)).sort((a,b)=>a.needed.localeCompare(b.needed));
 const todayLog=rows('field').filter(r=>r.date===t&&inPf(r));
 const projs=rows('projects').filter(p=>(!pid||p._id===pid)&&!isClosed(p.status));
 const used=C.bud?C.cost/C.bud*100:0;
 return `<h1>${pid?esc(pname(pid)):'All projects at a glance'}</h1><p class="sub">Cost includes bookkeeping expenses plus labour from time sheets at each person's hourly cost. Figures are net of VAT.</p>
 <div class="kpis"><div class="kpi" style="--k:var(--green)"><b>${eur(C.rev)}</b><span>Revenue</span></div>
 <div class="kpi" style="--k:var(--red)"><b>${eur(C.cost)}</b><span>Cost (${eur(C.exp)} spend + ${eur(C.lab)} labour)</span></div>
 <div class="kpi" style="--k:var(--blue)"><b>${eur(C.margin)}</b><span>Revenue less cost</span></div>
 <div class="kpi" style="--k:var(--amber)"><b>${C.bud?Math.round(used)+'%':'–'}</b><span>${C.bud?'of '+eur(C.bud)+' budget used':'No budget set yet'}</span></div>
 <div class="kpi" style="--k:var(--amber)"><b>${h(C.fh)} h</b><span>Field hours · ${h(C.mh)} h management</span></div></div>
 <div class="cols2"><section><h2>Budget vs actual by project</h2>${projs.length?`<div class="bars">${projs.map(p=>{const c=costs(p._id);const pc=c.bud?c.cost/c.bud*100:0;return `<div class="brow"><a href="#budget" data-pf="${esc(p._id)}" style="color:inherit">${esc(pname(p._id))}</a><div class="track"><div class="fill ${pc>100?'over':pc>85?'warn':''}" style="width:${Math.min(100,pc)}%"></div></div><span class="note">${eur(c.cost)} / ${c.bud?eur(c.bud):'no budget'}</span></div>`}).join('')}</div>`:`<div class="empty">${loaded.projects?'Add a project to see it here.':'Loading…'}</div>`}
 <h2>On site today</h2>${todayLog.length?`<table class="stack"><thead><tr><th>Worker</th><th>Project</th><th>In</th><th>Out</th></tr></thead><tbody>${todayLog.map(r=>`<tr data-k="field" data-id="${esc(r._id)}"><td>${esc(person(r.person))}</td><td>${esc(pname(r.project))}</td><td>${esc(r.tin)}</td><td>${esc(r.tout)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No field time recorded for today yet.</div>'}</section>
 <section><h2>Open issues</h2>${issues.length?`<table class="stack"><thead><tr><th>Date</th><th>Project</th><th>Issue</th><th>Status</th></tr></thead><tbody>${issues.map(r=>`<tr data-k="logs" data-id="${esc(r._id)}"><td>${esc(fdate(r.date))}</td><td>${esc(pname(r.project))}</td><td>${esc(r.title)}</td><td>${show('logs','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No open issues.</div>'}
 <h2>Subcontractors and suppliers this week</h2>${(()=>{const bk=rows('bookings').filter(r=>inPf(r)&&r.start&&r.start<=w&&(r.end||r.start)>=t&&!['Done','Cancelled'].includes(r.status)).sort((a,b)=>a.start.localeCompare(b.start));return bk.length?`<table class="stack"><thead><tr><th>Date</th><th>Project</th><th>Company</th><th>Work</th><th>Status</th></tr></thead><tbody>${bk.map(r=>`<tr data-k="bookings" data-id="${esc(r._id)}"><td>${esc(fdate(r.start))}${r.end&&r.end!==r.start?' to '+esc(fdate(r.end)):''}</td><td>${esc(pname(r.project))}</td><td>${esc(r.supplier)}</td><td>${esc(r.work)}</td><td>${show('bookings','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nothing booked for the next 7 days.</div>'})()}
 <h2>Materials and tools due this week</h2>${due.length?`<table class="stack"><thead><tr><th>Needed</th><th>Project</th><th>Item</th><th>Status</th></tr></thead><tbody>${due.map(r=>`<tr data-k="materials" data-id="${esc(r._id)}"><td>${esc(fdate(r.needed))}${r.needed<t?' <span class="tag r">late</span>':''}</td><td>${esc(pname(r.project))}</td><td>${esc(r.item)}</td><td>${show('materials','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nothing due in the next 7 days.</div>'}</section></div>`}

function staffOverview(){const pid=ui.pf;const C=costs(pid);const t=today(),w=addDays(t,7);
 const issues=rows('logs').filter(r=>inPf(r)&&r.status!=='Resolved'&&(r.type==='Issue'||r.type==='Health & safety'||r.priority==='High'));
 const due=rows('materials').filter(r=>inPf(r)&&r.needed&&r.needed<=w&&!['Delivered','On site','Returned','Cancelled'].includes(r.status)).sort((a,b)=>a.needed.localeCompare(b.needed));
 const todayLog=rows('field').filter(r=>r.date===t&&inPf(r));
 const projs=rows('projects').filter(p=>(!pid||p._id===pid)&&!isClosed(p.status));
 return `<h1>${pid?esc(pname(pid)):'All projects at a glance'}</h1><p class="sub">Today's site activity, open issues and what's due.</p>
 <div class="kpis"><div class="kpi" style="--k:var(--blue)"><b>${projs.length}</b><span>Live projects</span></div>
 <div class="kpi" style="--k:var(--amber)"><b>${todayLog.length}</b><span>Workers logged today</span></div>
 <div class="kpi" style="--k:var(--red)"><b>${issues.length}</b><span>Open issues</span></div>
 <div class="kpi" style="--k:var(--amber)"><b>${h(C.fh)} h</b><span>Field hours · ${h(C.mh)} h management</span></div></div>
 <div class="cols2"><section><h2>Live projects</h2>${projs.length?`<table class="stack"><thead><tr><th>Project</th><th>Client</th><th>Status</th><th>Target finish</th></tr></thead><tbody>${projs.map(p=>`<tr data-k="projects" data-id="${esc(p._id)}"><td>${esc(pname(p._id))}</td><td>${esc(p.client)}</td><td>${show('projects','status',p)}</td><td>${esc(fdate(p.end))}</td></tr>`).join('')}</tbody></table>`:`<div class="empty">${loaded.projects?'No live projects.':'Loading…'}</div>`}
 <h2>On site today</h2>${todayLog.length?`<table class="stack"><thead><tr><th>Worker</th><th>Project</th><th>In</th><th>Out</th></tr></thead><tbody>${todayLog.map(r=>`<tr data-k="field" data-id="${esc(r._id)}"><td>${esc(person(r.person))}</td><td>${esc(pname(r.project))}</td><td>${esc(r.tin)}</td><td>${esc(r.tout)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No field time recorded for today yet.</div>'}</section>
 <section><h2>Open issues</h2>${issues.length?`<table class="stack"><thead><tr><th>Date</th><th>Project</th><th>Issue</th><th>Status</th></tr></thead><tbody>${issues.map(r=>`<tr data-k="logs" data-id="${esc(r._id)}"><td>${esc(fdate(r.date))}</td><td>${esc(pname(r.project))}</td><td>${esc(r.title)}</td><td>${show('logs','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No open issues.</div>'}
 <h2>Subcontractors and suppliers this week</h2>${(()=>{const bk=rows('bookings').filter(r=>inPf(r)&&r.start&&r.start<=w&&(r.end||r.start)>=t&&!['Done','Cancelled'].includes(r.status)).sort((a,b)=>a.start.localeCompare(b.start));return bk.length?`<table class="stack"><thead><tr><th>Date</th><th>Project</th><th>Company</th><th>Work</th><th>Status</th></tr></thead><tbody>${bk.map(r=>`<tr data-k="bookings" data-id="${esc(r._id)}"><td>${esc(fdate(r.start))}${r.end&&r.end!==r.start?' to '+esc(fdate(r.end)):''}</td><td>${esc(pname(r.project))}</td><td>${esc(r.supplier)}</td><td>${esc(r.work)}</td><td>${show('bookings','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nothing booked for the next 7 days.</div>'})()}
 <h2>Materials and tools due this week</h2>${due.length?`<table class="stack"><thead><tr><th>Needed</th><th>Project</th><th>Item</th><th>Status</th></tr></thead><tbody>${due.map(r=>`<tr data-k="materials" data-id="${esc(r._id)}"><td>${esc(fdate(r.needed))}${r.needed<t?' <span class="tag r">late</span>':''}</td><td>${esc(pname(r.project))}</td><td>${esc(r.item)}</td><td>${show('materials','status',r)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nothing due in the next 7 days.</div>'}</section></div>`}

function budgetView(){const pid=ui.pf;const C=costs(pid);
 return `<h1>Budgets</h1><p class="sub">${pid?esc(pname(pid)):'All projects combined'}. Pick a project at the top to see one job. Actual labour comes from time sheets; other actuals come from bookkeeping expenses.</p>
 <div class="kpis"><div class="kpi"><b>${eur(C.bud)}</b><span>Budget</span></div><div class="kpi" style="--k:var(--red)"><b>${eur(C.cost)}</b><span>Actual cost</span></div><div class="kpi" style="--k:${C.bud-C.cost<0?'var(--red)':'var(--green)'}"><b>${eur(C.bud-C.cost)}</b><span>Remaining</span></div></div>
 <h2>By category</h2><div class="bars">${[...new Set([...LST('budget'),...Object.keys(C.c),...Object.keys(C.b)])].map(cat=>{const b=C.b[cat]||0,a=C.c[cat]||0;if(!b&&!a)return'';const pc=b?a/b*100:100;return `<div class="brow"><span>${cat}</span><div class="track"><div class="fill ${pc>100?'over':pc>85?'warn':''}" style="width:${Math.min(100,pc)}%"></div></div><span class="note">${eur(a)} of ${eur(b)}</span></div>`}).join('')||'<div class="empty">No budget or costs yet.</div>'}</div><h2>Budget lines</h2>`}

/* ---------- form ---------- */
function input(k,f,v){const [key,l,type,req,opt]=f;const id='f_'+key;const r=req?' required':'';const lab=`${esc(l)}${req?' *':''}`;
 let el;
 if(type==='select')el=`<select id="${id}"${r}><option value=""></option>${(typeof opt==='function'?opt():opt).concat(typeof opt==='function'&&v&&!opt().includes(v)?[v]:[]).map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
 else if(type==='project')el=`<select id="${id}"${r}><option value="">${k==='txns'?'Internal expense (no project)':''}</option>${rows('projects').filter(p=>!isClosed(p.status)||p._id===v).map(p=>`<option value="${esc(p._id)}" ${p._id===v?'selected':''}>${esc(pname(p._id))}</option>`).join('')}</select>`;
 else if(type==='check')el=`<span class="ckf"><input type="checkbox" id="${id}" ${v===true||v==='true'?'checked':''}> Yes</span>`;
 else if(type==='people'){const sel=ids(v);el=`<div class="plist" id="${id}" role="group" aria-label="${esc(l)}">${rows('people').filter(p=>p.active!=='Inactive'||sel.includes(p._id)).sort((a,b)=>(a.role||'').localeCompare(b.role||'')||String(a.name).localeCompare(b.name)).map(p=>`<label class="ck"><input type="checkbox" value="${esc(p._id)}" ${sel.includes(p._id)?'checked':''}> ${esc(p.name)}<span class="note">${esc(p.trade||p.role||'')}</span></label>`).join('')||'<span class="note">Add people on the People page first.</span>'}</div>`}
 else if(type==='person')el=`<select id="${id}"${r}><option value=""></option>${rows('people').filter(p=>(p.active!=='Inactive'&&(!opt||p.role===opt))||p._id===v).sort((a,b)=>String(a.name).localeCompare(b.name)).map(p=>`<option value="${esc(p._id)}" ${p._id===v?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`;
 else if(type==='textarea')el=`<textarea id="${id}"${r}>${esc(v)}</textarea>`;
 else if(type==='supplierlist')el=`<input id="${id}" list="sl" value="${esc(v)}"${r}>`;
 else el=`<input id="${id}" type="${type==='money'||type==='number'?'number':type}" ${type==='money'?'step="0.01"':type==='number'?'step="any"':''} value="${esc(v)}"${r}${k==='phases'&&key==='name'?' list="stl" placeholder="Pick or type a stage"':''}>${k==='phases'&&key==='name'?`<datalist id="stl">${LST('stage').map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`:''}`;
 return type==='people'?`<div class="w plw"><span class="pll">${lab}</span>${el}</div>`:`<label class="${type==='textarea'?'w':''}">${lab}${el}${k==='projects'&&key==='status'&&FULL()?'<button type="button" class="lnk" id="mst2">Add or edit statuses…</button>':''}</label>`}
function openForm(k,id,draft){const s=S[k];if(k==='variations'&&id&&!draft){const o=D.variations.get(id);if(o)draft={...o,type:o.type||'Variation',approved:vOK(o),billed:vBilled(o)}}const r=draft||(id?D[k].get(id):{...s.def(),...(s.f.some(f=>f[2]==='project')&&ui.pf?{project:ui.pf}:{})})||{};
 ui.modal={k,id};document.body.classList.toggle('amber',s.c==='var(--amber)');document.documentElement.style.setProperty('--c',s.c);
 const empty=(t,l)=>!rows(t).length?`<p class="note">No ${l} yet: add them on the ${S[t].t} page first.</p>`:'';
 $('card').innerHTML=`<h3>${id?'Edit':'Add'} ${s.one}</h3>${id&&r.createdBy?`<p class="note">Added by ${esc(r.createdBy)}${r.updatedBy&&r.updated!==r.created?', last changed by '+esc(r.updatedBy):''}</p>`:''}${s.f.some(f=>f[2]==='project')?empty('projects','projects'):''}${s.f.some(f=>f[2]==='person')?empty('people','people'):''}
 <form id="frm" novalidate><div class="grid">${s.f.filter(f=>seeF(f)).map(f=>input(k,f,r[f[0]]??'')).join('')}</div><datalist id="sl">${rows('suppliers').map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist>
 <div class="calc" id="calc"></div>
 <div class="acts"><button class="btn p" type="submit" ${canWrite?'':'disabled'}>Save</button><button class="btn" type="button" id="cancel">Cancel</button>${id?`<button class="btn sp" type="button" id="del" ${canWrite?'':'disabled'}>Delete</button>`:''}</div></form>`;
 if(k==='projects'&&id&&FULL()){const B=bal(id);const vs=rows('variations').filter(v=>v.project===id).sort((a,b)=>String(a.varno||'').localeCompare(String(b.varno||''),undefined,{numeric:true})||(a.date||'').localeCompare(b.date||''));
  $('card').insertAdjacentHTML('beforeend',`<h3 style="margin-top:18px">Money (excl. VAT)</h3><div class="scroll"><table><tbody><tr><td>Contract value</td><td class="n">${eur(B.contract)}</td></tr><tr><td>Approved variations</td><td class="n">${eur(B.vars)}</td></tr><tr><td><b>Total to be paid</b></td><td class="n"><b>${eur(B.total)}</b></td></tr><tr><td>Paid before using this app</td><td class="n">${eur(B.before)}</td></tr><tr><td>Paid, from Bookkeeping (Revenue marked Paid)</td><td class="n">${eur(B.inApp)}</td></tr><tr><td><b>Balance still to be paid</b></td><td class="n"><b>${eur(B.bal)}</b></td></tr>${retHeld(D.projects.get(id)||{})?`<tr><td>of which retention held by the client, can be collected from ${esc(fdate(D.projects.get(id).retDate)||'(no date set)')}</td><td class="n">${eur(retHeld(D.projects.get(id)))}</td></tr>`:''}<tr><td>Approved variations still to bill</td><td class="n">${eur(B.tobill)}</td></tr></tbody></table></div>${B.pend?`<p class="note">Variations not yet approved: ${eur(B.pend)} (not in the balance).</p>`:''}${B.part?`<p class="note">${B.part} invoice${B.part===1?' is':'s are'} marked Part paid in Bookkeeping and not counted as paid. Split the paid part into its own entry marked Paid.</p>`:''}
  <h3 style="margin-top:18px">Variations</h3>${vs.length?`<div class="scroll"><table><thead><tr><th>No.</th><th>Type</th><th>Date</th><th>What changed</th><th>Reference</th><th>Approved</th><th>Billed</th><th class="n">Amount</th></tr></thead><tbody>${vs.map(v=>`<tr data-var="${esc(v._id)}" tabindex="0" style="cursor:pointer"><td>${esc(v.varno||'')}</td><td>${esc(v.type||'Variation')}</td><td>${esc(fdate(v.date))}</td><td>${esc(v.desc)}</td><td>${esc(v.ref||'')}</td><td>${vOK(v)?'<span class="tag g">✓ Approved</span>':v.status==='Rejected'?'<span class="tag">Rejected</span>':'<span class="tag a">Not yet</span>'}</td><td>${vBilled(v)?'<span class="tag g">✓ Billed</span>':vOK(v)?'<span class="tag a">To bill</span>':''}</td><td class="n">${eur(num(v.amount))}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">No variations yet.</p>'}<div class="acts"><button class="btn" type="button" data-addvar="${esc(id)}">+ Add variation</button></div>`)}
 if(k==='tools'&&id){const mv=rows('toolmoves').filter(x=>x.tool===id).sort((a,b)=>(b.at||b.date+(b.time||'')).localeCompare(a.at||a.date+(a.time||''))).slice(0,25);
  $('card').insertAdjacentHTML('beforeend',`<h3 style="margin-top:18px">Where it has been</h3>${mv.length?`<div class="scroll"><table><thead><tr><th>When</th><th>From</th><th>To</th><th>By</th></tr></thead><tbody>${mv.map(x=>`<tr><td>${esc(fdate(x.date))} ${esc(x.time||'')}</td><td>${esc(x.from||'')}</td><td>${esc(toolLoc(x))}</td><td>${esc(x.by||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">No moves recorded yet.</p>'}`)}
 $('dlg').classList.add('open');calc();setTimeout(()=>$('card').querySelector('input,select,textarea')?.focus(),30)}
function readForm(){const {k}=ui.modal;const o={};for(const f of S[k].f){const e=$('f_'+f[0]);if(!e)continue;if(f[2]==='people'){o[f[0]]=[...e.querySelectorAll('input:checked')].map(x=>x.value);continue}if(f[2]==='check'){o[f[0]]=e.checked;continue}let v=e.value.trim();if((f[2]==='money'||f[2]==='number')&&v!=='')v=num(v);o[f[0]]=v}return o}
function calc(){if(!ui.modal||ui.modal.bulk||!S[ui.modal.k])return;const {k}=ui.modal;const o=readForm();let t='';
 if(k==='field'){const x=fieldHrs(o);t=`${h(x)} hours${FULL()&&o.person&&rate(o.person)?' · '+eur(x*rate(o.person))+' labour cost':''}`}
 if(k==='txns')t=`Total incl. VAT: ${eur(tot(o))}`;
 if(k==='mgmt'&&FULL()&&o.person&&rate(o.person))t=`${eur(num(o.hours)*rate(o.person))} labour cost`;
 $('calc').textContent=t}
const MV_DEST=[['In store','Store'],['On site','A site'],['With person','A person'],['In van','The van'],['Under repair','Repair'],['Lost','Lost']];
let mvSel=new Set(),mvTo='On site';
function moveForm(){ui.modal={k:'mv'};mvSel=new Set();mvTo='On site';$('card').classList.add('wide');
 const list=rows('tools').filter(r=>!['Retired'].includes(r.where));
 const grp=new Map();for(const r of list){const g=r.where==='On site'&&r.project?pname(r.project):r.where==='With person'&&r.person?'With '+person(r.person):(r.where||'Unknown');if(!grp.has(g))grp.set(g,[]);grp.get(g).push(r)}
 const order=[...grp.keys()].sort((x,y)=>(x==='In store'?'0':'1'+x).localeCompare(y==='In store'?'0':'1'+y));
 $('card').innerHTML=`<h3>Move tools</h3>
 <p class="mvh"><b>1</b> Tick the tools that are moving</p>
 <div class="tools"><input class="q" id="mv_q" type="search" placeholder="Find a tool by name or number" aria-label="Find a tool"><span class="note" id="mv_n">None ticked</span></div>
 <div class="mvlist" id="mv_list">${order.map((g,gi)=>`<div class="mvg" data-g="${gi}"><label class="mvgh"><input type="checkbox" data-all="${gi}"> <span>Now: <b>${esc(g)}</b></span> <span class="note">${grp.get(g).length} tool${grp.get(g).length===1?'':'s'} · tick to select all</span></label>
  ${grp.get(g).sort((x,y)=>String(x.tag||x.name).localeCompare(String(y.tag||y.name))).map(r=>`<label class="mvr" data-n="${esc(((r.tag||'')+' '+r.name+' '+(r.category||'')).toLowerCase())}"><input type="checkbox" value="${esc(r._id)}" data-g="${gi}"><span class="mvt">${esc(r.tag||'')}</span><span class="mvname">${esc(r.name)}</span><span class="note">${esc(r.category||'')}</span></label>`).join('')}</div>`).join('')||'<p class="note">No tools yet. Add them with “Add tool” first.</p>'}</div>
 <p class="mvh"><b>2</b> Where are they going?</p>
 <div class="seg" id="mv_to">${MV_DEST.map(([v,l])=>`<button type="button" class="btn${v===mvTo?' on':''}" data-to="${v}">${l}</button>`).join('')}</div>
 <div class="grid" style="margin-top:10px"><label id="mv_pl">Which site? *<select id="mv_project"><option value=""></option>${rows('projects').filter(p=>!isClosed(p.status)).sort((a,b)=>pname(a._id).localeCompare(pname(b._id))).map(p=>`<option value="${esc(p._id)}" ${p._id===ui.pf?'selected':''}>${esc(pname(p._id))}</option>`).join('')}</select></label>
 <label id="mv_ppl">Who has them? *<select id="mv_person"><option value=""></option>${rows('people').filter(p=>p.active!=='Inactive').sort((a,b)=>String(a.name).localeCompare(b.name)).map(p=>`<option value="${esc(p._id)}">${esc(p.name)}</option>`).join('')}</select></label>
 <label>Note (optional)<input id="mv_note" placeholder="e.g. taken in the morning van run"></label></div>
 <p class="err" id="mv_err"></p><div class="acts"><button class="btn p" type="button" id="mv_go" disabled>Move</button><button class="btn" type="button" id="cancel">Cancel</button></div>`;
 $('dlg').classList.add('open');
 const c=$('card');
 $('mv_q').addEventListener('input',e=>{const q=e.target.value.toLowerCase().trim();c.querySelectorAll('.mvr').forEach(l=>l.hidden=!!q&&!l.dataset.n.includes(q));c.querySelectorAll('.mvg').forEach(g=>g.hidden=![...g.querySelectorAll('.mvr')].some(l=>!l.hidden))});
 $('mv_list').addEventListener('change',e=>{const t=e.target;if(t.dataset.all!=null){c.querySelectorAll(`.mvr input[data-g="${t.dataset.all}"]`).forEach(x=>{if(!x.closest('.mvr').hidden)x.checked=t.checked})}
  mvSel=new Set([...c.querySelectorAll('.mvr input:checked')].map(x=>x.value));
  c.querySelectorAll('[data-all]').forEach(a=>{const xs=[...c.querySelectorAll(`.mvr input[data-g="${a.dataset.all}"]`)];a.checked=xs.length&&xs.every(x=>x.checked);a.indeterminate=!a.checked&&xs.some(x=>x.checked)});
  c.querySelectorAll('.mvr').forEach(l=>l.classList.toggle('sel',l.querySelector('input').checked));mvSync()});
 $('mv_to').addEventListener('click',e=>{const b=e.target.closest('[data-to]');if(!b)return;mvTo=b.dataset.to;c.querySelectorAll('[data-to]').forEach(x=>x.classList.toggle('on',x===b));mvSync()});
 $('mv_project').addEventListener('change',mvSync);$('mv_person').addEventListener('change',mvSync);
 $('mv_go').addEventListener('click',doMove);mvSync()}
function mvSync(){const site=mvTo==='On site',per=mvTo==='With person',van=mvTo==='In van';
 $('mv_pl').hidden=!site;$('mv_ppl').hidden=!(per||van);$('mv_ppl').firstChild.textContent=van?'Whose van? (optional) ':'Who has them? * ';
 const n=mvSel.size;$('mv_n').textContent=n?`${n} tool${n===1?'':'s'} ticked`:'None ticked';
 const dest=site?pname($('mv_project').value):per?person($('mv_person').value):van?'the van'+($('mv_person').value?' ('+person($('mv_person').value)+')':''):mvTo==='In store'?'the store':mvTo==='Under repair'?'repair':'lost';
 const ok=n&&(!site||$('mv_project').value)&&(!per||$('mv_person').value);
 const b=$('mv_go');b.disabled=!ok;b.textContent=!n?'Tick the tools first':site&&!$('mv_project').value?'Choose the site':per&&!$('mv_person').value?'Choose the person':mvTo==='Lost'?`Mark ${n} tool${n===1?'':'s'} as lost`:`Move ${n} tool${n===1?'':'s'} to ${dest}`}
async function doMove(){const sel=[...mvSel];const where=mvTo,site=where==='On site';const project=site?$('mv_project').value:'';const per=['With person','In van'].includes(where)?$('mv_person').value:'';const note=$('mv_note').value.trim();
 if(!sel.length)return;
 const b=$('mv_go');b.disabled=true;let n=0,bad=0;const now=new Date().toISOString();
 for(const id of sel){const old=D.tools.get(id);if(!old)continue;b.textContent=`Moving ${++n} of ${sel.length}…`;
  const doc={...old,where,project,person:per,since:today(),updated:now,updatedBy:acct.name,movedBy:acct.name,moveNote:note};
  try{await api({col:'tools',id,data:doc});D.tools.set(id,doc);await logMove(id,old,doc)}catch(e){bad++}}
 cache();toast(bad?`${sel.length-bad} moved, ${bad} failed: try again`:`${sel.length} tool${sel.length===1?'':'s'} moved`);closeForm()}
function closeForm(){ui.modal=null;$('card').classList.remove('wide');$('dlg').classList.remove('open');render()}
const moved=(a,b)=>!a||a.where!==b.where||(a.project||'')!==(b.project||'')||(a.person||'')!==(b.person||'');
async function logMove(toolId,old,doc){const d=new Date();const mv={at:d.toISOString(),date:today(),time:pad(d.getHours())+':'+pad(d.getMinutes()),tool:toolId,toolName:doc.name,from:old?toolLoc(old):'New tool',where:doc.where,project:doc.project||'',person:doc.person||'',by:acct.name,notes:doc.moveNote||''};
 const id=newId();await api({col:'toolmoves',id,data:mv});D.toolmoves.set(id,mv)}
async function save(e){e.preventDefault();if(ui.modal?.bulk||!S[ui.modal?.k])return;const {k,id}=ui.modal;const o=readForm();
 const miss=S[k].f.filter(f=>f[3]&&(o[f[0]]===''||o[f[0]]==null)).map(f=>f[1]);
 if(miss.length){toast('Please fill in: '+miss.join(', '));return}
 const now=new Date().toISOString();
 const old=id?D[k].get(id):null;const doc={...o,created:old?.created||now,createdBy:old?.createdBy||acct.name,updated:now,updatedBy:acct.name};
 if(k==='tools'){if(moved(old,doc)){doc.movedBy=acct.name;if(old&&doc.since===old.since)doc.since=today()}else if(old){doc.movedBy=old.movedBy||''}}
 if((k==='tasks'||k==='phases')&&old?.fromVar)doc.fromVar=old.fromVar;
 if(k==='variations'){for(const f of ['taskId','phaseId','status'])if(old?.[f]!=null&&doc[f]==null)doc[f]=old[f]}
 const rid=id||newId();const btn=$('frm').querySelector('[type=submit]');btn.disabled=true;
 try{const sv=await api({col:k,id:rid,data:doc});D[k].set(rid,doc);if(k==='tools'&&moved(old,doc))await logMove(rid,old,doc).catch(()=>{});if(k==='variations')await varTodo(rid,old,doc).catch(()=>toast('Saved, but could not add it to Tasks / Project plan. Try saving again.'));if((k==='tasks'||k==='phases')&&doc.fromVar)await twinSync(k,doc).catch(()=>toast('Saved, but the matching '+(k==='tasks'?'Project plan stage':'task')+' could not be updated.'));cache();toast(linkMsg(sv,doc,id));ui.modal=null;$('dlg').classList.remove('open');render()}
 catch(err){btn.disabled=false;fail(err)}}
/* QS: a variation ticked "To be done" gets one task and one Project plan stage, with no date. No amounts are copied (staff see those tabs). */
const varTitle=v=>[v.varno,v.type||'Variation'].filter(Boolean).join(' ')+': '+(v.desc||'');
async function varTodo(rid,old,v){const now=new Date().toISOString();const by={updated:now,updatedBy:acct.name};let ch=false;const t=varTitle(v),ot=old?varTitle(old):null;
 if(v.todo&&!v.taskId){const id=newId();const r={project:v.project,title:t,owner:[],start:'',due:'',status:'To do',priority:'Normal',notes:'From QS. Give it a date here.',fromVar:rid,created:now,createdBy:acct.name,...by};await api({col:'tasks',id,data:r});D.tasks.set(id,r);v.taskId=id;ch=true}
 else if(v.taskId&&ot&&ot!==t){const r=D.tasks.get(v.taskId);if(r&&r.title===ot){const n={...r,title:t,project:v.project,...by};delete n._id;await api({col:'tasks',id:v.taskId,data:n});D.tasks.set(v.taskId,n)}}
 if(v.todo&&!v.phaseId){const id=newId();const r={project:v.project,name:t,start:'',end:'',status:'Planned',who:'',notes:'From QS. Give it a date here.',fromVar:rid,created:now,createdBy:acct.name,...by};await api({col:'phases',id,data:r});D.phases.set(id,r);v.phaseId=id;ch=true}
 else if(v.phaseId&&ot&&ot!==t){const r=D.phases.get(v.phaseId);if(r&&r.name===ot){const n={...r,name:t,project:v.project,...by};delete n._id;await api({col:'phases',id:v.phaseId,data:n});D.phases.set(v.phaseId,n)}}
 if(ch){await api({col:'variations',id:rid,data:v});D.variations.set(rid,v)}}
/* A task and a Project plan stage made from the same QS entry keep the same dates: task Start = stage Start, task Due = stage Finish. Done follows too. */
const ST2PH={'To do':'Planned','In progress':'In progress','Done':'Done'},PH2ST={'Planned':'To do','In progress':'In progress','Done':'Done'};
async function twinSync(k,d){const ok=k==='tasks'?'phases':'tasks';const hit=[...D[ok].entries()].find(([,r])=>r.fromVar===d.fromVar);if(!hit)return;const [oid,o]=hit;const n={...o};
 if(k==='tasks'){n.start=d.start||d.due||o.start||'';n.end=d.due||'';if(ST2PH[d.status]&&!(o.status==='Delayed'&&d.status!=='Done'))n.status=ST2PH[d.status]}
 else{n.start=d.start||'';n.due=d.end||'';if(PH2ST[d.status])n.status=PH2ST[d.status]}
 if(['start','end','due','status'].every(f=>(n[f]||'')===(o[f]||'')))return;n.updated=new Date().toISOString();n.updatedBy=acct.name;delete n._id;await api({col:ok,id:oid,data:n});D[ok].set(oid,n)}
/* Catch-up: any QS task and stage whose dates or status differ (dated before this existed, entered elsewhere) are brought into step; the one changed last wins. */
let twinBusy=false;
async function twinFix(){if(twinBusy||!canWrite||!loaded.tasks||!loaded.phases)return;twinBusy=true;let n=0;
 try{const ph=new Map();for(const [id,r] of D.phases)if(r.fromVar)ph.set(r.fromVar,r);
  for(const [,t] of [...D.tasks]){if(!t.fromVar)continue;const p=ph.get(t.fromVar);if(!p)continue;
   const tEnd=t.due||'',pEnd=p.end||'';const same=(t.start||t.due||'')===(p.start||'')&&tEnd===pEnd;if(same)continue;
   const tDated=!!(t.start||t.due),pDated=!!(p.start||p.end);
   const useTask=tDated&&(!pDated||String(t.updated||'')>=String(p.updated||''));
   await twinSync(useTask?'tasks':'phases',useTask?t:p);n++}}
 finally{twinBusy=false}if(n&&!ui.modal)render()}
async function del(){const b=$('del');if(b.dataset.c!=='1'){b.dataset.c='1';b.textContent='Tap again to delete';b.classList.add('d');return}
 const {k,id}=ui.modal;try{const dr=await api({col:k,id,delete:true});D[k].delete(id);cache();toast(dr?.zoho?.state==='failed'?'Deleted here, but Zoho Books kept its copy'+(dr.zoho.why?': '+dr.zoho.why:'')+'. Remove it there.':'Deleted');closeForm()}catch(err){fail(err)}}
function fail(err){toast(err?.status===413?'That record is too large to save.':err?.status===401?'Sign-in was rejected. Sign out and in again.':'Not saved: check your internet connection and try again.')}

/* ---------- bulk entry grid ---------- */
const BULK=['logs','tools','txns','field','mgmt','materials','bookings','tasks','people','suppliers','projects'];
let bulk=null;
const bulkFields=k=>S[k].f.filter(f=>f[2]!=='textarea'&&(seeF(f)));
const optList=f=>{const [,, type,, opt]=f;
 if(type==='select')return (typeof opt==='function'?opt():opt).map(o=>[o,o]);
 if(type==='project')return rows('projects').filter(p=>!isClosed(p.status)).map(p=>[p._id,pname(p._id)]);
 if(isPer(type))return rows('people').filter(p=>p.active!=='Inactive'&&(!opt||p.role===opt)).map(p=>[p._id,p.name]);
 return null};
function bulkForm(k){const d=S[k].def();bulk={k,rows:Array.from({length:10},()=>({...d,...(ui.pf&&S[k].f.some(f=>f[2]==='project')?{project:ui.pf}:{})}))};
 ui.modal={k,bulk:1};$('card').classList.add('wide');drawBulk();$('dlg').classList.add('open')}
function cellHtml(f,v,r,c){if(f[2]==='check')return `<input type="checkbox" data-r="${r}" data-c="${c}" aria-label="${esc(f[1])} row ${r+1}" ${v===true||v==='true'?'checked':''}>`;if(f[2]==='people')v=ids(v)[0]||'';const [key,l,type]=f;const a=`data-r="${r}" data-c="${c}" aria-label="${esc(l)} row ${r+1}"`;const ol=optList(f);
 if(ol)return `<select ${a}><option value="">${type==='project'&&bulk?.k==='txns'?'Internal expense (no project)':''}</option>${ol.map(([val,t])=>`<option value="${esc(val)}" ${val===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
 const t=type==='money'||type==='number'?'number':type==='date'||type==='time'?type:'text';
 return `<input ${a} type="${t}" ${type==='money'?'step="0.01"':type==='number'?'step="any"':''} ${type==='supplierlist'?'list="sl"':''} value="${esc(v)}">`}
function fillCrew(){const d=$('bday').value;if(!d)return;bulk.day=d;
 const done=new Set(rows('field').filter(x=>x.date===d).map(x=>x.person));
 const crew=[...D.plan.values()].filter(x=>x.date===d&&x.project&&!done.has(x.person)).sort((a,b)=>person(a.person).localeCompare(person(b.person)));
 if(!crew.length){$('berr').textContent=done.size?'Everyone on the Schedule that day already has time recorded.':'Nobody is on the Schedule for that day.';return}
 const def=S.field.def();const keep=bulk.rows.filter(r=>filled('field',r));
 bulk.rows=[...keep,...crew.map(x=>({...def,date:d,person:x.person,project:x.project}))];while(bulk.rows.length<10)bulk.rows.push({...def,date:d});
 drawBulk();$('berr').style.color='var(--green)';$('berr').textContent=`${crew.length} worker${crew.length===1?'':'s'} filled in from the Schedule. Check the times, then press Save all.`}
function drawBulk(){const {k,rows:rs}=bulk;const fs=bulkFields(k);
 $('card').innerHTML=`<h3>Bulk entry: ${esc(S[k].t)}</h3><p class="note">Fill in a row per ${esc(S[k].one)}, or copy rows from Excel and paste them into the first cell. Columns are taken in this order. Empty rows are skipped. Starred columns are required.</p>
 <div class="scroll bulkwrap"><table class="bulk"><thead><tr><th>#</th>${fs.map(f=>`<th>${esc(f[1])}${f[3]?' *':''}</th>`).join('')}<th></th></tr></thead>
 <tbody>${rs.map((row,r)=>`<tr data-row="${r}"><td class="n">${r+1}</td>${fs.map((f,c)=>`<td>${cellHtml(f,row[f[0]]??'',r,c)}</td>`).join('')}<td><button type="button" class="btn" data-del="${r}" aria-label="Clear row ${r+1}">✕</button></td></tr>`).join('')}</tbody></table></div>
 <datalist id="sl">${rows('suppliers').map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist>
 ${k==='field'?`<div class="tools" style="margin-top:10px"><span class="note">Quick start: fill in everyone on the Schedule for</span><input type="date" id="bday" value="${bulk.day||today()}" aria-label="Day"><button class="btn" type="button" id="bplan">Fill crew from Schedule</button></div>`:''}
 <p class="calc" id="bsum"></p><p class="err" id="berr"></p>
 <div class="acts"><button class="btn p" type="button" id="bsave">Save all</button><button class="btn" type="button" id="badd">Add 10 rows</button><button class="btn" type="button" id="cancel">Cancel</button></div>`;
 const c=$('card');
 $('bplan')?.addEventListener('click',fillCrew);
 c.querySelectorAll('[data-r]').forEach(el=>{el.addEventListener(el.tagName==='SELECT'||el.type==='checkbox'?'change':'input',()=>{const row=bulk.rows[el.dataset.r],key=fs[el.dataset.c][0];row[key]=el.type==='checkbox'?el.checked:el.value;if(k==='txns'&&(key==='gross'||key==='vatrate')&&row.gross!==''){vatFill(row);for(const kk of ['net','vat']){const ci=fs.findIndex(f=>f[0]===kk);const inp=c.querySelector(`[data-r="${el.dataset.r}"][data-c="${ci}"]`);if(inp)inp.value=row[kk]}}bsum()});el.addEventListener('paste',pasteBulk)});
 c.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{bulk.rows.splice(+b.dataset.del,1);if(!bulk.rows.length)bulk.rows.push({...S[k].def()});drawBulk()});
 $('badd').onclick=()=>{const d=S[k].def();for(let i=0;i<10;i++)bulk.rows.push({...d});drawBulk()};
 $('bsave').onclick=saveBulk;bsum()}
const filled=(k,row)=>bulkFields(k).some(f=>{const v=row[f[0]];const d=S[k].def()[f[0]];return v!==''&&v!=null&&v!==false&&String(v)!==String(d??'')&&f[2]!=='project'});
function bsum(){const {k,rows:rs}=bulk;const used=rs.filter(r=>filled(k,r));let t=`${used.length} row${used.length===1?'':'s'} to save`;
 if(k==='txns'&&FULL()){let e=0,rv=0;used.forEach(r=>r.kind==='Revenue'?rv+=num(r.net):e+=num(r.net));t+=` · expenses ${eur(e)} · revenue ${eur(rv)} (net)`}
 if(k==='field'){t+=` · ${h(used.reduce((a,r)=>a+fieldHrs(r),0))} hours`}
 $('bsum').textContent=t}
function toDate(v){v=v.trim();let m=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);if(m){let y=m[3].length===2?'20'+m[3]:m[3];return `${y}-${pad(+m[2])}-${pad(+m[1])}`}return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:''}
function toVal(f,raw){const [,, type]=f;raw=String(raw??'').trim();const ol=optList(f);
 if(ol){const lc=raw.toLowerCase();const hit=ol.find(([v,t])=>v.toLowerCase()===lc||t.toLowerCase()===lc)||(type==='project'?ol.find(([v,t])=>{const p=D.projects.get(v);return p&&((p.code||'').toLowerCase()===lc||(p.name||'').toLowerCase()===lc)}):null)||(lc?ol.find(([v,t])=>t.toLowerCase().startsWith(lc)):null);return hit?hit[0]:''}
 if(type==='money'||type==='number'){const n=parseFloat(raw.replace(/[€\s,]/g,''));return isFinite(n)?String(n):''}
 if(type==='date')return toDate(raw);
 if(type==='check')return /^(y|yes|true|1|x|✓|✔|done|needed)$/i.test(raw);
 if(type==='time'){const m=raw.match(/^(\d{1,2})[:.](\d{2})/);return m?`${pad(+m[1])}:${m[2]}`:''}
 return raw}
function pasteBulk(e){const text=(e.clipboardData||window.clipboardData)?.getData('text')||'';if(!/[\t\n]/.test(text.trim()))return;
 e.preventDefault();const {k}=bulk;const fs=bulkFields(k);const r0=+e.target.dataset.r,c0=+e.target.dataset.c;
 const lines=text.replace(/\r/g,'').split('\n').filter((l,i,a)=>l.trim()!==''||i<a.length-1).filter(l=>l.trim()!=='');
 const miss=[];lines.forEach((line,i)=>{const r=r0+i;while(bulk.rows.length<=r)bulk.rows.push({...S[k].def()});
  line.split('\t').forEach((cell,j)=>{const f=fs[c0+j];if(!f)return;const v=toVal(f,cell);if(cell.trim()&&!v)miss.push([r,c0+j]);bulk.rows[r][f[0]]=v})});
 if(k==='txns')bulk.rows.forEach(row=>{if(row.gross!==''&&row.gross!=null&&(row.net===''||row.net==null))vatFill(row)});
 drawBulk();miss.forEach(([r,c])=>$('card').querySelector(`[data-r="${r}"][data-c="${c}"]`)?.closest('td').classList.add('miss'));if(miss.length)$('berr').textContent=`${miss.length} pasted value${miss.length===1?' was':'s were'} not recognised (for example an unknown project or category) and left blank. They're marked in red: pick the right option there.`}
async function saveBulk(){const {k}=bulk;const fs=bulkFields(k);const todo=bulk.rows.map((r,i)=>[i,r]).filter(([,r])=>filled(k,r));
 if(!todo.length){$('berr').textContent='Nothing to save yet.';return}
 const bad=todo.filter(([,r])=>fs.some(f=>f[3]&&(r[f[0]]===''||r[f[0]]==null)));
 $('card').querySelectorAll('tr.badrow').forEach(t=>t.classList.remove('badrow'));
 if(bad.length===todo.length){bad.forEach(([i])=>$('card').querySelector(`tr[data-row="${i}"]`)?.classList.add('badrow'));$('berr').textContent=`Rows ${bad.map(([i])=>i+1).join(', ')} are missing a required (*) column.`;return}
 const badSet=new Set(bad.map(([i])=>i));const good=todo.filter(([i])=>!badSet.has(i));
 const btn=$('bsave');btn.disabled=true;$('berr').textContent='';const done=new Set();let n=0;
 for(const [i,r] of good){btn.textContent=`Saving ${++n} of ${good.length}…`;const now=new Date().toISOString();const doc={};
  for(const f of fs){let v=r[f[0]];if(f[2]==='people')v=ids(v);if((f[2]==='money'||f[2]==='number')&&v!==''&&v!=null)v=num(v);doc[f[0]]=v??''}
  Object.assign(doc,{created:now,createdBy:acct.name,updated:now,updatedBy:acct.name});const id=newId();
  try{if(k==='tools'){doc.movedBy=acct.name;doc.since=doc.since||today()}await api({col:k,id,data:doc});D[k].set(id,doc);done.add(i);if(k==='tools')await logMove(id,null,doc).catch(()=>{})}catch(e){}}
 cache();const failed=good.length-done.size;
 if(!failed&&!bad.length){toast(`${done.size} saved`);closeForm();return}
 bulk.rows=bulk.rows.filter((r,i)=>!done.has(i));drawBulk();$('card').querySelectorAll('tbody tr').forEach((tr,i)=>{const r=bulk.rows[i];if(r&&filled(k,r)&&fs.some(f=>f[3]&&(r[f[0]]===''||r[f[0]]==null)))tr.classList.add('badrow')});
 $('berr').textContent=`${done.size} saved.`+(bad.length?` ${bad.length} row${bad.length===1?' is':'s are'} missing a required (*) column and ${bad.length===1?'is':'are'} still below: fill ${bad.length===1?'it':'them'} in and press Save all.`:'')+(failed?` ${failed} could not be saved: check your connection and press Save all again.`:'')}

/* ---------- worker schedule (forecast deployment) ---------- */
const OFF=['Leave','Sick','Off'];
const PAL=['#0a5cff','#00a05a','#e6261f','#b07800','#7a3cff','#00838f','#c2185b','#5d6b00'];
const pcol=id=>{const ids=rows('projects').map(p=>p._id).sort();const i=ids.indexOf(id);return PAL[(i<0?0:i)%PAL.length]};
const planId=(d,pid)=>d+'_'+String(pid).replace(/[^A-Za-z0-9_-]/g,'');
const SCH=()=>{if(!ui.sch)ui.sch={from:monday(today()),days:6,mgmt:false};return ui.sch};
const weekDays=()=>{const s=SCH();return Array.from({length:s.days},(_,i)=>addDays(s.from,i))};
const dayLabel=d=>{const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd).toLocaleDateString('en-MT',{weekday:'short',day:'numeric',month:'short'})};
/* ---------- Project plan (timeline) ---------- */
const TL=()=>{if(!ui.tl){let span=6;try{span=num(localStorage.getItem('gc_tlspan'))||6}catch(x){}let ht=false;try{ht=localStorage.getItem('gc_tlt')==='0'}catch(x){}ui.tl={from:monthStart(today(),-1),span,done:false,hideTasks:ht,taskDone:false}}return ui.tl};
const dnum=d=>Date.parse(d+'T00:00:00Z')/864e5;
function timelineView(){const T=TL();const from=T.from,to=addDays(monthStart(from,T.span),-1);const a=dnum(from),len=dnum(to)-a+1;
 const pos=(s,e)=>{const x=Math.max(dnum(s),a),y=Math.min(dnum(e||s),dnum(to));if(y<x)return null;return {l:(x-a)/len*100,w:Math.max((y-x+1)/len*100,0.6),cutL:dnum(s)<a,cutR:dnum(e||s)>dnum(to)}};
 const months=Array.from({length:T.span},(_,i)=>monthStart(from,i));const t=today();const tp=dnum(t)>=a&&dnum(t)<=dnum(to)?(dnum(t)-a+.5)/len*100:null;
 const grid=months.map(m=>`<i style="left:${(dnum(m)-a)/len*100}%"></i>`).join('')+(tp!=null?`<b class="tday" style="left:${tp}%"></b>`:'');
 let projs=rows('projects').filter(p=>(T.done||!isClosed(p.status))&&(!ui.pf||p._id===ui.pf)).sort((x,y)=>(x.start||'9999').localeCompare(y.start||'9999')||pname(x._id).localeCompare(pname(y._id)));
 const ph=rows('phases');const late=(e,st)=>e&&e<t&&!['Done'].includes(st);
 const twin=new Set(ph.filter(x=>x.fromVar).map(x=>x.fromVar));
 const tks=T.hideTasks?[]:rows('tasks').filter(x=>!(x.fromVar&&twin.has(x.fromVar))&&(T.taskDone||x.status!=='Done')).sort((x,y)=>(x.start||x.due||'9999').localeCompare(y.start||y.due||'9999'));
 const taskRows=(L,col)=>L.map(x=>{const s0=x.start||x.due,e0=x.due||x.start;const who=person(x.owner);const lab=`<div class="tlab tsub tk"><button class="lnk" data-k="tasks" data-id="${esc(x._id)}" title="Task: ${esc(x.title)}">☐ ${esc(x.title)}</button><span class="note">${esc(who)}</span></div>`;
  if(!s0)return `<div class="trow">${lab}<div class="ttrack">${grid}<button class="tnodate" data-k="tasks" data-id="${esc(x._id)}">Task, no date yet: click to set it</button></div></div>`;
  const b=pos(s0,e0);const L2=x.due&&x.due<t&&x.status!=='Done';return `<div class="trow">${lab}<div class="ttrack">${grid}${b?`<button class="tbar ph tk ${x.status==='Done'?'done':''}${L2?' late':''}${b.cutL?' cl':''}${b.cutR?' cr':''}" style="left:${b.l}%;width:${b.w}%;--pc:${col}" data-k="tasks" data-id="${esc(x._id)}" title="Task: ${esc(x.title)}: ${fdate(s0)}${e0!==s0?' to '+fdate(e0):''} · ${esc(x.status||'')}"><span>${esc(x.status==='Done'?'✓ ':'')}${esc(fdate(s0))}${e0!==s0?' – '+esc(fdate(e0)):''}${L2?' · late':''}</span></button>`:''}</div></div>`}).join('');
 const body=projs.map(p=>{const col=pcol(p._id);const st=ph.filter(x=>x.project===p._id).sort((x,y)=>(x.start||'').localeCompare(y.start||''));
  const pb=p.start?pos(p.start,p.end||p.start):null;const pLate=p.end&&p.end<t&&!isClosed(p.status);
  const bar=pb?`<button class="tbar${pb.cutL?' cl':''}${pb.cutR?' cr':''}${pLate?' late':''}" style="left:${pb.l}%;width:${pb.w}%;--pc:${col}" data-k="projects" data-id="${esc(p._id)}" title="${esc(pname(p._id))}: ${fdate(p.start)} to ${p.end?fdate(p.end):'no finish date'}"><span>${esc(fdate(p.start))} – ${p.end?esc(fdate(p.end)):'?'}${pLate?' · late':''}</span></button>`:(p.start?'':`<button class="tnodate" data-k="projects" data-id="${esc(p._id)}">No dates yet: click to set start and finish</button>`);
  return `<div class="trow tproj"><div class="tlab"><span class="dot" style="--pc:${col}"></span><button class="lnk" data-k="projects" data-id="${esc(p._id)}" title="${esc(pname(p._id))}">${esc(pname(p._id))}</button>${p.status?`<span class="tag ${stat(p.status)?.color??''}">${esc(p.status)}</span>`:''}</div><div class="ttrack">${grid}${bar}</div></div>
  ${st.map(x=>{if(!x.start)return `<div class="trow"><div class="tlab tsub"><button class="lnk" data-k="phases" data-id="${esc(x._id)}" title="${esc(x.name)}">${esc(x.name)}</button><span class="note">${esc(x.who||'')}</span></div><div class="ttrack">${grid}<button class="tnodate" data-k="phases" data-id="${esc(x._id)}">No date yet: click to set it</button></div></div>`;const b=pos(x.start,x.end||x.start);const L=late(x.end,x.status);return `<div class="trow"><div class="tlab tsub"><button class="lnk" data-k="phases" data-id="${esc(x._id)}" title="${esc(x.name)}">${esc(x.name)}</button><span class="note">${esc(x.who||'')}</span></div><div class="ttrack">${grid}${b?`<button class="tbar ph ${x.status==='Done'?'done':''}${L?' late':''}${b.cutL?' cl':''}${b.cutR?' cr':''}" style="left:${b.l}%;width:${b.w}%;--pc:${col}" data-k="phases" data-id="${esc(x._id)}" title="${esc(x.name)}: ${fdate(x.start)}${x.end?' to '+fdate(x.end):''} · ${esc(x.status||'')}"><span>${esc(x.status==='Done'?'✓ ':'')}${esc(fdate(x.start))}${x.end&&x.end!==x.start?' – '+esc(fdate(x.end)):''}${L?' · late':''}</span></button>`:''}</div></div>`}).join('')}
  ${taskRows(tks.filter(x=>x.project===p._id),col)}
  <div class="trow"><div class="tlab tsub"><button class="lnk" data-addstage="${esc(p._id)}" ${canWrite?'':'disabled'}>+ Add stage</button></div><div class="ttrack">${grid}</div></div>`}).join('')+(()=>{const ids=new Set(rows('projects').map(p=>p._id));const L=ui.pf?[]:tks.filter(x=>!x.project||!ids.has(x.project));return L.length?`<div class="trow tproj"><div class="tlab"><span class="dot" style="--pc:#8a939e"></span><b>Tasks with no project</b></div><div class="ttrack">${grid}</div></div>${taskRows(L,'#8a939e')}`:''})();
 const head=months.map(m=>{const l=(dnum(m)-a)/len*100;const w=(dnum(monthStart(m,1))-dnum(m))/len*100;return `<span style="left:${l}%;width:${w}%">${MONTHS[+m.slice(5,7)-1].slice(0,3)} ${m.slice(2,4)}</span>`}).join('');
 return `<h1>Project plan</h1><p class="sub">When each project starts and finishes, and its stages, across the months, with each project's tasks (☐) under its stages. Click a bar to change its dates.</p>
 <div class="tools acts1"><button class="btn p" id="addstage" ${canWrite?'':'disabled'}>+ Add stage</button><button class="btn" id="addproj" ${canWrite?'':'disabled'}>+ Add project</button></div>
 <div class="tools"><button class="btn" id="tlprev" aria-label="Earlier">◀ Earlier</button><button class="btn" id="tlnow">Today</button><button class="btn" id="tlnext" aria-label="Later">Later ▶</button>
 <label class="note">Show <select id="tlspan">${[3,6,12].map(n=>`<option value="${n}" ${n===T.span?'selected':''}>${n} months</option>`).join('')}</select></label>
 <label class="ck"><input type="checkbox" id="tldone" ${T.done?'checked':''}> Include finished projects</label><label class="ck"><input type="checkbox" id="tltasks" ${T.hideTasks?'':'checked'}> Show tasks</label>${T.hideTasks?'':`<label class="ck"><input type="checkbox" id="tltdone" ${T.taskDone?'checked':''}> Include done tasks</label>`}</div>
 ${projs.length?`<div class="scroll"><div class="tl"><div class="trow thead"><div class="tlab note">${esc(mlabel(from.slice(0,7)))} to ${esc(mlabel(to.slice(0,7)))}</div><div class="ttrack tmonths">${head}${tp!=null?`<b class="tday" style="left:${tp}%"><em>Today</em></b>`:''}</div></div>${body}</div></div>
 <p class="note"><span class="tag r">late</span> means the finish date has passed and it isn't done yet. Stages can be given to your crew or to a subcontractor.</p>`
 :`<div class="empty">${loaded.projects?'No projects to show. Add a project with a start and finish date.':'Loading…'}</div>`}`}
function scheduleView(){const s=SCH();const days=weekDays();const t=today();
 const people=rows('people').filter(p=>p.active!=='Inactive'&&(p.role==='Field worker'||s.mgmt)).sort((a,b)=>(a.role||'').localeCompare(b.role||'')||String(a.name).localeCompare(b.name));
 const projs=rows('projects').filter(p=>!isClosed(p.status));
 const cell=(p,d)=>{const r=D.plan.get(planId(d,p._id));const v=r?(r.project||r.kind||''):'';const logged=rows('field').filter(x=>x.person===p._id&&x.date===d).reduce((a,x)=>a+fieldHrs(x),0);
  const hi=ui.pf&&r?.project&&r.project!==ui.pf;const bg=r?.project?pcol(r.project):r?.kind?'#8a939e':'';
  return `<td class="sc${d===t?' today':''}${hi?' dim':''}" style="${bg?`--pc:${bg}`:''}"><select data-plan="${esc(p._id)}" data-day="${d}" aria-label="${esc(p.name)} ${d}" ${canWrite?'':'disabled'}><option value=""></option>${projs.map(x=>`<option value="${esc(x._id)}" ${x._id===v?'selected':''}>${esc(pname(x._id))}</option>`).join('')}${r?.project&&!projs.some(x=>x._id===r.project)?`<option value="${esc(r.project)}" selected>${esc(pname(r.project))}</option>`:''}<option disabled>──────</option>${OFF.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>${logged?`<span class="lg">logged ${h(logged)} h</span>`:''}</td>`};
 const count=(d,pid)=>people.filter(p=>{const r=D.plan.get(planId(d,p._id));return r&&(pid?r.project===pid:!!r.project)}).length;
 const shown=ui.pf?projs.filter(p=>p._id===ui.pf):projs;
 return `<h1>Schedule</h1><p class="sub">Plan who works where, day by day. Pick a project in each box, or Leave, Sick or Off. "Logged" shows hours already entered in Field time.</p>
 <div class="tools"><button class="btn" id="swprev">‹ Previous week</button><button class="btn" id="swnow">This week</button><button class="btn" id="swnext">Next week ›</button>
 <b>${dayLabel(days[0])} to ${dayLabel(days[days.length-1])}</b>
 <label class="ck"><input type="checkbox" id="swsun" ${s.days===7?'checked':''}> Include Sunday</label><label class="ck"><input type="checkbox" id="swmg" ${s.mgmt?'checked':''}> Include management and office</label>
 <button class="btn" id="swcopy" ${canWrite?'':'disabled'}>Copy last week into empty days</button></div>
 ${people.length?`<div class="scroll"><table class="sched"><thead><tr><th>Worker</th>${days.map(d=>`<th class="${d===t?'today':''}">${dayLabel(d)}</th>`).join('')}<th></th></tr></thead>
 <tbody>${people.map(p=>`<tr><th scope="row">${esc(p.name)}<span class="note">${esc(p.trade||p.role||'')}</span></th>${days.map(d=>cell(p,d)).join('')}<td><button class="btn" data-fill="${esc(p._id)}" title="Copy the first day to the rest of the week" aria-label="Fill ${esc(p.name)}'s week from the first day" ${canWrite?'':'disabled'}>Fill week</button></td></tr>`).join('')}</tbody>
 <tfoot>${shown.map(x=>`<tr><td><span class="dot" style="--pc:${pcol(x._id)}"></span>${esc(pname(x._id))}</td>${days.map(d=>`<td class="n">${count(d,x._id)||''}</td>`).join('')}<td></td></tr>`).join('')}<tr><td>Total on projects</td>${days.map(d=>`<td class="n">${count(d)}</td>`).join('')}<td></td></tr></tfoot></table></div>`
 :`<div class="empty">${loaded.people?'Add field workers on the People page first.':'Loading…'}</div>`}`}
async function setPlan(pid,d,v){const id=planId(d,pid);const old=D.plan.get(id);
 if(!v){if(!old)return;await api({col:'plan',id,delete:true});D.plan.delete(id);return}
 const isOff=OFF.includes(v);const doc={date:d,person:pid,project:isOff?'':v,kind:isOff?v:'',updated:new Date().toISOString(),updatedBy:acct.name};
 await api({col:'plan',id,data:doc});D.plan.set(id,doc)}
async function planChange(sel){const v=sel.value;sel.disabled=true;try{await setPlan(sel.dataset.plan,sel.dataset.day,v);cache()}catch(e){fail(e)}render()}
async function copyWeek(){const days=weekDays();const people=rows('people').filter(p=>p.active!=='Inactive');let n=0;
 try{for(const p of people)for(const d of days){if(D.plan.get(planId(d,p._id)))continue;const prev=D.plan.get(planId(addDays(d,-7),p._id));if(!prev)continue;await setPlan(p._id,d,prev.project||prev.kind);n++}toast(n?`${n} days copied from last week`:'Nothing to copy: last week is empty or this week is already filled')}catch(e){fail(e)}cache();render()}
async function fillRow(pid){const days=weekDays();const first=D.plan.get(planId(days[0],pid));if(!first){toast('Set the first day first, then repeat it.');return}
 try{for(const d of days.slice(1))await setPlan(pid,d,first.project||first.kind);toast('Week filled')}catch(e){fail(e)}cache();render()}

/* ---------- import from Excel / CSV ---------- */
const ALIAS={name:['fullname','worker','employee','company','supplier','projectname'],rate:['hourlyrate','hourlycost','costperhour','rateperhour','hourly'],phone:['mobile','tel','telephone','phoneno','contactnumber'],role:['position','type'],trade:['skill','job','occupation'],
 email:['emailaddress','mail'],contact:['contactperson'],vatno:['vat','vatnumber'],code:['projectcode','ref','jobno'],net:['amount','netamount'],kind:['type'],party:['supplier','client'],desc:['description','details'],person:['worker','employee','name'],
 tin:['in','timein','start'],tout:['out','timeout','finish'],title:['task'],owner:['assignedto','assignee'],item:['material','tool','description']};
ALIAS.gross=['gross','grossamount','total','totalamount','amountincvat','totalincvat','incvat'];ALIAS.vatrate=['vatrate','vat%','vatpercent'];
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
let XLSXp=null;const loadXLSX=()=>XLSXp||(XLSXp=new Promise((ok,no)=>{if(window.XLSX)return ok(window.XLSX);const sc=document.createElement('script');sc.src='vendor/xlsx.full.min.js';sc.onload=()=>ok(window.XLSX);sc.onerror=()=>{XLSXp=null;no(new Error('lib'))};document.head.appendChild(sc)}));
async function importFile(file){const k=view();const fs=bulkFields(k);
 try{const X=await loadXLSX();const wb=X.read(await file.arrayBuffer(),{type:'array',cellDates:true});const ws=wb.Sheets[wb.SheetNames[0]];
  const grid=X.utils.sheet_to_json(ws,{header:1,raw:false,dateNF:'yyyy-mm-dd',defval:''}).filter(r=>r.some(c=>String(c).trim()!==''));
  if(!grid.length){toast('That file looks empty.');return}
  const head=grid[0].map(norm);const map=head.map(hd=>{if(!hd)return -1;return fs.findIndex(f=>norm(f[1])===hd||norm(f[0])===hd||(ALIAS[f[0]]||[]).includes(hd)||norm(f[1]).startsWith(hd)&&hd.length>3)});
  const used=new Set();map.forEach((m,i)=>{if(m>=0&&used.has(m))map[i]=-1;else used.add(m)});
  const hasHead=map.some(m=>m>=0);const body=hasHead?grid.slice(1):grid;const cols=hasHead?map:grid[0].map((_,i)=>i<fs.length?i:-1);
  const d=S[k].def();const miss=[];
  bulk={k,rows:body.map(()=>({...d}))};
  body.forEach((line,r)=>cols.forEach((c,j)=>{if(c<0)return;const f=fs[c];const raw=String(line[j]??'').trim();const v=toVal(f,raw);if(raw&&!v&&!(f[2]==='project'&&/^(internal|none|no project|-)/i.test(raw)))miss.push([r,c]);bulk.rows[r][f[0]]=v}));
  if(k==='txns')bulk.rows.forEach(row=>{if(row.gross!==''&&row.gross!=null&&(row.net===''||row.net==null))vatFill(row)});
  ui.modal={k,bulk:1};$('card').classList.add('wide');drawBulk();$('dlg').classList.add('open');
  miss.forEach(([r,c])=>$('card').querySelector(`[data-r="${r}"][data-c="${c}"]`)?.closest('td').classList.add('miss'));
  const skipped=hasHead?grid[0].filter((_,i)=>map[i]<0&&String(grid[0][i]).trim()).map(String):[];
  $('berr').textContent=[`${body.length} row${body.length===1?'':'s'} read from ${file.name}. Check them, then press Save all.`,hasHead?'':'No column headings matched, so columns were taken in the order shown.',skipped.length?`Columns not used: ${skipped.join(', ')}.`:'',miss.length?`${miss.length} value${miss.length===1?' was':'s were'} not recognised and left blank (marked in red).`:''].filter(Boolean).join(' ')}
 catch(e){toast(e.message==='lib'?'Could not load the Excel reader. Check your connection.':'Could not read that file. Save it as .xlsx or .csv and try again.')}}

/* ---------- PDF reports ---------- */
const monday=d=>{const [y,m,dd]=d.split('-').map(Number);const x=new Date(y,m-1,dd);const w=(x.getDay()+6)%7;return addDays(d,-w)};
const monthStart=(d,o=0)=>{const [y,m]=d.split('-').map(Number);const x=new Date(y,m-1+o,1);return x.getFullYear()+'-'+pad(x.getMonth()+1)+'-01'};
const RP=()=>{if(!ui.rp){const t=today();ui.rp={from:monday(t),to:t}}return ui.rp};
const PRESETS=[['week','This week',t=>[monday(t),t]],['lweek','Last week',t=>[addDays(monday(t),-7),addDays(monday(t),-1)]],['month','This month',t=>[monthStart(t),t]],['lmonth','Last month',t=>[monthStart(t,-1),addDays(monthStart(t),-1)]]];
const RSEC=[['summary','Money summary',1],['revenue','Revenue',1],['hours','Hours by person'],['txns','Bookkeeping',1],['time','Field and management time'],['logs','Site log and open issues'],['tasks','Open tasks'],['bookings','Subcontractors and suppliers'],['materials','Materials and tools']];
const RQUICK=[['all','Everything',null],['mat','Materials only',['materials']],['sub','Subcontractors only',['bookings']],['ms','Materials + subcontractors',['materials','bookings']]];
const secs=()=>{if(!ui.rs){let v=null;try{v=JSON.parse(localStorage.getItem('gc_rs2')||'null')}catch(x){}ui.rs=Array.isArray(v)&&v.length?v:RSEC.map(x=>x[0])}return ui.rs};
const setSecs=v=>{ui.rs=v;try{localStorage.setItem('gc_rs2',JSON.stringify(v))}catch(x){}};
const secOn=k=>secs().includes(k)&&(FULL()||!RSEC.find(x=>x[0]===k)?.[2]);
const projOpts=()=>['<option value="">All projects</option>',...rows('projects').sort((a,b)=>String(a.code||a.name).localeCompare(b.code||b.name)).map(p=>`<option value="${esc(p._id)}" ${p._id===ui.pf?'selected':''}>${esc(pname(p._id))}</option>`)].join('');
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const mlabel=m=>{const [y,mm]=m.split('-').map(Number);return MONTHS[mm-1]+' '+y};
const FC=()=>{if(!ui.fc){let hpd=8;try{hpd=num(localStorage.getItem('gc_hpd'))||8}catch(x){}ui.fc={month:monthStart(today(),1).slice(0,7),hpd}}return ui.fc};
function reportsView(){const r=RP();const sel=secs();
 const avail=RSEC.filter(x=>FULL()||!x[2]);
 let out=`<h1>Reports</h1><p class="sub">Make a PDF report for one project or all projects over a period. Tick what it should cover. Only the full-access login sees this page.</p>
 <div class="tools"><label class="note">Project <select id="rproj">${projOpts()}</select></label></div>
 <div class="tools">${PRESETS.map(([id,l])=>`<button class="btn" data-preset="${id}">${l}</button>`).join('')}</div>
 <div class="tools"><label class="note">From <input type="date" id="rfrom" value="${r.from}"></label><label class="note">To <input type="date" id="rto" value="${r.to}"></label></div>
 <div class="tools"><span class="note">Quick choice:</span>${RQUICK.map(([id,l])=>`<button class="btn" data-rq="${id}">${l}</button>`).join('')}</div>
 <div class="rsec">${avail.map(([k,l])=>`<label class="ckf"><input type="checkbox" data-rs="${k}" ${sel.includes(k)?'checked':''}> ${l}</label>`).join('')}</div>
 <div class="tools"><button class="btn p" id="rpdf">Download PDF report</button></div>
 <p class="note" id="rmsg"></p>`;
 if(FULL())out+=forecastView();
 return out}
function forecastView(){const f=FC();const F=forecast(f.month,ui.pf,f.hpd);const t0=monthStart(today(),-3);
 const opts=Array.from({length:16},(_,i)=>monthStart(t0,i).slice(0,7)).map(m=>`<option value="${m}" ${m===f.month?'selected':''}>${mlabel(m)}</option>`).join('');
 const T=F.tot;const pr=Object.entries(F.P).sort((a,b)=>(b[1].mat+b[1].lab+b[1].sub)-(a[1].mat+a[1].lab+a[1].sub));
 return `<h2>Monthly forecast: spending and revenue</h2><p class="sub">What we expect to spend in a month on materials, labour and subcontractors, and the revenue expected${ui.pf?' for '+esc(pname(ui.pf)):', across all projects'}.</p>
 <div class="tools"><label class="note">Month <select id="fcm">${opts}</select></label><label class="note">Hours per working day <input type="number" id="fch" min="1" max="16" step="0.5" value="${f.hpd}" style="width:6em"></label><button class="btn" id="fcpdf">Download forecast PDF</button></div>
 <div class="kpis"><div class="kpi" style="--k:var(--amber)"><b>${eur(T.mat)}</b><span>Materials and tools (${F.mats.length} item${F.mats.length===1?'':'s'})</span></div>
 <div class="kpi" style="--k:var(--blue)"><b>${eur(T.lab)}</b><span>Labour (${h(F.labHrs)} h${F.actual?', '+eur(F.actual)+' already logged':''})</span></div>
 <div class="kpi" style="--k:var(--green)"><b>${eur(T.sub)}</b><span>Subcontractors and suppliers (${F.subs.length})</span></div>
 <div class="kpi" style="--k:var(--red)"><b>${eur(T.mat+T.lab+T.sub)}</b><span>Total spending in ${mlabel(f.month)}</span></div></div>
 <div class="kpis"><div class="kpi" style="--k:var(--green)"><b>${eur(F.rev.all)}</b><span>Revenue expected (${eur(F.rev.paid)} already received)</span></div>
 <div class="kpi" style="--k:${F.rev.all-(T.mat+T.lab+T.sub)<0?'var(--red)':'var(--green)'}"><b>${eur(F.rev.all-(T.mat+T.lab+T.sub))}</b><span>Revenue less spending</span></div></div>
 ${pr.length?`<table><thead><tr><th>Project</th><th class="n">Materials</th><th class="n">Labour</th><th class="n">Subcontractors</th><th class="n">Total spending</th><th class="n">Revenue</th><th class="n">Revenue less spending</th></tr></thead><tbody>${pr.map(([p,v])=>`<tr><td>${esc(p?pname(p)||'Deleted project':'No project')}</td><td class="n">${eur(v.mat)}</td><td class="n">${eur(v.lab)}</td><td class="n">${eur(v.sub)}</td><td class="n"><b>${eur(v.mat+v.lab+v.sub)}</b></td><td class="n">${eur(v.rev||0)}</td><td class="n">${eur((v.rev||0)-(v.mat+v.lab+v.sub))}</td></tr>`).join('')}</tbody></table>`:'<p class="note">Nothing planned for this month yet.</p>'}
 ${F.notes.length?`<p class="note"><b>To make it more accurate:</b></p><ul class="note">${F.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:''}
 <p class="note">How it is worked out: materials by their "Needed on site by" date and estimated cost; subcontractors by their agreed price, shared across the months they run; labour from hours already logged up to today, and from the Schedule after today (each planned day × hours per day × the person's hourly cost).</p>`}
const ndays=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5)+1;
function forecast(month,pid,hpd){const s=month+'-01',e=addDays(monthStart(s,1),-1),t=today();const inP=x=>!pid||x.project===pid;
 const P={},L={};const add=(p,k,v)=>{p=p||'';P[p]=P[p]||{mat:0,lab:0,sub:0};P[p][k]+=v};
 const addL=(id,hrs,cost,plan)=>{const n=person(id)||'Unknown';L[n]=L[n]||{days:0,hrs:0,cost:0,act:0};L[n].hrs+=hrs;L[n].cost+=cost;if(plan)L[n].days++;else L[n].act+=cost};
 const mats=rows('materials').filter(x=>inP(x)&&x.needed&&x.needed>=s&&x.needed<=e&&!['Cancelled','Returned'].includes(x.status)).sort((a,b)=>a.needed.localeCompare(b.needed));
 mats.forEach(x=>add(x.project,'mat',num(x.cost)));
 const subs=rows('bookings').filter(x=>inP(x)&&x.start&&x.status!=='Cancelled').map(x=>{const end=x.end&&x.end>=x.start?x.end:x.start;const a=x.start>s?x.start:s,b=end<e?end:e;if(a>b)return null;const all=ndays(x.start,end),ov=ndays(a,b);return {...x,share:num(x.cost)*ov/all,part:ov<all}}).filter(Boolean).sort((a,b)=>a.start.localeCompare(b.start));
 subs.forEach(x=>add(x.project,'sub',x.share));
 let actual=0,planned=0,labHrs=0;const noRate=new Set();
 for(const x of rows('field')){if(!inP(x)||x.date<s||x.date>e||x.date>t)continue;const hr=fieldHrs(x),v=hr*rate(x.person);actual+=v;labHrs+=hr;add(x.project,'lab',v);addL(x.person,hr,v)}
 for(const x of rows('mgmt')){if(!inP(x)||x.date<s||x.date>e||x.date>t)continue;const hr=num(x.hours),v=hr*rate(x.person);actual+=v;labHrs+=hr;add(x.project,'lab',v);addL(x.person,hr,v)}
 const planDates=new Set();
 for(const x of D.plan.values()){if(!x.project||!x.date||x.date<s||x.date>e)continue;planDates.add(x.date);if(x.date<=t||!inP(x))continue;if(!rate(x.person))noRate.add(person(x.person)||'Unknown');const v=hpd*rate(x.person);planned+=v;labHrs+=hpd;add(x.project,'lab',v);addL(x.person,hpd,v,1)}
 let unplanned=0;for(let d=(addDays(t,1)>s?addDays(t,1):s);d<=e;d=addDays(d,1)){const [y,m,dd]=d.split('-').map(Number);if(new Date(y,m-1,dd).getDay()===0)continue;if(!planDates.has(d))unplanned++}
 const revs=rows('txns').filter(x=>x.kind==='Revenue'&&inP(x)&&x.date>=s&&x.date<=e).sort((a,b)=>a.date.localeCompare(b.date));
 revs.forEach(x=>{const p=x.project||'';P[p]=P[p]||{mat:0,lab:0,sub:0};P[p].rev=(P[p].rev||0)+num(x.net)});
 const rev={all:0,paid:0};revs.forEach(x=>{rev.all+=num(x.net);if(x.status==='Paid')rev.paid+=num(x.net)});
 const tot={mat:0,lab:0,sub:0};Object.values(P).forEach(v=>{tot.mat+=v.mat;tot.lab+=v.lab;tot.sub+=v.sub});
 const notes=[];const mc=mats.filter(x=>!num(x.cost)).length,sc=subs.filter(x=>!num(x.cost)).length;
 if(mc)notes.push(`${mc} material${mc===1?' has':'s have'} no estimated cost.`);
 if(sc)notes.push(`${sc} subcontractor booking${sc===1?' has':'s have'} no agreed price.`);
 if(noRate.size)notes.push(`No hourly cost set in People for: ${[...noRate].join(', ')}.`);
 if(unplanned)notes.push(`${unplanned} working day${unplanned===1?'':'s'} in ${mlabel(month)} ${unplanned===1?'has':'have'} nobody on the Schedule yet, so labour may be too low.`);
 const nd=rows('materials').filter(x=>inP(x)&&!x.needed&&!['Cancelled','Returned','Delivered','On site'].includes(x.status)).length;
 if(nd)notes.push(`${nd} material${nd===1?' has':'s have'} no "needed by" date, so ${nd===1?'it is':'they are'} not counted in any month.`);
 const bd=rows('bookings').filter(x=>inP(x)&&!x.start&&x.status!=='Cancelled').length;
 if(bd)notes.push(`${bd} subcontractor booking${bd===1?' has':'s have'} no start date, so ${bd===1?'it is':'they are'} not counted in any month.`);
 if(!revs.length)notes.push(`No revenue dated in ${mlabel(month)} yet. Enter expected stage payments and invoices in Bookkeeping as Revenue, with the date you expect them and Payment set to Unpaid, and they will show here.`);
 return {s,e,P,L,mats,subs,actual,planned,labHrs,tot,notes,revs,rev}}
function buildForecast(){const J=window.jspdf?.jsPDF;if(!J)throw new Error('pdf');const doc=new J({unit:'pt',format:'a4'});const f=FC();const pid=ui.pf;const F=forecast(f.month,pid,f.hpd);const T=F.tot;
 doc.setFillColor(14,17,22);doc.rect(0,0,595,78,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('Monthly forecast: '+mlabel(f.month),40,36);
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(pid?pname(pid):'All projects',40,56);doc.text(`Prepared by ${acct.name} on ${fdate(today())}`,555,56,{align:'right'});doc.setTextColor(0);let y=110;
 y=pdfHeading(doc,y,'Summary');
 y=pdfTable(doc,y,['Materials and tools','Labour','Subcontractors','Total spending','Revenue expected','Revenue less spending'],[[E(T.mat),E(T.lab),E(T.sub),E(T.mat+T.lab+T.sub),E(F.rev.all),E(F.rev.all-(T.mat+T.lab+T.sub))]],[1,1,1,1,1,1.1],{right:[0,1,2,3,4,5]});
 const pr=Object.entries(F.P).sort((a,b)=>(b[1].mat+b[1].lab+b[1].sub)-(a[1].mat+a[1].lab+a[1].sub));
 if(!pid&&pr.length){y=pdfHeading(doc,y,'By project');y=pdfTable(doc,y,['Project','Materials','Labour','Subcontr.','Spending','Revenue','Rev. less spending'],pr.map(([p,v])=>[p?pname(p)||'Deleted project':'No project',E(v.mat),E(v.lab),E(v.sub),E(v.mat+v.lab+v.sub),E(v.rev||0),E((v.rev||0)-(v.mat+v.lab+v.sub))]),[1.8,1,1,1,1,1,1.1],{right:[1,2,3,4,5,6],size:8,total:['Total',E(T.mat),E(T.lab),E(T.sub),E(T.mat+T.lab+T.sub),E(F.rev.all),E(F.rev.all-(T.mat+T.lab+T.sub))]})}
 y=pdfHeading(doc,y,'Revenue expected');
 y=F.revs.length?pdfTable(doc,y,['Date','Project','Type','Client','Invoice no.','Net','Payment'],F.revs.map(x=>[fdate(x.date),pname(x.project),x.category,x.party,x.ref,E(num(x.net)),x.status]),[0.95,1.5,1.1,1.3,0.9,1,0.8],{right:[5],total:['Total','','','','',E(F.rev.all),'']}):pdfNone(doc,y,'No revenue dated in this month yet.');
 y=pdfHeading(doc,y,'Materials and tools needed');
 y=F.mats.length?pdfTable(doc,y,['Needed','Project','Item','Qty','Supplier','Status','Est. cost'],F.mats.map(x=>[fdate(x.needed),pname(x.project),x.item,(x.qty??'')+' '+(x.unit||''),x.supplier,x.status,num(x.cost)?E(num(x.cost)):'not set']),[0.9,1.3,1.6,0.7,1.1,0.8,0.9],{right:[6],total:['Total','','','','','',E(T.mat)]}):pdfNone(doc,y,'No materials needed this month.');
 y=pdfHeading(doc,y,'Labour');const lp=Object.entries(F.L).sort((a,b)=>b[1].cost-a[1].cost);
 y=lp.length?pdfTable(doc,y,['Person','Planned days','Hours','Already logged','Cost'],lp.map(([n,v])=>[n,v.days||'',h(v.hrs),v.act?E(v.act):'',E(v.cost)]),[2,0.9,0.8,1,1],{right:[1,2,3,4],total:['Total','',h(F.labHrs),F.actual?E(F.actual):'',E(T.lab)]}):pdfNone(doc,y,'Nobody on the Schedule this month.');
 y=pdfHeading(doc,y,'Subcontractors and suppliers');
 y=F.subs.length?pdfTable(doc,y,['Dates','Project','Company','Work','Status','Agreed price','This month'],F.subs.map(x=>[fdate(x.start)+(x.end&&x.end!==x.start?' to '+fdate(x.end):''),pname(x.project),x.supplier,x.work,x.status,num(x.cost)?E(num(x.cost)):'not set',E(x.share)+(x.part?' (part)':'')]),[1.3,1.3,1.1,1.5,0.8,0.9,1],{right:[5,6],size:8,total:['Total','','','','','',E(T.sub)]}):pdfNone(doc,y,'No subcontractors booked this month.');
 if(F.notes.length){y=pdfHeading(doc,y,'Gaps to fill in');doc.setFontSize(9);F.notes.forEach(n=>{const l=doc.splitTextToSize('• '+n,515);if(y+l.length*12>800){doc.addPage();y=50}doc.text(l,40,y);y+=l.length*12+2})}
 y+=8;doc.setFontSize(8);doc.setTextColor(110);const how=doc.splitTextToSize(`Materials are counted by their "needed on site by" date. Subcontractor prices are shared across the months a booking runs. Labour uses hours logged up to ${fdate(today())} and, after that, the Schedule at ${f.hpd} hours per working day × each person's hourly cost.`,515);if(y+how.length*11>810){doc.addPage();y=50}doc.text(how,40,y);doc.setTextColor(0);
 const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(120);doc.text(`Page ${i} of ${n}`,555,825,{align:'right'});doc.text('Confidential: contains financial information',40,825);doc.setTextColor(0)}
 return {doc,name:`gc-forecast-${pid?(D.projects.get(pid)?.code||D.projects.get(pid)?.name||'project').replace(/\W+/g,'-'):'all'}-${f.month}.pdf`}}
async function downloadForecast(){const m=$('rmsg');try{const {doc,name}=buildForecast();doc.save(name);toast('Forecast downloaded')}catch(e){toast(e.message==='pdf'?'The PDF tool is still loading. Try again in a moment.':'Could not make the forecast.')}}
function inRange(d){const r=RP();return d&&d>=r.from&&d<=r.to}
function pdfTable(doc,y,head,rows,widths,opts={}){const L=40,W=515,lh=12;const ws=widths.map(w=>w/widths.reduce((a,b)=>a+b,0)*W);
 const right=opts.right||[];const fs=opts.size||9;
 const drawHead=()=>{doc.setFont('helvetica','bold');doc.setFontSize(fs);const hs=head.map((h,i)=>doc.splitTextToSize(String(h),ws[i]-8));const hh=Math.max(...hs.map(c=>c.length))*11+5;doc.setFillColor(238,240,243);doc.rect(L,y-10,W,hh,'F');let x=L;hs.forEach((h,i)=>{doc.text(h,right.includes(i)?x+ws[i]-4:x+4,y,{align:right.includes(i)?'right':'left'});x+=ws[i]});y+=hh;doc.setFont('helvetica','normal');doc.setFontSize(fs)};
 drawHead();
 for(const row of rows){const cells=row.map((c,i)=>doc.splitTextToSize(String(c??''),ws[i]-8));const hgt=Math.max(...cells.map(c=>c.length))*lh+4;
  if(y+hgt>800){doc.addPage();y=50;drawHead()}
  let x=L;cells.forEach((c,i)=>{doc.text(c,right.includes(i)?x+ws[i]-4:x+4,y,{align:right.includes(i)?'right':'left'});x+=ws[i]});
  y+=hgt;doc.setDrawColor(225);doc.line(L,y-lh+2,L+W,y-lh+2)}
 if(opts.total){doc.setFont('helvetica','bold');let x=L;opts.total.forEach((c,i)=>{if(c!=null&&c!=='')doc.text(String(c),right.includes(i)?x+ws[i]-4:x+4,y,{align:right.includes(i)?'right':'left'});x+=ws[i]});doc.setFont('helvetica','normal');y+=lh}
 return y+10}
function pdfHeading(doc,y,t){if(y>740){doc.addPage();y=50}doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(t,40,y);doc.setFont('helvetica','normal');doc.setFontSize(9);return y+16}
function pdfNone(doc,y,t){doc.setFontSize(9);doc.setTextColor(110);doc.text(t,40,y);doc.setTextColor(0);return y+18}
const E=n=>(n<0?'-€':'€')+(Math.round(Math.abs(n||0)*100)/100).toLocaleString('en-MT',{minimumFractionDigits:2,maximumFractionDigits:2});
function buildReport(){const J=window.jspdf?.jsPDF;if(!J)throw new Error('pdf');const doc=new J({unit:'pt',format:'a4'});const r=RP();const pid=ui.pf;const inP=x=>!pid||x.project===pid;
 // header band
 doc.setFillColor(14,17,22);doc.rect(0,0,595,78,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text(secs().length===1&&secOn('materials')?'Materials report':secs().length===1&&secOn('bookings')?'Subcontractors report':'GC Projects report',40,36);
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(`${pid?pname(pid):'All projects'}  ·  ${fdate(r.from)} to ${fdate(r.to)}`,40,56);
 doc.text(`Prepared by ${acct.name} on ${fdate(today())}`,555,56,{align:'right'});doc.setTextColor(0);let y=110;
 const field=rows('field').filter(x=>inP(x)&&inRange(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
 const mgmt=rows('mgmt').filter(x=>inP(x)&&inRange(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
 const txns=FULL()?rows('txns').filter(x=>inP(x)&&inRange(x.date)).sort((a,b)=>a.date.localeCompare(b.date)):[];
 const fh=field.reduce((a,x)=>a+fieldHrs(x),0),mh=mgmt.reduce((a,x)=>a+num(x.hours),0);
 if(FULL()&&secOn('summary')){const lab=field.reduce((a,x)=>a+fieldHrs(x)*rate(x.person),0)+mgmt.reduce((a,x)=>a+num(x.hours)*rate(x.person),0);
  let rev=0,exp=0;txns.forEach(x=>x.kind==='Revenue'?rev+=num(x.net):exp+=num(x.net));
  y=pdfHeading(doc,y,'Summary for the period');
  y=pdfTable(doc,y,['Revenue','Expenses','Labour cost','Total cost','Revenue less cost'],[[E(rev),E(exp),E(lab),E(exp+lab),E(rev-exp-lab)]],[1,1,1,1,1.2],{right:[0,1,2,3,4]});
  if(pid){const c=costs(pid);const p=D.projects.get(pid)||{};y=pdfHeading(doc,y,'Project to date');{const B=bal(pid);y=pdfTable(doc,y,['Contract value','Approved variations','Total','Paid','Balance to be paid','Variations to bill'],[[E(B.contract),E(B.vars),E(B.total),E(B.paid),E(B.bal),E(B.tobill)]],[1,1,1,1,1.2,1.1],{right:[0,1,2,3,4,5]})}
   y=pdfTable(doc,y,['Contract value','Budget','Cost to date','Budget used','Revenue to date'],[[E(num(p.value)),E(c.bud),E(c.cost),c.bud?Math.round(c.cost/c.bud*100)+'%':'-',E(c.rev)]],[1,1,1,0.8,1],{right:[0,1,2,3,4]})}}
 if(FULL()&&secOn('revenue')){const rv=rows('txns').filter(x=>x.kind==='Revenue'&&inP(x)&&inRange(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
  y=pdfHeading(doc,y,'Revenue');
  if(rv.length){const bp={};rv.forEach(x=>{const k=x.project||'';bp[k]=bp[k]||{n:0,p:0,u:0};bp[k].n+=num(x.net);if(x.status==='Paid')bp[k].p+=num(x.net);else bp[k].u+=num(x.net)});
   const T=Object.values(bp).reduce((a,v)=>({n:a.n+v.n,p:a.p+v.p,u:a.u+v.u}),{n:0,p:0,u:0});
   if(!pid)y=pdfTable(doc,y,['Project','Invoiced (net)','Received','Not yet received'],Object.entries(bp).sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>[k?pname(k)||'Deleted project':'No project',E(v.n),E(v.p),E(v.u)]),[2,1,1,1],{right:[1,2,3],total:['Total',E(T.n),E(T.p),E(T.u)]});
   y=pdfTable(doc,y,['Date','Project','Type','Client','Invoice no.','Net','VAT','Payment'],rv.map(x=>[fdate(x.date),pname(x.project),x.category,x.party,x.ref,E(num(x.net)),E(num(x.vat)),x.status]),[0.95,1.4,1.1,1.2,0.9,1,0.8,0.8],{right:[5,6],size:8,total:['Total','','','','',E(T.n),'','']})}
  else y=pdfNone(doc,y,'No revenue recorded in this period.')}
 if(secOn('hours')){y=pdfHeading(doc,y,'Hours by person');const by={};
 field.forEach(x=>{const n=person(x.person)||'Unknown';by[n]=by[n]||{f:0,m:0,c:0};by[n].f+=fieldHrs(x);by[n].c+=fieldHrs(x)*rate(x.person)});
 mgmt.forEach(x=>{const n=person(x.person)||'Unknown';by[n]=by[n]||{f:0,m:0,c:0};by[n].m+=num(x.hours);by[n].c+=num(x.hours)*rate(x.person)});
 const bp=Object.entries(by).sort((a,b)=>(b[1].f+b[1].m)-(a[1].f+a[1].m));
 y=bp.length?pdfTable(doc,y,FULL()?['Person','Field hours','Management hours','Labour cost']:['Person','Field hours','Management hours'],bp.map(([n,v])=>FULL()?[n,h(v.f),h(v.m),E(v.c)]:[n,h(v.f),h(v.m)]),FULL()?[2,1,1,1]:[2,1,1],{right:[1,2,3],total:FULL()?['Total',h(fh),h(mh),E(bp.reduce((a,[,v])=>a+v.c,0))]:['Total',h(fh),h(mh)]}):pdfNone(doc,y,'No time recorded in this period.')}
 if(FULL()&&secOn('txns')){y=pdfHeading(doc,y,'Bookkeeping');
  y=txns.length?pdfTable(doc,y,['Date','Type','Project','Category','Supplier / client','Description','Net','VAT','Payment'],txns.map(x=>[fdate(x.date),x.kind,tproj(x),x.category,x.party,x.desc,E(num(x.net)),E(num(x.vat)),x.status]),[1.05,0.85,1.4,1,1.2,1.5,1.05,0.85,0.8],{right:[6,7],size:8}):pdfNone(doc,y,'No transactions in this period.')}
 if(secOn('time')){y=pdfHeading(doc,y,'Field time');
 y=field.length?pdfTable(doc,y,['Date','Worker','Project','In','Out','Hours','Work done'],field.map(x=>[fdate(x.date),person(x.person),pname(x.project),x.tin,x.tout,h(fieldHrs(x)),x.task]),[0.9,1.2,1.5,0.5,0.5,0.6,1.8],{right:[5],total:['Total','','','','',h(fh),'']}):pdfNone(doc,y,'No field time in this period.');
 y=pdfHeading(doc,y,'Management time');
 y=mgmt.length?pdfTable(doc,y,['Date','Name','Project','Activity','Hours','Notes'],mgmt.map(x=>[fdate(x.date),person(x.person),pname(x.project),x.activity,h(num(x.hours)),x.notes]),[0.9,1.2,1.5,1.1,0.6,1.8],{right:[4],total:['Total','','','',h(mh),'']}):pdfNone(doc,y,'No management time in this period.')}
 const logs=rows('logs').filter(x=>inP(x)&&inRange(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
 if(secOn('logs')){y=pdfHeading(doc,y,'Site log');
 y=logs.length?pdfTable(doc,y,['Date','Project','Type','Title','Details','Status'],logs.map(x=>[fdate(x.date),pname(x.project),x.type,x.title,x.detail,x.status]),[0.9,1.3,0.9,1.3,2.4,0.8]):pdfNone(doc,y,'No site log entries in this period.');
 const open=rows('logs').filter(x=>inP(x)&&x.status!=='Resolved'&&(x.type==='Issue'||x.type==='Health & safety'||x.priority==='High'));
 y=pdfHeading(doc,y,'Open issues (all dates)');
 y=open.length?pdfTable(doc,y,['Raised','Project','Issue','Priority','Status','Assigned to'],open.map(x=>[fdate(x.date),pname(x.project),x.title,x.priority,x.status,person(x.owner)]),[0.9,1.4,2.2,0.7,0.8,1]):pdfNone(doc,y,'No open issues.')}
 const tk=rows('tasks').filter(x=>inP(x)&&x.status!=='Done'&&(!x.due||x.due<=addDays(r.to,14))).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9'));
 if(secOn('tasks')){y=pdfHeading(doc,y,'Open tasks (due by '+fdate(addDays(r.to,14))+')');
 y=tk.length?pdfTable(doc,y,['Due','Project','Task','Assigned to','Status','Priority'],tk.map(x=>[x.due?fdate(x.due)+(x.due<today()?' (late)':''):'',pname(x.project),x.title,person(x.owner),x.status,x.priority]),[1,1.4,2.2,1.1,0.8,0.7]):pdfNone(doc,y,'No open tasks.')}
 const bks=rows('bookings').filter(x=>inP(x)&&x.start&&x.start<=addDays(r.to,14)&&(x.end||x.start)>=r.from&&x.status!=='Cancelled').sort((a,b)=>a.start.localeCompare(b.start));
 if(secOn('bookings')){y=pdfHeading(doc,y,'Subcontractors and suppliers booked');
 y=bks.length?pdfTable(doc,y,FULL()?['Dates','Project','Type','Company','Work','Status','Price']:['Dates','Project','Type','Company','Work','Status'],bks.map(x=>{const a=[fdate(x.start)+(x.end&&x.end!==x.start?' to '+fdate(x.end):''),pname(x.project),x.kind,x.supplier,x.work,x.status+(x.permit?(x.permitDone?'\nPermit done':'\nPERMIT NEEDED'):'')];if(FULL())a.push(x.cost?E(num(x.cost)):'');return a}),FULL()?[1.3,1.3,0.9,1.2,1.6,0.8,0.8]:[1.3,1.4,1,1.3,1.8,0.8],{right:FULL()?[6]:[],size:8}):pdfNone(doc,y,'No bookings in this period.')}
 const until=addDays(r.to,14);const mats=rows('materials').filter(x=>inP(x)&&x.needed&&x.needed<=until&&!['Delivered','On site','Returned','Cancelled'].includes(x.status)).sort((a,b)=>a.needed.localeCompare(b.needed));
 if(secOn('materials')){y=pdfHeading(doc,y,'Materials and tools outstanding (needed by '+fdate(until)+')');
 y=mats.length?pdfTable(doc,y,FULL()?['Needed','Project','Item','Qty','Supplier','Status','Est. cost']:['Needed','Project','Item','Qty','Supplier','Status'],mats.map(x=>{const a=[fdate(x.needed)+(x.needed<today()?' (late)':''),pname(x.project),x.item,(x.qty??'')+' '+(x.unit||''),x.supplier,x.status];if(FULL())a.push(E(num(x.cost)));return a}),FULL()?[1,1.3,1.6,0.7,1.1,0.8,0.9]:[1,1.3,1.8,0.7,1.2,0.8],{right:FULL()?[6]:[]}):pdfNone(doc,y,'Nothing outstanding.')}
 const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(120);doc.text(`Page ${i} of ${n}`,555,825,{align:'right'});doc.text(FULL()?'Confidential: contains financial information':'GC Projects Office',40,825);doc.setTextColor(0)}
 const name=`gc-report-${pid?(D.projects.get(pid)?.code||D.projects.get(pid)?.name||'project').replace(/\W+/g,'-'):'all'}-${r.from}-to-${r.to}.pdf`;
 return {doc,name}}
async function downloadReport(){const m=$('rmsg');if(!RSEC.some(x=>secOn(x[0]))){m.textContent='Tick at least one thing to include.';return}try{const {doc,name}=buildReport();doc.save(name);m.textContent='Report downloaded: '+name}
 catch(e){m.textContent=e.message==='pdf'?'The PDF tool is still loading. Try again in a moment.':'Could not make the report.'}}

/* ---------- CSV ---------- */
function csv(k){const s=S[k];const list=rows(k).filter(r=>!s.f.some(f=>f[2]==='project')||inPf(r));
 const cell=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const fs=s.f.filter(f=>seeF(f));const head=fs.map(f=>f[1]);const extra=k==='field'?(FULL()?['Hours','Cost €']:['Hours']):k==='txns'?['Total €']:[];
 const lines=[[...head,...extra].map(cell).join(',')];
 for(const r of list){const vals=fs.map(f=>f[2]==='check'?(r[f[0]]?'Yes':''):f[2]==='project'?(k==='txns'?tproj(r):pname(r[f[0]])):isPer(f[2])?person(r[f[0]]):r[f[0]]);if(k==='field'){vals.push(h(fieldHrs(r)));if(FULL())vals.push((fieldHrs(r)*rate(r.person)).toFixed(2))}if(k==='txns')vals.push(tot(r).toFixed(2));lines.push(vals.map(cell).join(','))}
 const text=lines.join('\n');const name=`${s.t.replace(/\W+/g,'-').toLowerCase()}-${today()}.csv`;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}

/* ---------- events ---------- */
addEventListener('hashchange',()=>{ui.q='';render();scrollTo(0,0)});
$('pf').addEventListener('change',e=>{ui.pf=e.target.value;try{localStorage.setItem('gc_pf',ui.pf)}catch(x){}render()});
$('main').addEventListener('change',e=>{const t=e.target;if(t.id==='tpf'){ui.pf=t.value;try{localStorage.setItem('gc_pf',ui.pf)}catch(x){}return render()}if(t.id==='tgrp'){ui.group=t.checked;try{localStorage.setItem('gc_grp',ui.group?'1':'')}catch(x){}return render()}if(t.id==='xlsin'&&t.files?.[0]){const f=t.files[0];t.value='';return importFile(f)}if(t.dataset.plan)return planChange(t);if(t.id==='tlspan'){TL().span=num(t.value)||6;try{localStorage.setItem('gc_tlspan',TL().span)}catch(x){}return render()}if(t.id==='tldone'){TL().done=t.checked;return render()}if(t.id==='tltasks'){TL().hideTasks=!t.checked;try{localStorage.setItem('gc_tlt',t.checked?'':'0')}catch(x){}return render()}if(t.id==='tltdone'){TL().taskDone=t.checked;return render()}if(t.dataset.rs){const v=secs().filter(x=>x!==t.dataset.rs);if(t.checked)v.push(t.dataset.rs);setSecs(v);return}if(t.id==='rproj'){ui.pf=t.value;try{localStorage.setItem('gc_pf',ui.pf)}catch(x){}return render()}if(t.id==='fcm'){FC().month=t.value;return render()}if(t.id==='fch'){FC().hpd=Math.min(16,Math.max(1,num(t.value)||8));try{localStorage.setItem('gc_hpd',FC().hpd)}catch(x){}return render()}if(t.id==='swsun'){SCH().days=t.checked?7:6;render()}if(t.id==='swmg'){SCH().mgmt=t.checked;render()}});
$('main').addEventListener('input',e=>{const t=e.target;if(t.id==='q'){ui.q=t.value;const p=t.selectionStart;render();const n=$('q');n.focus();n.setSelectionRange(p,p)}if(t.id==='from'||t.id==='to'){ui[t.id]=t.value;render()}if(t.id==='rfrom'||t.id==='rto'){RP()[t.id==='rfrom'?'from':'to']=t.value}});
$('main').addEventListener('click',e=>{const a=e.target.closest('[data-pf]');if(a){ui.pf=a.dataset.pf;return}
 const th=e.target.closest('th[data-s]');if(th){const v=view();const cur=ui.sort[v];ui.sort[v]={k:th.dataset.s,d:cur&&cur.k===th.dataset.s?-cur.d:1};render();return}
 if(e.target.id==='rpdf')return downloadReport();if(e.target.id==='fcpdf')return downloadForecast();{const q=e.target.closest('[data-rq]');if(q){const v=RQUICK.find(x=>x[0]===q.dataset.rq)[2];setSecs(v||RSEC.map(x=>x[0]));return render()}}{const sc=SCH();if(e.target.id==='swprev'){sc.from=addDays(sc.from,-7);return render()}if(e.target.id==='swnext'){sc.from=addDays(sc.from,7);return render()}if(e.target.id==='swnow'){sc.from=monday(today());return render()}if(e.target.id==='swcopy')return copyWeek();const fb=e.target.closest('[data-fill]');if(fb)return fillRow(fb.dataset.fill)}const pr=e.target.closest('[data-preset]');if(pr){const p=PRESETS.find(x=>x[0]===pr.dataset.preset);const [f,t]=p[2](today());ui.rp={from:f,to:t};return render()}if(e.target.id==='add')return openForm(view());
 {const tb=e.target.closest('[data-k][data-id]');if(tb&&view()==='timeline')return openForm(tb.dataset.k,tb.dataset.id)}
 {const as=e.target.closest('[data-addstage]');if(as){const prev=rows('phases').filter(x=>x.project===as.dataset.addstage).sort((x,y)=>(y.end||y.start||'').localeCompare(x.end||x.start||''))[0];const p=D.projects.get(as.dataset.addstage)||{};return openForm('phases',null,{...S.phases.def(),project:as.dataset.addstage,start:prev?addDays(prev.end||prev.start,1):(p.start||today())})}}
 if(e.target.id==='addstage')return openForm('phases',null,{...S.phases.def(),project:ui.pf||'',start:today()});
 if(e.target.id==='addproj')return openForm('projects');
 {const T=TL();if(e.target.id==='tlprev'){T.from=monthStart(T.from,-Math.max(1,Math.floor(T.span/3)));return render()}if(e.target.id==='tlnext'){T.from=monthStart(T.from,Math.max(1,Math.floor(T.span/3)));return render()}if(e.target.id==='tlnow'){T.from=monthStart(today(),-1);return render()}}if(e.target.id==='tmove')return moveForm();{const ls=e.target.closest('[data-lst]');if(ls)return listForm(ls.dataset.lst)}if(e.target.id==='setpw')return pwForm();if(e.target.id==='setcf')return cfForm();if(e.target.id==='setzb')return zForm();if(e.target.id==='bulk')return bulkForm(view());if(e.target.id==='crew'){bulkForm('field');$('bday').value=today();return fillCrew()}if(e.target.id==='mst')return statusForm();if(e.target.id==='csv')return csv(view());
 const tr=e.target.closest('tr[data-id]');if(tr)openForm(tr.dataset.k||view(),tr.dataset.id)});
$('main').addEventListener('keydown',e=>{if(e.key==='Enter'){const tr=e.target.closest('tr[data-id]');if(tr)openForm(tr.dataset.k||view(),tr.dataset.id)}});
$('card').addEventListener('submit',save);
$('card').addEventListener('input',e=>{const t=e.target;if(ui.modal?.k==='txns'&&!ui.modal.bulk&&(t.id==='f_gross'||t.id==='f_vatrate')&&$('f_gross').value!==''){const {net,vat}=splitVat($('f_gross').value,$('f_vatrate').value||'18%');$('f_net').value=net.toFixed(2);$('f_vat').value=vat.toFixed(2)}calc()});
$('card').addEventListener('change',e=>{if(ui.modal?.k==='txns'&&!ui.modal.bulk&&e.target.id==='f_vatrate')$('card').dispatchEvent(new Event('input',{bubbles:true}))});
$('card').addEventListener('click',e=>{{const av=e.target.closest('[data-addvar]');if(av){const n=rows('variations').filter(v=>v.project===av.dataset.addvar).length+1;return openForm('variations',null,{...S.variations.def(),project:av.dataset.addvar,varno:'V'+String(n).padStart(2,'0')})}const vr=e.target.closest('[data-var]');if(vr){const rec=D.variations.get(vr.dataset.var)||{};return openForm('variations',vr.dataset.var,{...rec,type:rec.type||'Variation',approved:vOK(rec),billed:vBilled(rec)})}}if(e.target.id==='mst2'){e.preventDefault();return statusForm()}if(e.target.id==='cancel')closeForm();if(e.target.id==='del')del()});
$('dlg').addEventListener('click',e=>{if(e.target.id==='dlg')closeForm()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&ui.modal)closeForm()});

/* ---------- sign-in and sync ---------- */
/* Two passwords, set in Vercel: full access (owner and accounts) and staff.
   The server decides what each sees; staff never receive bookkeeping,
   budgets or euro amounts. */
const API='/api/office';
const ACCT_KEY='gcOffice.acct',CACHE_KEY='gcOffice.cache';
let acct=null;try{acct=JSON.parse(localStorage.getItem(ACCT_KEY))}catch(e){}
function newId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function setSync(st,msg){const e=$('sync');if(!e)return;e.className=st||'';e.querySelector('span').textContent=msg}
async function api(body){const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','X-Office-Key':acct.key},body:JSON.stringify(body)});if(!r.ok){const e=new Error('http '+r.status);e.status=r.status;try{e.reason=String((await r.json()).error||'')}catch(x){}throw e}return r.json()}
function cache(){try{const o={};for(const k of ALL())o[k]=[...D[k].entries()];localStorage.setItem(CACHE_KEY,JSON.stringify({role:acct.role,o}))}catch(e){}}
function fromCache(){try{const c=JSON.parse(localStorage.getItem(CACHE_KEY));if(c?.role!==acct.role)return;for(const k of ALL()){D[k]=new Map(c.o[k]||[]);loaded[k]=true}}catch(e){}}
let pulling=false;
// Sync: a full download on start (and every 30 minutes), otherwise a cheap
// check of the server's change stamps, then only the lists that changed.
let ver=null,fullAt=0;
async function getJ(u){const r=await fetch(u,{headers:{'X-Office-Key':acct.key}});if(!r.ok)throw Object.assign(new Error(),{status:r.status});return r.json()}
async function pull(force){if(!acct||pulling)return;pulling=true;setSync('busy','Syncing…');
 try{let want=null;
  if(!force&&ver&&Date.now()-fullAt<18e5){const v=await getJ(API+'?ver=1');
   if(v.role===acct.role){const k=new Set([...Object.keys(v.ver||{}),...Object.keys(ver)]);want=[...k].filter(c=>(v.ver||{})[c]!==ver[c]&&ALL().includes(c));
    if(!want.length){setSync('','Synced '+new Date().toLocaleTimeString('en-MT',{hour:'2-digit',minute:'2-digit'}));return}}}
  let j=await getJ(want?API+'?cols='+want.join(','):API);
  if(j.role!==acct.role){acct.role=j.role;try{localStorage.setItem(ACCT_KEY,JSON.stringify(acct))}catch(x){}for(const k of ALL())D[k]=new Map();if(want){want=null;j=await getJ(API)}}
  for(const k of want||ALL()){const m=new Map();for(const rec of j.data?.[k]||[]){const {id,...rest}=rec;m.set(id,rest)}D[k]=m;loaded[k]=true}
  ver=j.ver||{};if(!want)fullAt=Date.now();
  cache();setSync('','Synced '+new Date().toLocaleTimeString('en-MT',{hour:'2-digit',minute:'2-digit'}));if(!ui.modal)render();setTimeout(()=>twinFix().catch(()=>{}),50)}
 catch(e){if(e.status===401){try{localStorage.removeItem(ACCT_KEY);localStorage.removeItem(CACHE_KEY)}catch(x){}location.reload();return}setSync('err','Offline: showing saved copy')}
 finally{pulling=false}}
function setupForm(){document.body.innerHTML=`<div class="login"><form class="card" id="sf" novalidate><img src="./icons/logo-mark.png" alt=""><h3>Set up GC Projects Office</h3><p>Choose the two passwords. You'll only see this screen once.</p>
 <div class="grid"><label class="w">Full-access password (you and accounts: sees all the money)<input id="sfull" type="password" autocomplete="new-password" required></label>
 <label class="w">Staff password (everyone else: no money shown)<input id="sstaff" type="password" autocomplete="new-password" required></label></div>
 <p class="note">At least 8 characters each, and different from each other. Write them down somewhere safe.</p>
 <p class="err" id="lerr"></p><div class="acts"><button class="btn p" type="submit">Save passwords</button></div></form></div>`;
 $('sf').addEventListener('submit',async e=>{e.preventDefault();const full=$('sfull').value,staff=$('sstaff').value;
  if(full.length<8||staff.length<8){$('lerr').textContent='Each password needs at least 8 characters.';return}
  if(full===staff){$('lerr').textContent='The two passwords must be different.';return}
  try{const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({setup:{full,staff}})});if(!r.ok)throw 0;loginForm('Passwords saved. Now sign in with the full-access password.')}
  catch(x){$('lerr').textContent='Could not save. Check the database is connected in Vercel, then try again.'}})}
async function login(){try{const r=await fetch(API);if(r.status===503){const j=await r.json().catch(()=>({}));if(j.setup)return setupForm()}}catch(e){}loginForm()}
function loginForm(msg){document.body.innerHTML=`<div class="login"><form class="card" id="lf" novalidate><img src="./icons/logo-mark.png" alt=""><h3>GC Projects Office</h3><p>${msg?esc(msg):'Sign in with the office password you were given.'}</p>
 <div class="grid"><label class="w">Your name (shown on records you add)<input id="ln" autocomplete="name" required></label><label class="w">Password<input id="lp" type="password" autocomplete="current-password" required></label></div>
 <p class="err" id="lerr"></p><div class="acts"><button class="btn p" type="submit">Sign in</button></div></form></div>`;
 $('lf').addEventListener('submit',async e=>{e.preventDefault();const key=$('lp').value,name=$('ln').value.trim();
  if(!key||!name){$('lerr').textContent='Fill in your name and the password.';return}
  $('lerr').textContent='';
  try{const r=await fetch(API,{headers:{'X-Office-Key':key}});
   if(r.status===401){$('lerr').textContent='That password is not right.';return}
   if(r.status===503)return setupForm();
   if(!r.ok)throw 0;const j=await r.json();
   acct={key,name,role:j.role};try{localStorage.setItem(ACCT_KEY,JSON.stringify(acct))}catch(x){}location.reload()}
  catch(x){$('lerr').textContent='Could not reach the server. Check your internet connection.'}})}
let stDraft=null;
/* ---------- Settings (full access only) ---------- */
function settingsView(){const sts=statuses();
 const used=(L,v)=>{const [col,f,flt]=L[3];return rows(col).filter(r=>(!flt||flt(r))&&r[f]===v).length};
 return `<h1>Settings</h1><p class="sub">Lists, statuses, passwords and links to other apps. Only the full-access login sees this page.</p>
 <h2>Lists and categories</h2><p class="note">Add, rename, reorder or remove the choices that appear in the drop-downs. Renaming a choice also updates the entries that already use it. Removing one keeps old entries as they are.</p>
 <div class="scroll"><table><thead><tr><th>List</th><th>Choices</th><th></th></tr></thead><tbody>${LISTS.map(L=>{const it=LST(L[0]);return `<tr><td><b>${esc(L[1])}</b></td><td class="note">${esc(it.slice(0,6).join(', '))}${it.length>6?` and ${it.length-6} more`:''}</td><td><button class="btn" data-lst="${L[0]}">Edit</button></td></tr>`}).join('')}
 <tr><td><b>Project statuses</b></td><td class="note">${esc(sts.map(x=>x.name).join(', '))}</td><td><button class="btn" id="mst">Edit</button></td></tr></tbody></table></div>
 <h2>Passwords</h2><p class="note">The full-access password (you and accounts) and the staff password (everyone else).</p><div class="tools"><button class="btn" id="setpw">Change passwords</button></div>
 <h2>Links to other apps</h2><p class="note">Send Bookkeeping expenses to your other systems.</p><div class="tools"><button class="btn" id="setcf">Cashflow app</button><button class="btn" id="setzb">Zoho Books</button></div>`}
let lDraft=null;
function listForm(id){const L=LISTS.find(x=>x[0]===id);lDraft={id,items:LST(id).map(n=>({name:n,was:n}))};ui.modal={k:'lst'};drawList();$('dlg').classList.add('open')}
function drawList(){const L=LISTS.find(x=>x[0]===lDraft.id);const [col,f,flt]=L[3];const used=n=>n?rows(col).filter(r=>(!flt||flt(r))&&r[f]===n).length:0;
 $('card').innerHTML=`<h3>${esc(L[1])}</h3><p class="note">Type to rename. Renaming updates the entries that use it. Removing a choice keeps old entries as they are.</p>${L[4]?`<p class="note"><b>${esc(L[4])}</b></p>`:''}
 <div class="bars">${lDraft.items.map((x,i)=>`<div class="strow"><input data-li="${i}" value="${esc(x.name)}" aria-label="Choice ${i+1}"><span class="note">${used(x.was)?`used ${used(x.was)}×`:''}</span><button class="btn" type="button" data-lup="${i}" aria-label="Move up" ${i?'':'disabled'}>↑</button><button class="btn" type="button" data-lrm="${i}">Remove</button></div>`).join('')}</div>
 <div class="acts"><button class="btn" type="button" id="ladd">+ Add a choice</button><button class="btn" type="button" id="lreset">Back to the original list</button></div><p class="err" id="lerr2"></p>
 <div class="acts"><button class="btn p" type="button" id="lsave">Save</button><button class="btn" type="button" id="cancel">Cancel</button></div>`;
 const c=$('card');
 c.querySelectorAll('[data-li]').forEach(el=>el.addEventListener('input',()=>{lDraft.items[el.dataset.li].name=el.value}));
 c.querySelectorAll('[data-lup]').forEach(b=>b.onclick=()=>{const i=+b.dataset.lup;[lDraft.items[i-1],lDraft.items[i]]=[lDraft.items[i],lDraft.items[i-1]];drawList()});
 c.querySelectorAll('[data-lrm]').forEach(b=>b.onclick=()=>{lDraft.items.splice(+b.dataset.lrm,1);drawList()});
 $('ladd').onclick=()=>{lDraft.items.push({name:''});drawList();const ins=c.querySelectorAll('[data-li]');ins[ins.length-1].focus()};
 $('lreset').onclick=()=>{lDraft.items=L[2].map(n=>({name:n,was:LST(lDraft.id).includes(n)?n:undefined}));drawList()};
 $('lsave').onclick=saveList}
async function saveList(){const L=LISTS.find(x=>x[0]===lDraft.id);const [col,f,flt]=L[3];
 const items=lDraft.items.map(x=>({...x,name:x.name.trim()})).filter(x=>x.name);const names=items.map(x=>x.name.toLowerCase());
 if(!items.length){$('lerr2').textContent='Keep at least one choice.';return}
 if(new Set(names).size!==names.length){$('lerr2').textContent='Two choices have the same name.';return}
 const b=$('lsave');b.disabled=true;
 try{const ren=items.filter(x=>x.was&&x.was!==x.name);let n=0;
  for(const x of ren)for(const r of rows(col).filter(r=>(!flt||flt(r))&&r[f]===x.was)){const {_id,...rec}=r;const d={...rec,[f]:x.name,updated:new Date().toISOString(),updatedBy:acct.name};b.textContent=`Updating entries ${++n}…`;await api({col,id:_id,data:d});D[col].set(_id,d)}
  const cur=D.settings.get('lists')||{};const doc={items:{...(cur.items||{}),[lDraft.id]:items.map(x=>x.name)},updated:new Date().toISOString(),updatedBy:acct.name};
  await api({col:'settings',id:'lists',data:doc});D.settings.set('lists',doc);cache();toast((n?`Saved. ${n} entr${n===1?'y':'ies'} updated`:'Saved')+(lDraft.id==='cost'&&(ren.length||items.some(x=>!x.was))?'. Check the Zoho Books account for new or renamed categories.':''));closeForm()}
 catch(e){b.disabled=false;b.textContent='Save';$('lerr2').textContent='Could not save. Try again.'}}
function statusForm(){stDraft=statuses().map(x=>({...x,was:x.name}));ui.modal={k:'st'};drawStatus();$('dlg').classList.add('open')}
function drawStatus(){const used=n=>rows('projects').filter(p=>p.status===n).length;
 $('card').innerHTML=`<h3>Project statuses</h3><p class="note">Add, rename, reorder or remove statuses. “Closed” statuses drop off the overview and the project pickers. Renaming updates every project that uses it.</p>
 <div class="bars" id="stl">${stDraft.map((x,i)=>`<div class="strow"><input data-i="${i}" data-f="name" value="${esc(x.name)}" aria-label="Status name"><select data-i="${i}" data-f="color" aria-label="Colour">${COLORS.map(([c,l])=>`<option value="${c}" ${c===(x.color||'')?'selected':''}>${l}</option>`).join('')}</select><label class="ck"><input type="checkbox" data-i="${i}" data-f="closed" ${x.closed?'checked':''}> Closed</label><button class="btn" type="button" data-up="${i}" aria-label="Move up" ${i?'':'disabled'}>↑</button><button class="btn" type="button" data-rm="${i}" ${used(x.was)?'disabled title="In use by a project"':''}>Remove</button></div>`).join('')}</div>
 <div class="acts"><button class="btn" type="button" id="stadd">Add status</button></div><p class="err" id="sterr"></p>
 <div class="acts"><button class="btn p" type="button" id="stsave">Save</button><button class="btn" type="button" id="cancel">Cancel</button></div>`;
 const c=$('card');
 c.querySelectorAll('[data-f]').forEach(el=>el.addEventListener(el.type==='checkbox'?'change':'input',()=>{const x=stDraft[el.dataset.i];x[el.dataset.f]=el.type==='checkbox'?(el.checked?1:0):el.value}));
 c.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{const i=+b.dataset.up;[stDraft[i-1],stDraft[i]]=[stDraft[i],stDraft[i-1]];drawStatus()});
 c.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{stDraft.splice(+b.dataset.rm,1);drawStatus()});
 $('stadd').onclick=()=>{stDraft.push({name:'',color:'b'});drawStatus();const ins=c.querySelectorAll('[data-f=name]');ins[ins.length-1].focus()};
 $('stsave').onclick=saveStatus}
async function saveStatus(){const items=stDraft.map(x=>({...x,name:x.name.trim()})).filter(x=>x.name);
 const names=items.map(x=>x.name.toLowerCase());if(!items.length){$('sterr').textContent='Keep at least one status.';return}
 if(new Set(names).size!==names.length){$('sterr').textContent='Two statuses have the same name.';return}
 $('stsave').disabled=true;
 try{for(const x of items)if(x.was&&x.was!==x.name)for(const p of rows('projects').filter(p=>p.status===x.was)){const {_id,...rec}=p;const d={...rec,status:x.name,updated:new Date().toISOString(),updatedBy:acct.name};await api({col:'projects',id:_id,data:d});D.projects.set(_id,d)}
  const clean=items.map(({was,...x})=>x);const doc={items:clean,updated:new Date().toISOString(),updatedBy:acct.name};
  await api({col:'settings',id:'projectStatus',data:doc});D.settings.set('projectStatus',doc);cache();toast('Statuses saved');closeForm()}
 catch(e){$('stsave').disabled=false;$('sterr').textContent='Could not save. Try again.'}}
function pwForm(){ui.modal={k:'pw'};$('card').innerHTML=`<h3>Change passwords</h3><form id="pwf" novalidate><div class="grid"><label class="w">New full-access password<input id="nfull" type="password" autocomplete="new-password"></label><label class="w">New staff password<input id="nstaff" type="password" autocomplete="new-password"></label></div>
 <p class="note">Everyone will need to sign in again with the new password. At least 8 characters each, and different.</p><p class="err" id="perr"></p>
 <div class="acts"><button class="btn p" type="submit">Change both</button><button class="btn" type="button" id="cancel">Cancel</button></div></form>`;$('dlg').classList.add('open');
 $('pwf').addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const full=$('nfull').value,staff=$('nstaff').value;
  if(full.length<8||staff.length<8||full===staff){$('perr').textContent='Two different passwords of at least 8 characters.';return}
  try{await api({passwords:{full,staff}});acct.key=full;try{localStorage.setItem(ACCT_KEY,JSON.stringify(acct))}catch(x){}toast('Passwords changed');closeForm()}
  catch(x){$('perr').textContent=x.status===409?'These passwords are set in Vercel, so change them there.':'Could not change them. Try again.'}})}
/* What to tell the person after a save, given what happened to the Cashflow and Zoho Books copies. */
function linkMsg(sv,doc,id){const base=id?'Saved':'Added';if(doc?.kind!=='Expense')return base;const z=sv?.zoho?.state,bad=[];
 if(sv?.cashflow==='failed')bad.push('it did not reach Cashflow (use Cashflow → Send all expenses)');
 if(z==='failed')bad.push('Zoho Books refused it'+(sv.zoho.why?': '+sv.zoho.why:''));
 if(z==='setup')bad.push('it was not sent to Zoho Books: choose an account for '+sv.zoho.why+' under Zoho Books');
 if(z==='supplier')bad.push('it was not sent to Zoho Books: an unpaid expense needs a supplier');
 if(bad.length)return base+' here, but '+bad.join('; and ')+'.';
 const to=[sv?.cashflow==='sent'&&'Cashflow',z==='sent'&&'Zoho Books'].filter(Boolean);return to.length?base+' and sent to '+to.join(' and '):base}
/* Zoho Books link: expenses also go to Zoho Books (paid = Expense, unpaid = Bill). Revenue is not sent. */
const zApi=o=>api({zoho:o});
async function zForm(){ui.modal={k:'zb'};$('card').innerHTML='<h3>Zoho Books link</h3><p class="note">Checking…</p><div class="acts"><button class="btn" type="button" id="cancel">Close</button></div>';$('dlg').classList.add('open');
 let s;try{s=await zApi({action:'status'})}catch(x){$('card').innerHTML=`<h3>Zoho Books link</h3><p class="err">${x.status===422?'Zoho Books no longer accepts the saved sign-in. Disconnect and connect again.':'Could not check the link. Check your internet connection and try again.'}</p><div class="acts">${x.status===422?'<button class="btn sp" type="button" id="zoff">Disconnect</button>':''}<button class="btn" type="button" id="cancel">Close</button></div>`;zOff();return}
 if(ui.modal?.k!=='zb')return;
 if(!s.linked){$('card').innerHTML=`<h3>Zoho Books link</h3><p class="note"><b>Not connected.</b> Do this once, signed in to Zoho as the owner of the books:</p>
  <ol class="note"><li>Open <b>api-console.zoho.eu</b> (or .com if your Zoho is not in Europe), choose <b>Self Client</b> and create it.</li><li>Copy the <b>Client ID</b> and <b>Client Secret</b> into the boxes below.</li><li>On <b>Generate Code</b>, paste the scope below, set the time to 10 minutes, press Create, and copy the code into the last box.</li></ol>
  <form id="zf" novalidate><div class="grid"><label class="w">Scope to paste into Zoho<input id="zsc" readonly value="${esc(s.scope)}" onclick="this.select()"></label><label>Zoho region<select id="zdc"><option value="eu">Europe (.eu)</option><option value="com">United States (.com)</option><option value="in">India (.in)</option><option value="com.au">Australia (.com.au)</option></select></label><label>Client ID<input id="zid" autocomplete="off"></label><label>Client Secret<input id="zse" type="password" autocomplete="off"></label><label>Code<input id="zco" type="password" autocomplete="off"></label></div>
  <p class="err" id="zerr"></p><div class="acts"><button class="btn p" type="submit">Connect</button><button class="btn" type="button" id="cancel">Close</button></div></form>`;
  $('zf').addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const o={action:'connect',dc:$('zdc').value,clientId:$('zid').value.trim(),clientSecret:$('zse').value.trim(),code:$('zco').value.trim()};
   if(!o.clientId||!o.clientSecret||!o.code){$('zerr').textContent='Fill in all three boxes.';return}const b=e.target.querySelector('[type=submit]');b.disabled=true;
   try{await zApi(o);toast('Zoho Books connected');zForm()}catch(x){b.disabled=false;$('zerr').textContent=x.status===422?zWhy(x.reason):x.status===502?'Signed in to Zoho, but Zoho Books then answered: '+(x.reason||'no reason given')+'. Generate a new code and try again.':'Could not connect. Try again.'}});return}
 if(s.orgs){$('card').innerHTML=`<h3>Zoho Books link</h3><p class="note">Which set of books should expenses go to?</p><div class="grid"><label class="w">Organisation<select id="zorg">${s.orgs.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label></div><p class="err" id="zerr"></p><div class="acts"><button class="btn p" type="button" id="zorgb">Use this one</button><button class="btn sp" type="button" id="zoff">Disconnect</button><button class="btn" type="button" id="cancel">Close</button></div>`;
  $('zorgb').onclick=async()=>{try{await zApi({action:'org',org:$('zorg').value});zForm()}catch(x){$('zerr').textContent='Could not save. Try again.'}};zOff();return}
 const EXP=['expense','cost_of_goods_sold','other_expense'],PAY=['bank','cash','credit_card'];
 const exp=s.accounts.filter(a=>EXP.includes(a.type)),pay=s.accounts.filter(a=>PAY.includes(a.type));
 const opts=(list,cur)=>'<option value="">Choose…</option>'+(list.length?list:s.accounts).map(a=>`<option value="${esc(a.id)}"${a.id===cur?' selected':''}>${esc(a.name)}</option>`).join('');
 const missing=LST('cost').filter(c=>!s.map[c]).length+(s.paidThrough?0:1);
 $('card').innerHTML=`<h3>Zoho Books link</h3><p class="note"><b>Connected to ${esc(s.orgName||'Zoho Books')}.</b> Paid expenses go in as an Expense, unpaid ones as a Bill from the supplier, with the invoice or receipt number as the reference. Revenue is not sent. ${missing?'<b>Choose the accounts below first:</b> an expense is only sent once its category has an account.':''}</p>
  <div class="grid"><label class="w">Paid from (bank or cash account)<select id="zpay">${opts(pay,s.paidThrough)}</select></label>${LST('cost').map((c,i)=>`<label>${esc(c)}<select data-zc="${i}">${opts(exp,s.map[c]||'')}</select></label>`).join('')}</div>
  <p class="note">VAT is matched to a Zoho tax by its rate (${s.taxes.filter(t=>t.pct>0).map(t=>esc(t.pct+'%')).join(', ')||'none set up in Zoho Books'}). If no rate matches, the full amount is sent with a note for the accountant.</p>
  <p class="err" id="zerr"></p><div class="acts"><button class="btn p" type="button" id="zsave">Save accounts</button><button class="btn" type="button" id="zall">Send unsent expenses</button><button class="btn sp" type="button" id="zoff">Disconnect</button><button class="btn" type="button" id="cancel">Close</button></div>`;$('card').classList.add('wide');
 $('zsave').onclick=async()=>{const map={};document.querySelectorAll('[data-zc]').forEach(el=>{if(el.value)map[LST('cost')[+el.dataset.zc]]=el.value});
  try{await zApi({action:'map',map,paidThrough:$('zpay').value});toast('Zoho Books accounts saved');zForm()}catch(x){$('zerr').textContent='Could not save. Try again.'}};
 $('zall').onclick=async()=>{const b=$('zall');b.disabled=true;$('zerr').textContent='';let n=0,last=null;
  try{do{last=await zApi({action:'backfill'});n+=last.sent}while(last.left>0&&last.sent>0);const p=last.problems||[];
   $('zerr').textContent=p.length?`${p.length} could not be sent: ${p.slice(0,3).map(x=>x.state==='setup'?'no account chosen for '+x.why:x.state==='supplier'?'an unpaid expense has no supplier':x.why||'refused').join('; ')}.`:'';toast(`${n} expense${n===1?'':'s'} sent to Zoho Books`)}
  catch(x){$('zerr').textContent='Stopped: could not reach Zoho Books. '+n+' sent so far.'}b.disabled=false};zOff()}
// Zoho's own reason for refusing the sign-in, in plain words.
function zWhy(r){const m={invalid_code:'Zoho says the code is not valid. It works once and runs out after the time you chose, and it only works in the region it was made in. Generate a new code (set 10 minutes) and check the region matches the console address you used (.eu or .com).',
 invalid_client:'Zoho does not recognise that Client ID in this region. Copy it again from the Client Secret tab, and check the region matches the console address (.eu or .com).',
 invalid_client_secret:'Zoho says the Client Secret is wrong. Copy it again from the Client Secret tab.',
 access_denied:'Zoho refused access for this account. Sign in to Zoho as the owner or an admin of the books and generate a new code.'};
 return m[r]||'Zoho did not accept those details'+(r?' (it answered: '+r+')':'')+'. Generate a new code and try again, and check the region.'}
function zOff(){const off=$('zoff');if(off)off.onclick=async()=>{if(!confirm('Stop sending expenses to Zoho Books? Entries already there stay there.'))return;try{await zApi({action:'disconnect'});toast('Zoho Books disconnected');zForm()}catch(x){toast('Could not disconnect. Try again.')}}}
/* Cashflow link: expenses saved in Bookkeeping are sent on to the Cashflow app. Revenue is not. */
async function cfForm(){ui.modal={k:'cf'};let linked=null;try{linked=(await api({cashflowStatus:true})).linked}catch(x){}
 $('card').innerHTML=`<h3>Cashflow link</h3><p class="note">${linked===null?'Could not check the link. Check your internet connection.':linked?'<b>Connected.</b> Every expense saved in Bookkeeping goes to the Cashflow app by itself: paid ones as money out, unpaid ones as payables due. Revenue is not sent; enter it in Cashflow by hand.':'<b>Not connected.</b> In the Cashflow app open Settings, find Claude connector, press Copy link, and paste it here.'}</p>
 <form id="cff" novalidate><div class="grid"><label class="w">Cashflow connector address<input id="cfa" type="password" autocomplete="off" placeholder="https://…/api/cashflow-mcp/…"></label></div>
 <p class="err" id="cferr"></p><div class="acts"><button class="btn p" type="submit">${linked?'Replace link':'Connect'}</button>${linked?'<button class="btn" type="button" id="cfall">Send all expenses</button><button class="btn sp" type="button" id="cfoff">Disconnect</button>':''}<button class="btn" type="button" id="cancel">Close</button></div></form>`;$('dlg').classList.add('open');
 $('cff').addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const v=$('cfa').value.trim();if(!v){$('cferr').textContent='Paste the address first.';return}
  try{await api({cashflowLink:v});toast('Cashflow connected');cfForm()}catch(x){$('cferr').textContent=x.status===400?'That does not look like a Cashflow connector address.':x.status===422?'Cashflow did not recognise that address. Copy it again from the Cashflow app.':'Could not connect. Try again.'}});
 const all=$('cfall');if(all)all.onclick=async()=>{all.disabled=true;$('cferr').textContent='';try{const r=await api({cashflowResync:true});toast(`${r.count} expense${r.count===1?'':'s'} sent to Cashflow`)}catch(x){$('cferr').textContent='Could not send them. Try again.'}all.disabled=false};
 const off=$('cfoff');if(off)off.onclick=async()=>{if(!confirm('Stop sending expenses to Cashflow? Ones already sent stay there.'))return;try{await api({cashflowLink:''});toast('Cashflow disconnected');cfForm()}catch(x){$('cferr').textContent='Could not disconnect. Try again.'}}}
function signOut(){if(!confirm('Sign out on this device?'))return;try{localStorage.removeItem(ACCT_KEY);localStorage.removeItem(CACHE_KEY)}catch(e){}location.reload()}

if(!acct?.key){login()}else{
 $('who').textContent=acct.name+(FULL()?' · full access':'');$('out').addEventListener('click',signOut);
 fromCache();render();pull();
 setInterval(()=>{if(document.visibilityState==='visible')pull()},30000);
 addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull()});
}
/* Refresh button: fetches the newest app files and data without closing the app.
   It also lights up by itself when a new version has been released. */
{const rb=$('rld')||document.createElement('button');let reg=null;const ready=()=>{rb.classList.add('new');rb.innerHTML='⟳<span class="rt"> New version: refresh</span>'};
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(r=>{reg=r;if(r.waiting)ready();r.addEventListener('updatefound',()=>{const w=r.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)ready()})});setInterval(()=>r.update().catch(()=>{}),15*60e3)}).catch(()=>{});
 rb.addEventListener('click',async()=>{if(ui.modal&&!confirm('Close the open form and refresh? Anything not saved will be lost.'))return;rb.disabled=true;rb.innerHTML='⟳<span class="rt"> Refreshing…</span>';
  try{if(reg)await Promise.race([reg.update(),new Promise(r=>setTimeout(r,4000))])}catch(x){}
  try{const ks=await caches.keys();await Promise.all(ks.map(k=>caches.open(k).then(c=>Promise.all(['./','./index.html','./app.js','./styles.css'].map(u=>c.delete(u))))))}catch(x){}
  location.reload()})}

}
