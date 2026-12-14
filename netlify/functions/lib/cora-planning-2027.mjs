// Planejamento 2027: fonte estruturada, projeção de agenda e validação.
const CAT=['etapa','evento','feriado','ferias','formacao','revisao','AP2','AD','US','ENEM','SAE_DIGITAL','recomposicao','entrega'];
const STATUS=['registrado','definido_coordenacao','inferido','intervalo_inferido','sugerido','proposta_acordada','fim_pendente','fim_a_validar','a_validar','pendente','aprovado'];
const str=(v,n)=>String(v??'').trim().slice(0,n);
const valid=d=>/^2027-\d\d-\d\d$/.test(d||'')&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const date=d=>{if(!d)return null;if(!valid(d))throw Error('Data inválida no planejamento: '+d);return d};
const approved=s=>['registrado','definido_coordenacao','aprovado'].includes(s);
const label=d=>d?d.slice(8)+'/'+d.slice(5,7):'a definir';
export function normalizePlan(input){
 if(!input||Number(input.ano)!==2027||!Array.isArray(input.etapas)||input.etapas.length!==4||!Array.isArray(input.eventos)||input.eventos.length>500)throw Error('Planejamento 2027 inválido.');
 const etapas=[1,2,3,4].map(n=>{const s=input.etapas.find(x=>Number(x.etapa)===n);if(!s)throw Error('Etapa ausente: '+n);const inicio=date(s.inicio),fim=date(s.fim);if(inicio&&fim&&fim<inicio)throw Error('Fim anterior ao início na etapa '+n);return {etapa:n,inicio,fim,status_inicio:STATUS.includes(s.status_inicio)?s.status_inicio:'a_validar',status_fim:STATUS.includes(s.status_fim)?s.status_fim:'a_validar',fim_avaliacoes:date(s.fim_avaliacoes)}});
 for(let i=1;i<etapas.length;i++)if(etapas[i-1].fim&&etapas[i].inicio&&etapas[i-1].fim>=etapas[i].inicio)throw Error('Etapas sobrepostas.');
 const ids=new Set(),eventos=input.eventos.filter(e=>e.categoria!=='etapa').map(e=>{
  const id=str(e.id,80),titulo=str(e.titulo,160),categoria=str(e.categoria,24),inicio=date(e.inicio),fim=date(e.fim);
  if(!/^[a-zA-Z0-9_-]+$/.test(id)||ids.has(id)||!titulo||!CAT.includes(categoria))throw Error('Registro inválido ou duplicado: '+id);ids.add(id);
  if(fim&&(!inicio||fim<inicio))throw Error('Período inválido: '+titulo);
  const dias=Array.isArray(e.dias_explicitos)?[...new Set(e.dias_explicitos.map(date))].filter(Boolean).sort():null;
  if(dias?.some(d=>!inicio||d<inicio||d>(fim||inicio)))throw Error('Dia específico fora do período: '+titulo);
  if(['US','ENEM'].includes(categoria)&&inicio==='2027-05-14')throw Error('14/05 reservado à OBA.');
  return {id,titulo,categoria,inicio,fim,status:STATUS.includes(e.status)?e.status:'a_validar',etapa:[1,2,3,4].includes(Number(e.etapa))?Number(e.etapa):null,observacao:str(e.observacao,400),dias_explicitos:dias,impacto_aulas:categoria==='SAE_DIGITAL'?'nenhum':str(e.impacto_aulas,40)||'a_validar',deliveryTypes:str(e.deliveryTypes,160)};
 });
 return {ano:2027,instituicao:'Colégio Cora Coralina',versao:'2.1-planejamento',aviso:'As datas poderão ser ajustadas conforme orientação da Coordenação Pedagógica.',etapas,eventos};
}
export function stagesForPlan(plan){
 return plan.etapas.map(s=>({number:s.etapa,start:s.inicio||'',end:s.fim||''}));
}
export function projectPlan(plan){
 const rows=[...plan.eventos];
 for(const s of plan.etapas){
  if(s.inicio)rows.push({id:'ET-'+s.etapa+'-I',categoria:'etapa',titulo:'Início da '+s.etapa+'ª etapa',inicio:s.inicio,fim:s.inicio,status:s.status_inicio,etapa:s.etapa});
  if(s.fim)rows.push({id:'ET-'+s.etapa+'-F',categoria:'etapa',titulo:'Encerramento da '+s.etapa+'ª etapa',inicio:s.fim,fim:s.fim,status:s.status_fim,etapa:s.etapa});
 }
 const events=[];
 for(const e of rows){
  if(!e.inicio)continue;
  const dates=[];
  if(e.dias_explicitos?.length)dates.push(...e.dias_explicitos);
  else for(let d=new Date(e.inicio+'T12:00:00Z'),end=new Date((e.fim||e.inicio)+'T12:00:00Z');d<=end;d.setUTCDate(d.getUTCDate()+1)){
   const weekday=d.getUTCDay();
   if(['AP2','AD','revisao','recomposicao'].includes(e.categoria)&&[0,6].includes(weekday))continue;
   dates.push(d.toISOString().slice(0,10));
  }
  if(['US','ENEM'].includes(e.categoria)&&dates.includes('2027-05-14'))throw Error('14/05 reservado à OBA.');
  const pending=!approved(e.status);
  for(const day of dates){
   const delivery=e.categoria==='entrega'&&!pending&&e.etapa;
   const id=delivery?'cora-entrega-avaliacoes-2027-'+e.etapa:'cora-plan27-'+e.id+'-'+day;
   const type=e.categoria==='feriado'?'Feriado':e.categoria==='formacao'?'Formação':['AP2','AD','US','ENEM','SAE_DIGITAL','recomposicao','entrega'].includes(e.categoria)?'Avaliação':e.categoria==='revisao'?'Pedagógico':'Evento';
   const title=e.titulo+(e.etapa&&!e.titulo.includes('etapa')?' — '+e.etapa+'ª etapa':'')+(pending?' [a validar]':'');
   const mode=e.categoria==='SAE_DIGITAL'?'online':['US','ENEM','AP2','AD','recomposicao'].includes(e.categoria)?'presencial':'';
   const notes=[e.fim!==e.inicio?'Período: '+label(e.inicio)+' a '+label(e.fim)+'.':'',pending?'Data proposta ou pendente de validação.':'',e.observacao||'',e.categoria==='SAE_DIGITAL'?'Online em casa, sem impacto presencial.':['US','ENEM'].includes(e.categoria)?'3ª série do EM, turno da tarde.':''].filter(Boolean).join(' ');
   events.push({id,date:day,title,type,notes,audience:['US','ENEM'].includes(e.categoria)?'3ª série do Ensino Médio':'Professores',mode,...(delivery?{assessmentDelivery:true,stageNumber:e.etapa,deliveryTypes:e.deliveryTypes,leadDays:5}:{} )});
  }
 }
 if(events.length>4000)throw Error('Excesso de atividades no planejamento.');
 return events.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function mergePlanEvents(existing,plan){
 const generated=projectPlan(plan),norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s*\[a validar\]/g,'').trim();
 const key=e=>e.date+'|'+norm(e.title),keys=new Set(generated.map(key));
 const keep=(existing||[]).filter(e=>!/^cora-(plan27-|entrega-avaliacoes-2027-|periodo-avaliacao-2027-|simulado-sae-2027-)/.test(String(e.id||''))&&!keys.has(key(e)));
 const ids=new Set();return [...keep,...generated].filter(e=>{if(ids.has(e.id))return false;ids.add(e.id);return true;}).sort((a,b)=>a.date.localeCompare(b.date));
}
