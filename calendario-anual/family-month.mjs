export function renderMonth(host,events,now=new Date()){
 const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const [y,m]=today.split('-').map(Number);let offset=0;
 const matches=(e,d)=>e.dates?.length?e.dates.includes(d):e.start<=d&&d<=(e.end||e.start);
 const next=events.flatMap(e=>(e.dates?.length?e.dates:[matches(e,today)?today:e.start]).filter(d=>d>=today).map(d=>({d,title:e.title}))).sort((a,b)=>a.d.localeCompare(b.d))[0];
 function draw(){
  const first=new Date(Date.UTC(y,m-1+offset,1)),last=new Date(Date.UTC(y,m+offset,0));
  const head=el('header'),grid=el('div'),info=el('aside');grid.className='mc-month-grid';info.setAttribute('aria-live','polite');
  head.append(el('h3',first.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})));
  for(const [step,name,symbol] of [[-1,'Mês anterior','‹'],[1,'Próximo mês','›']]){
   const b=el('button',symbol);b.type='button';b.setAttribute('aria-label',name);b.onclick=()=>{offset+=step;draw();host.querySelector('[aria-label="'+name+'"]').focus();};head.append(b);}
  for(const label of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'])grid.append(el('small',label));
  for(let i=0;i<first.getUTCDay();i++)grid.append(el('span'));
  function show(label,lines){info.replaceChildren(el('strong',label));for(const line of lines)info.append(el('div',line));}
  show(next?'Fique atento':'Agenda da turma',[next?next.d.split('-').reverse().join('/')+' · '+next.title:'Nenhum evento futuro publicado.']);
  for(let i=1;i<=last.getUTCDate();i++){
   const d=first.toISOString().slice(0,8)+String(i).padStart(2,'0'),items=events.filter(e=>matches(e,d)),b=el('button',String(i));
   b.type='button';b.dataset.event=String(!!items.length);b.setAttribute('aria-label',d.split('-').reverse().join('/')+' · '+items.length+' evento(s)');
   if(d===today)b.setAttribute('aria-current','date');
   b.onclick=()=>{for(const cell of grid.querySelectorAll('button'))cell.removeAttribute('aria-pressed');b.setAttribute('aria-pressed','true');show(d.split('-').reverse().join('/'),items.length?items.map(e=>e.title):['Nenhum evento publicado neste dia.']);};grid.append(b);
  }
  host.replaceChildren(head,grid,info);
 }
 draw();
}