// Retorna apenas informações destinadas à consulta do estudante.
export function familyCalendar(data,year,className){
 const items=[],seen=new Set();
 const add=(group,title,start,end,stage,dates=[],operation='')=>{
  if(!title||typeof start!=='string'||!start.startsWith(year+'-'))return;
  const key=[group,title,start,end].join('|');if(seen.has(key))return;seen.add(key);
  items.push({group,title,start,end:end||start,stage:stage||null,dates,operation});
 };
 const plan=data?.planning2027, stages=data?.stages||[];
 const allowed=new Set(['AP2','AD','US','ENEM','SAE_DIGITAL','recomposicao','revisao']);
 for(const e of plan?.eventos||[]){
  if(!['registrado','definido_coordenacao','aprovado'].includes(e.status))continue;
  if(['US','ENEM'].includes(e.categoria)&&!/^3ª?\s*série/i.test(className))continue;
  const group=allowed.has(e.categoria)?'Avaliações':['feriado','ferias'].includes(e.categoria)?'Feriados e recessos':e.categoria==='evento'?'Eventos e datas comemorativas':'';
  if(group)add(group,e.titulo,e.inicio,e.fim,e.etapa,e.dias_explicitos||[]);
 }
 for(const e of data?.events||[]){
  if(e.needsReview||e.assessmentDelivery||/em revisão|a validar/i.test([e.status,e.title].join(' '))||String(e.id).startsWith('cora-plan27-'))continue;
  const audience=String(e.audience||'').trim().toLowerCase();
  if(audience&&!['todos','escola','alunos','famílias','comunidade escolar',className.toLowerCase()].includes(audience))continue;
  const group=/feriado|recesso/i.test(e.type)?'Feriados e recessos':/avaliação|simulado|sondagem/i.test(e.type)?'Avaliações':/evento|comemorativa/i.test(e.type)?'Eventos e datas comemorativas':'';
  if(group)add(group,e.title,e.date,e.endDate,e.stageNumber||stages.find(s=>s.start<=e.date&&s.end>=e.date)?.number,[],({sem:'Sem aula',com:'Haverá aula',antecipado:'Antecipado para '+(e.holidayTransferredTo||'data a confirmar'),manter:'Programação mantida'})[e.holidayDecision]);
 }
 return items.sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
}
