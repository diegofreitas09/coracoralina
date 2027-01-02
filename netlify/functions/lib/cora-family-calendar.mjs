const plain=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[º°ª]/g,'').trim();

function gradesIn(text){
 const grades=new Set();
 const pattern=/\b((?:[1-9]\s*(?:ano|serie)?\s*(?:ao|ate|a|e|,|\/|-)\s*)*[1-9])\s*(anos?|series?)\b/g;
 for(const match of text.matchAll(pattern)){
  const numbers=match[1].match(/\d/g).map(Number);
  const offset=match[2].startsWith('serie')?9:0;
  for(const n of numbers)grades.add(n+offset);
  if(/\b(?:ao|ate|a)\b|-/.test(match[1]))for(let n=numbers[0];n<=numbers.at(-1);n++)grades.add(n+offset);
 }
 return grades;
}

function relevant(title,category,audience,grade){
 const t=plain(title), a=plain(audience), c=plain(category);
 const context=t+' '+a;
 if(/bye[\s-]*bye|adaptacao|educacao infantil|infantil|bercario|maternal|fundamental\s*(?:i\b|1\b)|anos iniciais|reuniao (?:da equipe|pedagogica)|formacao docente/.test(context))return false;
 for(const field of [a,t]){
  const grades=gradesIn(field);
  if(grades.size&&!grades.has(grade))return false;
  if(!grades.size){
   const ef=/fundamental|anos finais|\bef\s*(?:ii|2)\b/.test(field), em=/ensino medio|\bem\b(?=\s*$)/.test(field);
   if((ef||em)&&!(ef&&grade<=9||em&&grade>9))return false;
  }
 }
 if(a&&!gradesIn(a).size&&!/^(todos|escola|alunos|familias|comunidade escolar|ensino medio|ensino fundamental(?: ii| 2)?|fundamental ii|anos finais|ef ii|em)$/.test(a))return false;
 if(/\bsaen\b|\benem\b|\bsimulado\b|\bsimulados\b/.test(t+' '+c)||['us','sae_digital'].includes(c)){
  if(/\bsaen\b|\benem\b/.test(t)||['us','enem'].includes(c))return grade===12;
  return /\bsae\b/.test(t)||c==='sae_digital'||grade===12;
 }
 return /expocora|feira cultural/.test(t)||['ap2','ad','revisao','recomposicao','feriado','ferias'].includes(c)||
 /feriado|recesso|avaliacao|avaliacoes|sondagem/.test(c)||
 /\b(?:inicio|retorno|volta)\s+(?:das?\s+|as?\s+|de\s+)?aulas\b|inicio do ano letivo|\b(?:inicio|fim|termino|encerramento)\b.*\betapa\b|\b(?:ap2?|ad|avaliacoes|avaliacao)\b/.test(t)||
 (gradesIn(a).size>0||gradesIn(t).size>0);
}

// Retorna apenas informações destinadas à consulta do estudante.
export function familyCalendar(data,year,className){
 const [grade]=gradesIn(plain(className));
 if(!(grade>=6&&grade<=12))return [];
 const items=[],seen=new Set();
 const add=(group,title,start,end,stage,dates=[],operation='')=>{
  if(!title||typeof start!=='string'||!start.startsWith(year+'-'))return;
  const key=[group,title,start,end].join('|');if(seen.has(key))return;seen.add(key);
  items.push({group,title,start,end:end||start,stage:stage||null,dates,operation});
 };
 const plan=data?.planning2027, stages=data?.stages||[];
 const allowed=new Set(['AP2','AD','US','ENEM','SAE_DIGITAL','recomposicao','revisao']);
 for(const e of plan?.eventos||[]){
  const confirmed=['registrado','definido_coordenacao','aprovado'].includes(e.status);
  const exam=['AP2','AD'].includes(e.categoria);
  if(!confirmed&&!(exam&&['intervalo_inferido','fim_pendente','fim_a_validar'].includes(e.status)))continue;
  if(Number(year)===2027&&Number(e.etapa)===3&&e.categoria==='AP2')continue;
  if(!relevant(e.titulo,e.categoria,e.audience,grade))continue;
  const group=/simulad|\bsaen?\b/i.test(e.titulo)||allowed.has(e.categoria)?'Avaliações':['feriado','ferias'].includes(e.categoria)?'Feriados e recessos':e.categoria==='evento'?'Eventos e datas comemorativas':'';
  if(group){
   const name=exam?(e.categoria==='AP2'?'Avaliação parcial bimestral (AP2)':'Avaliação diagnóstica (AD)'):e.titulo;
   const status=confirmed?'':e.status==='fim_pendente'?' — término a confirmar':' — período previsto';
   const section=/expocora|feira cultural/i.test(e.titulo)?'Feira cultural':/simulad|\bsaen?\b/i.test(e.titulo)?'Simulados':group;
   add(section,name+status,e.inicio,e.fim,e.etapa,e.dias_explicitos||[]);
  }
 }
 for(const e of data?.events||[]){
  if(e.needsReview||e.assessmentDelivery||/em revisão|a validar/i.test([e.status,e.title].join(' '))||String(e.id).startsWith('cora-plan27-'))continue;
  if(!relevant(e.title,e.type,e.audience,grade))continue;
  const group=/simulad|\bsaen?\b/i.test(e.title)?'Avaliações':/feriado|recesso/i.test(e.type)?'Feriados e recessos':/avaliação|simulado|sondagem/i.test(e.type)?'Avaliações':/evento|comemorativa/i.test(e.type)?'Eventos e datas comemorativas':'';
  if(Number(year)===2027&&/ap2|parciais|parcial/i.test(e.title)&&stages.some(s=>Number(s.number)===3&&s.start<=e.date&&e.date<=s.end))continue;
  if(group||relevant(e.title,'','',grade))add(/expocora|feira cultural/i.test(e.title)?'Feira cultural':/simulad|\bsaen?\b/i.test(e.title)?'Simulados':group||'Eventos e datas comemorativas',e.title,e.date,e.endDate,e.stageNumber||stages.find(s=>s.start<=e.date&&s.end>=e.date)?.number,[],({sem:'Sem aula',com:'Haverá aula',antecipado:'Antecipado para '+(e.holidayTransferredTo||'data a confirmar'),manter:'Programação mantida'})[e.holidayDecision]);
 }
 if(plan&&Number(year)===2027&&!items.some(e=>e.group==='Feira cultural')){
  // Janela proposta no planejamento anual (academic-2027-replan.js, FAIR).
  add('Feira cultural','ExpoCora — programação prevista','2027-09-11','2027-09-16',3,['2027-09-11','2027-09-13','2027-09-14','2027-09-15','2027-09-16'],'Abertura prevista em 11/09, exposições às famílias em 14 e 15/09 e encerramento em 16/09. Aguardando confirmação da escola.');
 }
 for(const stage of stages){
  add('Etapas','Início da '+stage.number+'ª etapa',stage.start,stage.start,stage.number);
  add('Etapas','Fim da '+stage.number+'ª etapa',stage.end,stage.end,stage.number);
 }
 return items.sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
}
