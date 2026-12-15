import {projectPlan} from './cora-planning-2027.mjs';

const original={
 'EV-001':['Planejamento e retorno da equipe','2027-01-04','2027-01-08'],
 'EV-002':['Organização das salas e elaboração de provas','2027-01-11','2027-01-15'],
 'EV-003':['Formação com a equipe / Del Passeio','2027-01-12','2027-01-12'],
 'EV-004':['Reunião adaptação Cora, 18h30','2027-01-13','2027-01-13'],
 'EV-005':['Adaptação Cora','2027-01-18','2027-01-29'],
 'EV-006':['Início das aulas e nivelamento','2027-01-19','2027-01-26'],
 'EV-007':['Início do uso dos livros','2027-01-25','2027-01-25'],
 'EV-008':['Bye bye férias / fim da adaptação','2027-01-29','2027-01-29']
};
// Datas visíveis no calendário de janeiro fornecido pela Coordenação.
// Os títulos truncados no PDF permanecem genéricos quando o complemento não é legível.
const replacement=[
 ['EV-001','Retorno às atividades escolares','2027-01-04','2027-01-04','formacao'],
 ['EV-001A','Elaboração de provas','2027-01-05','2027-01-06','formacao'],
 ['EV-001B','Formação Escola e reunião','2027-01-08','2027-01-08','formacao'],
 ['EV-002','Organização e decoração das salas','2027-01-11','2027-01-12','formacao'],
 ['EV-003','Formação com a equipe / Del Passeio','2027-01-14','2027-01-14','formacao'],
 ['EV-004','Reunião de adaptação Cora, 18h30','2027-01-11','2027-01-11','evento'],
 ['EV-005','Início do período de adaptação','2027-01-13','2027-01-13','evento'],
 ['EV-006','Início das aulas de 2027','2027-01-19','2027-01-19','evento'],
 ['EV-006A','Início da semana de nivelamento','2027-01-20','2027-01-20','evento'],
 ['EV-006B','Fim da semana de adaptação','2027-01-22','2027-01-22','evento'],
 ['EV-006C','Término da semana de nivelamento','2027-01-26','2027-01-26','evento'],
 ['EV-007','Início do uso dos livros','2027-01-27','2027-01-27','evento'],
 ['EV-008','Bye Bye Férias — fim da adaptação','2027-01-29','2027-01-29','evento']
];
const ids=new Set(replacement.map(r=>r[0]));
export function alignJanuaryPlan(plan){
 if(!plan||Number(plan.ano)!==2027||!Array.isArray(plan.eventos))return null;
 const rows=new Map(plan.eventos.map(e=>[e.id,e]));
 const matchesNew=replacement.every(([id,title,start,end,category])=>{
  const e=rows.get(id);return e&&e.titulo===title&&e.inicio===start&&e.fim===end&&e.categoria===category;
 });
 if(matchesNew)return plan;
 // Uma edição posterior da Gestão exige conferência antes de substituir a base.
 if(!Object.entries(original).every(([id,[title,start,end]])=>{
  const e=rows.get(id);return e&&e.titulo===title&&e.inicio===start&&e.fim===end&&
   e.status==='registrado'&&e.categoria===(['EV-001','EV-002','EV-003'].includes(id)?'formacao':'evento')&&
   !e.observacao&&!e.dias_explicitos?.length;
 })||replacement.some(([id])=>!Object.hasOwn(original,id)&&rows.has(id)))return null;
 const updated=replacement.map(([id,titulo,inicio,fim,categoria])=>({
  ...(rows.get(id)||{etapa:null,impacto_aulas:'a_validar',observacao:''}),
  id,titulo,inicio,fim,categoria,dias_explicitos:null,status:'registrado',
  observacao:id==='EV-005'?'Infantil I ao III.':id==='EV-003'?'Auditório do Del Passeio.':(rows.get(id)?.observacao||'')
 }));
 return {...plan,eventos:[...plan.eventos.filter(e=>!ids.has(e.id)),...updated]};
}
export function alignJanuaryPublication(state){
 const nextPlan=alignJanuaryPlan(state?.planning2027);
 if(!nextPlan||nextPlan===state.planning2027)return null;
 const oldRows=state.planning2027.eventos.filter(e=>Object.hasOwn(original,e.id));
 const oldProjection=projectPlan({...state.planning2027,etapas:[],eventos:oldRows});
 const expected=new Map(oldProjection.map(e=>[e.id,e]));
 const events=Array.isArray(state.events)?state.events:[];
 // Preserve alterações feitas diretamente na agenda publicada.
 const published=new Map(events.map(e=>[e.id,e]));
 if([...expected].some(([id,e])=>{
  const current=published.get(id);
  return !current||['date','title','type','notes','audience','time','place','mode','meet','duration'].some(field=>
   String(current[field]||'')!==String(e[field]||''));
 }))return null;
 const newRows=nextPlan.eventos.filter(e=>ids.has(e.id));
 const projected=projectPlan({...nextPlan,etapas:[],eventos:newRows});
 const newIds=new Set(projected.map(e=>e.id));
 if(events.some(e=>newIds.has(e.id)&&!expected.has(e.id)))return null;
 return {...state,planning2027:nextPlan,events:[
  ...events.filter(e=>!expected.has(e.id)),...projected
 ].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))};
}
