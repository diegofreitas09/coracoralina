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
 return ['ap2','ad','revisao','recomposicao','feriado','ferias'].includes(c)||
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
  if(!['registrado','definido_coordenacao','aprovado'].includes(e.status))continue;
  if(!relevant(e.titulo,e.categoria,e.audience,grade))continue;
  const group=/simulad|\bsaen?\b/i.test(e.titulo)||allowed.has(e.categoria)?'Avaliações':['feriado','ferias'].includes(e.categoria)?'Feriados e recessos':e.categoria==='evento'?'Eventos e datas comemorativas':'';
  if(group)add(group,e.titulo,e.inicio,e.fim,e.etapa,e.dias_explicitos||[]);
 }
 for(const e of data?.events||[]){
  if(e.needsReview||e.assessmentDelivery||/em revisão|a validar/i.test([e.status,e.title].join(' '))||String(e.id).startsWith('cora-plan27-'))continue;
  if(!relevant(e.title,e.type,e.audience,grade))continue;
  const group=/simulad|\bsaen?\b/i.test(e.title)?'Avaliações':/feriado|recesso/i.test(e.type)?'Feriados e recessos':/avaliação|simulado|sondagem/i.test(e.type)?'Avaliações':/evento|comemorativa/i.test(e.type)?'Eventos e datas comemorativas':'';
  if(group||relevant(e.title,'','',grade))add(group||'Eventos e datas comemorativas',e.title,e.date,e.endDate,e.stageNumber||stages.find(s=>s.start<=e.date&&s.end>=e.date)?.number,[],({sem:'Sem aula',com:'Haverá aula',antecipado:'Antecipado para '+(e.holidayTransferredTo||'data a confirmar'),manter:'Programação mantida'})[e.holidayDecision]);
 }
 for(const stage of stages){
  add('Etapas','Início da '+stage.number+'ª etapa',stage.start,stage.start,stage.number);
  add('Etapas','Fim da '+stage.number+'ª etapa',stage.end,stage.end,stage.number);
 }
 return items.sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
}
