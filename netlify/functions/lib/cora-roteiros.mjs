/* Roteiros Pedagógicos · acesso individual, atribuições e calendário de provas.
 * Registros privados no Netlify Blobs; o Google Sheets histórico é apenas referência 2026.
 * Não compartilhar fichas por link público nem publicar rascunhos automaticamente.
 */
import {getStore} from '@netlify/blobs';
import {queueGuideValidation} from './cora-google-sheets-mirror.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {listEmployees} from './cora-team-auth.mjs';
import {isDemoTeacher} from './cora-demo-account.mjs';
import {legacy2026,subjects2026,legacy2026Source} from './cora-roteiros-legacy-2026.mjs';
import {CANVA_ROTEIROS,CANVA_IMPORT_REPORT,CANVA_ROTEIROS_ORIGIN} from './cora-roteiros-canva-2026.mjs';
import {TEACHER_PLAN,planForRoster} from './cora-roteiros-professores-2026.mjs';
const store=()=>getStore({name:'cora-roteiros-institucionais-v1',consistency:'strong'});
const clean=(x,n=120)=>String(x??'').trim().slice(0,n);
const normalize=x=>clean(x,120).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toUpperCase();
const grades=['Infantil 1','Infantil 2','Infantil 3','Infantil 4','Infantil 5','1º ano','2º ano','3º ano','4º ano','5º ano',
 '6º ano','7º ano','8º ano','9º ano','1ª série','2ª série','3ª série'];
const lowerSubjects=['LÍNGUA PORTUGUESA','MATEMÁTICA','CIÊNCIAS','HISTÓRIA','GEOGRAFIA','INGLÊS','ARTE','EDUCAÇÃO FÍSICA','NATUREZA E SOCIEDADE'];
// Inclui áreas declaradas pela Gestão, mesmo que ainda não haja um roteiro Canva
// daquela área/etapa. Nenhum conteúdo é criado artificialmente.
const additionalSubjects=grade=>['8º ano','9º ano','1ª série','2ª série','3ª série'].includes(grade)
 ?['FILOSOFIA','SOCIOLOGIA']:[];
const canonicalSubject=x=>normalize(x)==='EDUACAO FISICA'?'EDUCAÇÃO FÍSICA':x;
const scienceSubjects=['FÍSICA','QUÍMICA','BIOLOGIA'];
const subjectsFor=grade=>{
 const split=['9º ano','1ª série','2ª série','3ª série'].includes(grade);
 const base=[...(subjects2026[grade]||lowerSubjects),...additionalSubjects(grade),...(split?scienceSubjects:[])].map(canonicalSubject);
 return [...new Set(base.filter(s=>split?s!=='CIÊNCIAS':!scienceSubjects.includes(s)))];
};
export const VACANCIES_2027=[
 ...['9º ano','1ª série','2ª série','3ª série'].map(grade=>({grade,subject:'FÍSICA'})),
 ...['1ª série','2ª série','3ª série'].map(grade=>({grade,subject:'INGLÊS'})),
 ...['8º ano','9º ano','1ª série','2ª série','3ª série'].map(grade=>({grade,subject:'GEOGRAFIA'}))
];
export function departedTeacherIds(people=[]){
 const names=[['MONICA'],['MARIANA'],['EMANUEL','THIAGO']];
 const teachers=people.filter(p=>['Professor','Coordenação'].includes(p.profile));
 return new Set(names.flatMap(parts=>{
  const matches=teachers.filter(p=>parts.every(part=>normalize(p.name).split(/[^A-Z]+/).includes(part)));
  return matches.length===1?[matches[0].id]:[];
 }));
}
const tests=['AP2','AD','AR','RECUPERAÇÃO','SONDAGEM','2ª CHAMADA','SIMULADO SAE','OUTRA'];
const error=(message,status=400)=>({error:message,status});
const isYear=x=>Number.isInteger(Number(x))&&Number(x)>=2026&&Number(x)<=2099?Number(x):null;
const validDate=(value,y)=>{const s=clean(value,10);if(!new RegExp('^'+y+'-[0-9]{2}-[0-9]{2}$').test(s))return false;
 const dt=new Date(s+'T12:00:00Z');return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===s;};
const gradeOf=x=>grades.find(y=>normalize(y)===normalize(x))||'';
const subjectOf=(g,x)=>subjectsFor(g).find(v=>normalize(v)===normalize(canonicalSubject(x)))||'';
const testOf=x=>tests.find(v=>normalize(v)===normalize(x))||'';
const assignmentsKey=(y,id)=>'assign/'+y+'/'+encodeURIComponent(String(id));
const docsKey=(y,id)=>'docs/'+y+'/'+encodeURIComponent(String(id));
const scheduleKey=y=>'schedule/'+y;
const teacherGradesKey=(y,id)=>'teacher-grades/'+y+'/'+encodeURIComponent(String(id));
const orderKey=(g,a)=>g+'|'+a;
function cleanOrder(g,days){if(!Array.isArray(days)||days.length<4||days.length>62)return null;const seen=new Set(),out=[];for(const day of days){if(!Array.isArray(day))return null;const row=[];for(const raw of day){const x=subjectOf(g,raw);if(!x||seen.has(x))return null;seen.add(x);row.push(x)}out.push(row)}return out}
const read=async(key,fallback)=>await store().get(key,{type:'json',consistency:'strong'})||fallback;
const write=async(key,data)=>store().setJSON(key,data);
const uid=x=>clean(x,160);
const idFor=({stage,assessment,grade,subject})=>[stage,normalize(assessment),normalize(grade),normalize(canonicalSubject(subject))].join('|');
const belongs=(assignments,x)=>assignments.some(a=>a.grade===x.grade&&normalize(canonicalSubject(a.subject))===normalize(canonicalSubject(x.subject)));
function historicalTemplates(year){
 const models=new Map(CANVA_ROTEIROS.map(t=>[idFor(t),{...t,sourceYear:2026}]));
 if(year>2026)for(const t of legacy2026){const key=idFor(t);if(!models.has(key)&&t.legacyText?.trim())models.set(key,{...t,rawText:t.legacyText,sourceYear:2026,sourceType:'planilha-historica',sourceStatus:'modelo-para-revisao'});}
 return [...models.values()];
}
async function teacherTemplates(year,member,assignments){
 const models=historicalTemplates(year).filter(t=>belongs(assignments,t));
 if(year>2026)for(const doc of (await docsOf(year-1,member.id)).filter(d=>belongs(assignments,d)&&['enviado','aprovado'].includes(d.status))){
  const index=models.findIndex(t=>idFor(t)===idFor(doc));
  const model={...doc,rawText:doc.sourceText||doc.blocks.map(b=>[b.book,b.unit,b.chapter,b.theme,b.pages].filter(Boolean).join(' — ')).join('\n'),sourceYear:year-1,sourceType:'ano-anterior'};
  if(index>=0)models[index]=model;else models.push(model);
 }
 return models;
}
const identity=member=>({id:member.id,email:member.email,name:member.name,profile:member.profile,status:member.status,segments:member.segments||[]});
const requiredSegment=grade=>grade.startsWith('Infantil')?'Educação Infantil':/^[1-5]º ano$/.test(grade)?'Ensino Fundamental I':
 /^[6-9]º ano$/.test(grade)?'Ensino Fundamental II':'Ensino Médio';
const permittedSegment=(teacher,grade)=>Array.isArray(teacher.segments)&&
 (teacher.segments.includes('Todos')||teacher.segments.includes(requiredSegment(grade)));
const roster=async()=>{const data=await listEmployees();return (data.members||[]).filter(m=>m.id&&m.email&&!isDemoTeacher(m)).map(identity);};
const effectiveAssignments=(rule,teacher)=>rule.assignments.map(normalizePair).filter(Boolean)
 .filter(pair=>permittedSegment(teacher,pair.grade)).filter((item,i,all)=>all.findIndex(v=>v.grade===item.grade&&v.subject===item.subject)===i);
// Complemento solicitado pela Gestão: aplicar uma única vez sem retirar vínculos existentes.
const assignmentSupplement=(saved,rule,items)=>{
 const subject=rule.person==='Júlia'?'ARTE':rule.person==='Mônica'?'FÍSICA':null;
 if(!subject||saved.supplementArtsPhysics2026)return null;
 const additions=items.filter(x=>x.subject===subject);
 if(!additions.length)return null;
 const merged=[...(saved.items||[])];
 for(const item of additions)if(!belongs(merged,item))merged.push(item);
 return {...saved,items:merged,supplementArtsPhysics2026:true};
};
async function bootstrapTeacherLinks(year,people){
 if(year!==2026)return [];
 const rows=planForRoster(people);
 return Promise.all(rows.map(async row=>{
  if(!row.teacher)return {person:row.person,linked:0,status:'pendente',reason:row.reason};
  const items=effectiveAssignments(row.rule,row.teacher),expected=row.rule.assignments.length;
  const key=assignmentsKey(year,row.teacher.id);
  let saved=await read(key,null);
  if(saved!==null){
   const supplemented=assignmentSupplement(saved,row.rule,items);
   if(supplemented){saved={...supplemented,updatedAt:new Date().toISOString()};await write(key,saved);}
  }
  if(saved!==null)return {person:row.person,teacher:row.teacher,linked:saved.items?.length||0,
    expected,status:'cadastro-existente',skipped:expected-items.length};
  if(!items.length)return {person:row.person,teacher:row.teacher,linked:0,expected,status:'segmento-nao-autorizado'};
  const now=new Date().toISOString();
  await write(key,{year,teacherId:row.teacher.id,items,source:'plano-da-gestao-2026',updatedAt:now});
  return {person:row.person,teacher:row.teacher,linked:items.length,expected,status:'vinculado-automaticamente',
    skipped:expected-items.length};
 }));
}
async function assignmentOf(year,id){const obj=await read(assignmentsKey(year,id),{items:[]});return Array.isArray(obj.items)?obj.items.map(a=>({...a,subject:canonicalSubject(a.subject)})):[]}
async function docsOf(year,id){const obj=await read(docsKey(year,id),{items:[]});return Array.isArray(obj.items)?obj.items:[]}
const normalizePair=pair=>{const grade=gradeOf(pair?.grade),subject=subjectOf(grade,pair?.subject);return grade&&subject?{grade,subject}:null};
const section=x=>({book:clean(x?.book,100),unit:clean(x?.unit,160),chapter:clean(x?.chapter,180),
 theme:clean(x?.theme,900),pages:clean(x?.pages,150)});
const cleanDoc=(source,old,member,year)=>{
 const stage=Number(source.stage),grade=gradeOf(source.grade),subject=subjectOf(grade,source.subject),
  assessment=testOf(source.assessment),blocks=Array.isArray(source.blocks)?source.blocks.slice(0,20).map(section):[];
 if(!grade||!subject||!assessment||!Number.isInteger(stage)||stage<1||stage>4)return null;
 if(!blocks.length&&!String(source.sourceText||'').trim())return null;
 const submitted=source.status==='enviado',complete=blocks.length>0&&blocks.every(b=>b.book&&b.unit&&b.chapter&&b.theme&&b.pages);
 const sourceText=clean(source.sourceText,9000),confirmed=source.confirmed===true;
 if(submitted&&!complete&&!(confirmed&&sourceText.length>=12))
  return {error:'Para enviar, complete os cinco campos ou revise e confirme o texto original do Canva.'};
 const now=new Date().toISOString();
 return {
  id:idFor({stage,grade,subject,assessment}),year,grade,subject,assessment,stage,blocks,
  instructions:clean(source.instructions,1800),sourceText,
  sourcePage:old?.sourcePage||Number(source.sourcePage)||null,
  sourceDesignId:old?.sourceDesignId||source.sourceDesignId||null,
  sourceYear:old?.sourceYear||source.sourceYear||null,sourceType:old?.sourceType||source.sourceType||null,
  reviewedSource:submitted&&confirmed,missingStructuredFields:!complete,
  status:submitted?'enviado':'rascunho',
  authorId:member.id,authorName:member.name,authorEmail:member.email,
  createdAt:old?.createdAt||now,updatedAt:now,reviewedAt:'',reviewedBy:'',
  revision:(Number(old?.revision)||0)+1
 };
};
function latestWithLegacy(data,year){
 const approved=new Map(),pending=new Map();
 for(const doc of data){
  const key=idFor(doc);
  if(doc.status==='aprovado')approved.set(key,doc);
  else if(doc.status==='enviado'&&!pending.has(key))pending.set(key,doc);
 }
 return {approved,pending};
}
export function composition({schedule=[],documents=[],year=2027,legacy=[],templates=[]}={}){
 const {approved,pending}=latestWithLegacy(documents,year);
 return schedule.map(row=>{
  const key=idFor(row),ready=approved.get(key),awaiting=pending.get(key),
   template=Number(year)===2026?templates.find(x=>idFor(x)===key):null,
   historical=Number(year)===2026?legacy.find(x=>idFor(x)===key):null;
  return {...row,roteiro:ready||awaiting||null,
   template:!ready&&!awaiting?template||null:null,
   legacy:!ready&&!awaiting&&!template?historical||null:null,
   condition:ready?'aprovado':awaiting?'aguardando-conferencia':template?'modelo-canva-pendente':historical?'referencia-2026':'sem-roteiro'};
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.grade.localeCompare(b.grade,'pt-BR')||(a.order||0)-(b.order||0));
}
async function fullDocuments(year,people){
 const result=await Promise.all(people.map(async p=>(await docsOf(year,p.id))));
 return result.flat();
}
function scheduleBundle(raw={items:[]}){
 const plans=[...(raw.plans||[])],items=(raw.items||[]).map(x=>({...x}));
 for(const row of items.filter(x=>!x.planId)){
  row.planId='legacy-'+idFor({...row,subject:''});
  let plan=plans.find(x=>x.id===row.planId);
  if(!plan){plan={id:row.planId,grade:row.grade,assessment:row.assessment,stage:row.stage,start:row.date,end:row.date};plans.push(plan);}
  if(row.date<plan.start)plan.start=row.date;if(row.date>plan.end)plan.end=row.date;
 }
 return {...raw,plans,items};
}
function cleanPlan(input,year){
 const grade=gradeOf(input?.grade),assessment=testOf(input?.assessment),stage=Number(input?.stage),start=clean(input?.start,10),end=clean(input?.end,10);
 if(!grade||!assessment||!Number.isInteger(stage)||stage<1||stage>4||!validDate(start,year)||!validDate(end,year)||end<start||(Date.parse(end)-Date.parse(start))/86400000>61)return null;
 if(!Array.isArray(input.items)||!input.items.length||input.items.length>200)return null;
 const items=[],seen=new Set();
 for(const row of input.items){
  const subject=subjectOf(grade,row.subject),date=clean(row.date,10),key=date+'|'+subject;
  if(!subject||!validDate(date,year)||date<start||date>end||seen.has(key))return null;
  seen.add(key);items.push({date,subject,grade,assessment,stage,order:items.length});
 }
 return {grade,assessment,stage,start,end,items};
}
// Revisão coletiva: versão congelada do material, respostas individuais e invalidação por alteração.
const teamReviewKey=(year,id)=>'team-review/'+year+'/'+encodeURIComponent(id);
const teamAckKey=(year,id,version,teacherId)=>'team-ack/'+year+'/'+encodeURIComponent(id)+'/'+encodeURIComponent(version)+'/'+encodeURIComponent(teacherId);
async function reviewContext(year,people,assignments,documents){
 const teachers=people.filter(p=>p.status!=='Desativado'&&['Professor','Coordenação'].includes(p.profile));
 const all=await Promise.all(teachers.map(async teacher=>({teacher,items:assignments?assignments.find(a=>a.teacher.id===teacher.id)?.items||[]:await assignmentOf(year,teacher.id),grades:(await read(teacherGradesKey(year,teacher.id),{})).grades||[]})));
 return {all,documents:documents||await fullDocuments(year,teachers)};
}
function reviewMaterial(plan,schedule,context){
 const items=schedule.filter(r=>r.planId===plan.id).sort((a,b)=>a.date.localeCompare(b.date)||(a.order||0)-(b.order||0));
 const recipients=context.all.filter(a=>a.grades.includes(plan.grade)||a.items.some(x=>x.grade===plan.grade)).map(a=>({id:a.teacher.id,name:a.teacher.name})).sort((a,b)=>a.id.localeCompare(b.id));
 const missing=[],revisions=[],rows=[];
 for(const row of items){
  const owners=context.all.filter(a=>belongs(a.items,row));
  const docs=owners.map(a=>context.documents.find(d=>d.authorId===a.teacher.id&&idFor(d)===idFor(row)));
  if(!owners.length||docs.some(d=>d?.status!=='aprovado'))missing.push(row.subject);
  revisions.push([row.date,row.subject,row.order||0,owners.map((a,i)=>[a.teacher.id,docs[i]?.id||'',docs[i]?.revision||0,docs[i]?.status||'']).sort((a,b)=>a[0].localeCompare(b[0]))]);
  const doc=docs.filter(d=>d?.status==='aprovado').at(-1);
  rows.push({grade:row.grade,stage:row.stage,assessment:row.assessment,date:row.date,subject:row.subject,order:row.order||0,condition:doc?'aprovado':'sem-roteiro',roteiro:doc?{sourceText:doc.sourceText||'',blocks:doc.blocks||[],instructions:doc.instructions||''}:null});
 }
 const meta={id:plan.id,grade:plan.grade,assessment:plan.assessment,stage:plan.stage,start:plan.start,end:plan.end};
 const fingerprint=createHash('sha256').update(JSON.stringify({meta,rows,revisions,recipients:recipients.map(a=>a.id)})).digest('hex');
 return {meta,rows,recipients,fingerprint,ready:!!items.length&&!!recipients.length&&!missing.length,missing};
}
async function reviewStatus(year,record,material,includeRows=false){
 if(!record)return null;
 const stale=!material.ready||record.fingerprint!==material.fingerprint;
 const responses=await Promise.all(record.recipients.map(async p=>{
  const response=await read(teamAckKey(year,record.plan.id,record.version,p.id),null);
  return {...p,status:response?.status||'pendente',at:response?.at||'',note:response?.note||''};
 }));
 const ready=!stale&&responses.length>0&&responses.every(p=>p.status==='ok');
 return {plan:record.plan,version:record.version,sentAt:record.sentAt,stale,ready,responses,...(includeRows?{rows:record.rows}:{})};
}
const segments={'Educação Infantil':grades.slice(0,5),'Ensino Fundamental I':grades.slice(5,10),'Ensino Fundamental II':grades.slice(10,14),'Ensino Médio':grades.slice(14)};
const supported={segments,grades,subjectsByGrade:Object.fromEntries(grades.map(g=>[g,subjectsFor(g)])),tests};
export async function roteiroAction({role,member,request,url}){
 const year=isYear(url.searchParams.get('year'));if(!year)return error('Ano letivo inválido.');
 const isManager=role==='gestao',demo=!isManager&&isDemoTeacher(member);
 if(!isManager&&!member)return error('Entre com uma conta individual da Equipe para acessar os roteiros.',403);
 const method=request.method;
 const currentRoster=year>=2027?await roster():null;
 const excluded=currentRoster?departedTeacherIds(currentRoster):new Set();
 const active=p=>p.status!=='Desativado'&&!excluded.has(p.id);
 if(year>=2027&&!isManager&&(!member||!active(member)))return error('Conta sem vínculo docente ativo para este ano letivo. Consulte a Gestão.',403);
 if(method==='GET'){
  const people=year>=2027?(isManager?currentRoster.filter(active):[]):await roster();
  const teacherLinks=await bootstrapTeacherLinks(year,people);
  const assignments=isManager
   ?(await Promise.all(people.map(async p=>({teacher:p,items:await assignmentOf(year,p.id)})))).filter(x=>x.items.length)
   :await assignmentOf(year,member.id);
  const documents=isManager?await fullDocuments(year,currentRoster||people):await docsOf(year,member.id);
  const vacancies=isManager&&year>=2027?VACANCIES_2027.filter(v=>!assignments.some(a=>belongs(a.items,v))):[];
  const templates=isManager?(year===2026?CANVA_ROTEIROS:[]):await teacherTemplates(year,member,assignments);
  const allSchedule=scheduleBundle(await read(scheduleKey(year),{items:[]}));
  const schedule=isManager?(allSchedule.items||[]):(allSchedule.items||[]).filter(item=>belongs(assignments,item));
  if(url.searchParams.get('mode')==='template'){
   const grade=gradeOf(url.searchParams.get('grade')),subject=subjectOf(grade,url.searchParams.get('subject')),
     stage=Number(url.searchParams.get('stage')),assessment=testOf(url.searchParams.get('assessment'));
   if(!isManager&&!belongs(assignments,{grade,subject}))return error('Disciplina não autorizada para sua conta.',403);
   const model=(isManager?historicalTemplates(year):templates).find(t=>idFor(t)===idFor({grade,subject,stage,assessment}));
   return {year,model:model||null,source:CANVA_ROTEIROS_ORIGIN};
  }
  if(url.searchParams.get('mode')==='legacy'){
   let matches=legacy2026.filter(x=>x.stage===Number(url.searchParams.get('stage'))&&x.assessment===testOf(url.searchParams.get('assessment'))&&
    x.grade===gradeOf(url.searchParams.get('grade'))&&x.subject===subjectOf(x.grade,url.searchParams.get('subject')));
   if(!isManager)matches=matches.filter(x=>belongs(assignments,x));
   return {year:2026,source:legacy2026Source,reference:matches.slice(0,3)};
  }
  if(url.searchParams.get('mode')==='catalog'){
   return {year,source:legacy2026Source,types:supported,
    legacyCounts:year===2026?legacy2026.length:0,canvaCount:templates.length,
    canvaReport:isManager&&year===2026?CANVA_IMPORT_REPORT:null,
    teacherLinks:isManager?teacherLinks:[],people:isManager?people:[],assignments,vacancies,selfConfirmed:!isManager&&(await read(assignmentsKey(year,member.id),{})).source==='autocadastro-professor'};
  }
  const teamReviews=[];
  const ownGrades=isManager?[]:(await read(teacherGradesKey(year,member.id),{})).grades||[];
  const relevantPlans=allSchedule.plans.filter(p=>isManager||ownGrades.includes(p.grade)||assignments.some(a=>a.grade===p.grade));
  const records=(await Promise.all(relevantPlans.map(async p=>({p,record:await read(teamReviewKey(year,p.id),null)})))).filter(x=>x.record&&(isManager||x.record.recipients.some(r=>r.id===member.id)));
  if(records.length){const ctx=await reviewContext(year,(currentRoster||await roster()).filter(active),isManager?assignments:undefined,isManager?documents:undefined);for(const {p,record} of records){const material=reviewMaterial(p,allSchedule.items,ctx);if(!isManager&&!material.recipients.some(r=>r.id===member.id))continue;const status=await reviewStatus(year,record,material,!isManager);if(isManager)teamReviews.push(status);else{const own=status.responses.find(r=>r.id===member.id);teamReviews.push({...status,responses:[own]});}}}
  return {teamReviews,demoAccount:demo,year,workspaceId:isManager?'gestao':member.id,selectedGrades:isManager?null:(await read(teacherGradesKey(year,member.id),{})).grades||null,orders:isManager?allSchedule.orders||{}:{},types:supported,vacancies,profileSegments:isManager?[]:(await read(assignmentsKey(year,member.id),{})).segments||member.segments||[],people:isManager?people:[],assignments,documents,schedule,plans:isManager?allSchedule.plans:[],scheduleRevision:allSchedule.updatedAt||'',
   templates:isManager?[]:templates,
   canvaReport:isManager&&year===2026?CANVA_IMPORT_REPORT:null,
   teacherLinks:isManager?teacherLinks:[],
   composite:composition({schedule,documents,year,templates,legacy:year===2026?legacy2026:[]}),
   legacySource:legacy2026Source,canvaSource:CANVA_ROTEIROS_ORIGIN,updatedAt:allSchedule.updatedAt||''};
 }
 if(method!=='POST'||request.headers.get('x-cora-request')!=='portal')return error('Operação não autorizada.',403);
 if(Number(request.headers.get('content-length')||0)>110000)return error('Dados excedem o limite do formulário.',413);
 let body;try{body=await request.json()}catch{return error('Dados inválidos.')};
 const operation=clean(body?.operation,40);
 if(operation==='applyTeacherPlan'){
  if(!isManager)return error('Somente a Gestão pode atualizar vínculos.',403);
  if(year!==2026)return error('Os vínculos históricos devem ser aplicados apenas ao ano letivo 2026.');
  const people=await roster(),result=planForRoster(people),preview=[];
  for(const row of result){
   if(!row.teacher){preview.push({person:row.person,status:'pendente',reason:row.reason});continue;}
   const items=effectiveAssignments(row.rule,row.teacher);
   if(!items.length){preview.push({person:row.person,status:'segmento-incompatível'});continue;}
   preview.push({person:row.person,teacherName:row.teacher.name,email:row.teacher.email,items,ignored:row.rule.assignments.length-items.length});
  }
  if(body.dryRun!==false)return {ok:true,dryRun:true,preview};
  if(body.confirm!==true)return error('Confirme na Gestão a aplicação das atribuições.',400);
  const applied=[];
  for(const row of preview){
    if(!row.items)continue;
    const teacher=people.find(p=>p.email===row.email);
    if(!teacher)continue;
    const existing=await read(assignmentsKey(year,teacher.id),null);
    if(existing&&body.replaceExisting!==true){applied.push({person:row.person,status:'preservado',items:existing.items?.length||0});continue}
    await write(assignmentsKey(year,teacher.id),{year,teacherId:teacher.id,items:row.items,
     source:'plano-da-gestao-2026',updatedAt:new Date().toISOString()});
    applied.push({person:row.person,status:'aplicado',items:row.items.length});
  }
  return {ok:true,applied};
 }
 if(['sendTeamReview','respondTeamReview','finalTeamReview'].includes(operation)){
  const planId=uid(body.planId),bundle=scheduleBundle(await read(scheduleKey(year),{items:[]}));
  const plan=bundle.plans.find(p=>p.id===planId);if(!plan)return error('Cronograma não encontrado.',404);
  if(operation!=='respondTeamReview'&&!isManager)return error('Somente a Gestão pode encaminhar ou liberar o arquivo final.',403);
  if(operation==='respondTeamReview'&&(isManager||demo||!member||!['Professor','Coordenação'].includes(member.profile)))return error('Use sua conta individual de professor.',403);
  const ctx=await reviewContext(year,(currentRoster||await roster()).filter(active));
  const material=reviewMaterial(plan,bundle.items,ctx);
  const record=await read(teamReviewKey(year,planId),null);
  if(operation==='sendTeamReview'){
   if(!material.ready)return error('Todas as disciplinas do cronograma precisam ter seus roteiros aprovados e professores vinculados.');
   if(record&&record.fingerprint===material.fingerprint)return error('Esta versão já foi enviada à equipe. Acompanhe os retornos.',409);
   const next={plan:material.meta,rows:material.rows,recipients:material.recipients,fingerprint:material.fingerprint,version:randomUUID(),sentAt:new Date().toISOString()};
   await write(teamReviewKey(year,planId),next);return {ok:true,review:await reviewStatus(year,next,material)};
  }
  if(!record||record.version!==body.version)return error('Versão desatualizada. Atualize o painel.',409);
  if(operation==='respondTeamReview'){
   if(!record.recipients.some(p=>p.id===member.id)||!material.recipients.some(p=>p.id===member.id))return error('Este roteiro não foi encaminhado à sua turma.',403);
   if(!material.ready||record.fingerprint!==material.fingerprint)return error('O roteiro foi alterado. Aguarde a nova versão.',409);
   const status=clean(body.status,20),note=clean(body.note,600);
   if(!['ok','ajuste'].includes(status)||status==='ajuste'&&!note||status==='ok'&&body.confirmed!==true)return error('Confirme a conferência ou informe o ajuste.');
   const at=new Date().toISOString();await write(teamAckKey(year,planId,record.version,member.id),{status,note,at});
   await queueGuideValidation([year,planId,record.version,member.id,status,note].join('|'),[at,year,plan.grade,plan.stage,plan.assessment,'Conferência geral',member.name,status,note]);
   return {ok:true};
  }
  const status=await reviewStatus(year,record,material,true);
  if(!status.ready)return error('O arquivo definitivo exige o OK de todos os professores na versão atual.',409);
  return {ok:true,plan:status.plan,rows:status.rows,version:status.version};
 }
 if(operation==='saveGrades'){
  if(isManager||!member||!['Professor','Coordenação'].includes(member.profile))return error('Entre com sua conta individual.',403);
  const chosen=Array.isArray(body.grades)?[...new Set(body.grades.map(gradeOf))]:[];
  if(!chosen.length||chosen.some(g=>!g))return error('Selecione ao menos uma turma válida.');
  await write(teacherGradesKey(year,member.id),{grades:chosen,updatedAt:new Date().toISOString()});return {ok:true};
 }
 if(operation==='saveOrder'){
  if(!isManager)return error('Somente a Gestão organiza as provas.',403);
  const grade=gradeOf(body.grade),assessment=testOf(body.assessment),days=grade&&assessment?cleanOrder(grade,body.days):null;
  if(!days)return error('Confira as disciplinas e a ordem.');
  const saved=scheduleBundle(await read(scheduleKey(year),{items:[]}));
  if(String(body.baseRevision||'')!==String(saved.updatedAt||''))return error('O cronograma mudou. Atualize os dados.',409);
  await write(scheduleKey(year),{...saved,year,orders:{...(saved.orders||{}),[orderKey(grade,assessment)]:days},updatedAt:new Date().toISOString()});return {ok:true};
 }
 if(operation==='savePlan'){
  if(!isManager)return error('Somente a Gestão organiza os cronogramas.',403);
  const plan=cleanPlan(body.plan,year);if(!plan)return error('Confira série, modalidade, etapa, período (até 62 dias) e disciplinas de cada data.');
  const saved=scheduleBundle(await read(scheduleKey(year),{items:[]}));
  if(String(body.baseRevision||'')!==String(saved.updatedAt||''))return error('O cronograma foi atualizado em outra sessão. Atualize os dados antes de salvar.',409);
  const id=clean(body.plan.id,160)||randomUUID(),previous=saved.plans.find(p=>p.id===id);
  if(body.plan.id&&!previous)return error('Roteiro não encontrado. Atualize os dados.',404);
  const rows=plan.items.map(row=>({...row,id:randomUUID(),planId:id}));
  const rest=saved.items.filter(row=>row.planId!==id);
  if(rest.some(row=>rows.some(r=>idFor(r)===idFor(row)&&r.date===row.date)))return error('Uma avaliação igual já está em outro roteiro. Edite o roteiro existente.');
  const {items,...metadata}=plan;
  const order=body.plan.orderDays===undefined?null:cleanOrder(plan.grade,body.plan.orderDays);if(body.plan.orderDays!==undefined&&!order)return error('Confira a ordem das disciplinas.');
  const result={...saved,year,orders:{...(saved.orders||{}),...(order?{[orderKey(plan.grade,plan.assessment)]:order}:{})},plans:[...saved.plans.filter(p=>p.id!==id),{...metadata,id}],items:[...rest,...rows],updatedAt:new Date().toISOString()};
  await write(scheduleKey(year),result);return {ok:true,planId:id};
 }
 if(operation==='selfAssign'){
  if(isManager||!member||!['Professor','Coordenação'].includes(member.profile))return error('Entre com sua conta individual de professor.',403);
  if(!Array.isArray(body.items)||!body.items.length||body.items.length>40)return error('Escolha de 1 a 40 combinações de série e disciplina.');
  const items=body.items.map(normalizePair);
  if(items.some(x=>!x))return error('Série ou disciplina inválida.');
  const selectedSegments=Array.isArray(body.segments)?body.segments:[...new Set(items.map(x=>requiredSegment(x.grade)))];
  if(!selectedSegments.length||selectedSegments.some(x=>!segments[x])||items.some(x=>!selectedSegments.includes(requiredSegment(x.grade))))return error('Confira os segmentos selecionados e as turmas vinculadas.');
  const chosen=(await read(teacherGradesKey(year,member.id),{})).grades;if(chosen&&items.some(x=>!chosen.includes(x.grade)))return error('Salve primeiro as turmas desta disciplina.');
  const unique=items.filter((x,i)=>items.findIndex(y=>y.grade===x.grade&&y.subject===x.subject)===i);
  await write(assignmentsKey(year,member.id),{year,teacherId:member.id,items:unique,segments:[...new Set(selectedSegments)],source:'autocadastro-professor',supplementArtsPhysics2026:true,updatedAt:new Date().toISOString()});
  return {ok:true,items:unique};
 }
 if(operation==='assign'){
  if(!isManager)return error('Somente a Gestão pode vincular disciplinas aos professores.',403);
  const email=clean(body.email,180).toLowerCase(),people=await roster(),teacher=people.find(p=>p.email.toLowerCase()===email);
  if(!teacher)return error('Cadastre primeiro o professor e seu e-mail na Gestão.',404);
  if(year>=2027&&!active(teacher))return error('Professor sem vínculo ativo para este ano.',403);
  if(teacher.profile!=='Professor'&&teacher.profile!=='Coordenação')return error('Este colaborador não está cadastrado como professor/coordenador.');
  const proposed=Array.isArray(body.items)?body.items:[],items=[],seen=new Set();
  if(proposed.length>40)return error('Limite de 40 combinações por professor.');
  for(const item of proposed){
   const pair=normalizePair(item);
   if(!pair)return error('Série ou disciplina inválida.');
   if(!permittedSegment(teacher,pair.grade))return error('O professor não está cadastrado no segmento desta série. Corrija os segmentos na Gestão.');
   const key=pair.grade+'|'+pair.subject;if(!seen.has(key)){items.push(pair);seen.add(key)}
  }
  const now=new Date().toISOString();
  await write(assignmentsKey(year,teacher.id),{year,teacherId:teacher.id,items,updatedAt:now});
  return {ok:true,teacher,items,updatedAt:now};
 }
 if(operation==='save'){
  if(isManager||!member)return error('O roteiro deve ser salvo pela conta individual do professor.',403);
  const items=await assignmentOf(year,member.id),input=body.document||{},grade=gradeOf(input.grade),subject=subjectOf(grade,input.subject);
  if(!belongs(items,{grade,subject}))return error('Cadastre esta série e disciplina em Minhas séries e disciplinas antes de enviar.',403);
  const docs=await docsOf(year,member.id),id=idFor({...input,grade,subject}),old=docs.find(e=>idFor(e)===id);
  if(old?.status==='aprovado'&&input.reopenApproved!==true)return error('Confirme a reabertura do roteiro aprovado para uma nova revisão.',409);
  if(old&&Number(input.revision)!==Number(old.revision))return error('Outra atualização deste roteiro foi salva. Atualize os dados antes de editar.',409);
  if(!old&&docs.length>=400)return error('Limite de roteiros do professor atingido.');
  const template=(await teacherTemplates(year,member,items)).find(e=>idFor(e)===idFor({...input,grade,subject}));
  const doc=cleanDoc({...input,grade,subject,sourcePage:template?.sourcePage||null,sourceYear:template?.sourceYear||null,sourceType:template?.sourceType||null,sourceDesignId:template?.sourceDesignId||null},old,member,year);
  if(!doc)return error('Informe série, disciplina, etapa, modelo e conteúdo.');
  if(doc.error)return error(doc.error);
  doc.history=[...(old?.history||(old?[{status:old.status,at:old.reviewedAt||old.updatedAt,note:old.reviewNote||''}]:[])),{status:doc.status,at:doc.updatedAt}].slice(-100);
  if(old)docs.splice(docs.findIndex(e=>idFor(e)===id),1,doc);else docs.push(doc);
  await write(docsKey(year,member.id),{year,items:docs});
  if(doc.status==='enviado')await archiveDoc(year,doc);
  return {ok:true,document:doc};
 }
 if(operation==='review'){
  if(!isManager)return error('Somente a Gestão pode conferir os roteiros.',403);
  const people=await roster(),person=people.find(p=>p.id===uid(body.authorId)),status=clean(body.status,30);
  if(!person||(year>=2027&&!active(person))||!['aprovado','devolvido'].includes(status))return error('Professor ou decisão inválidos.');
  const docs=await docsOf(year,person.id),doc=docs.find(d=>d.id===uid(body.documentId));
  if(!doc)return error('Roteiro não encontrado.',404);
  if(doc.status!=='enviado'&&!(status==='devolvido'&&doc.status==='aprovado'))return error('O professor precisa enviar o roteiro antes da aprovação.',409);
  if(Number(body.revision)!==Number(doc.revision))return error('O roteiro foi modificado. Atualize antes de aprovar.',409);
  doc.status=status;doc.reviewNote=clean(body.reviewNote,600);doc.reviewedAt=new Date().toISOString();doc.reviewedBy='Gestão';
  doc.history=[...(doc.history||[]),{status,at:doc.reviewedAt,note:doc.reviewNote}].slice(-100);doc.revision++;await write(docsKey(year,person.id),{year,items:docs});await archiveDoc(year,doc);return {ok:true,document:doc};
 }
 if(operation==='schedule'){
  if(!isManager)return error('Apenas a Gestão define o calendário de provas.',403);
  const items=[],raw=Array.isArray(body.items)?body.items:[];
  if(raw.length>250)return error('Limite de 250 avaliações por ano.');
  const ids=new Set();
  for(const input of raw){
   const grade=gradeOf(input.grade),subject=subjectOf(grade,input.subject),
    assessment=testOf(input.assessment),stage=Number(input.stage),date=clean(input.date,10);
   if(!grade||!subject||!assessment||!Number.isInteger(stage)||stage<1||stage>4||!validDate(date,year))return error('Confira data, série, disciplina, etapa e avaliação.');
   const key=[date,grade,subject,assessment,stage].join('|');
   if(ids.has(key))return error('A mesma disciplina, avaliação e data aparece duas vezes.');ids.add(key);
   items.push({id:clean(input.id,60)||randomUUID(),date,grade,subject,assessment,stage,order:items.length});
  }
  const saved={year,items,updatedAt:new Date().toISOString()};
  await write(scheduleKey(year),saved);
  return {ok:true,...saved};
 }
 return error('Operação desconhecida.');
}
function guideText(row){
 const doc=row.roteiro||{};
 return [doc.sourceText||'',...(doc.blocks||[]).map(b=>[b.book,b.unit,b.chapter,b.theme,b.pages].filter(Boolean).join(' · ')),doc.instructions].filter(Boolean).join('\n');
}
async function archiveDoc(year,doc){
 const key=[year,doc.authorId,doc.id,doc.revision].join('|');
 await queueGuideValidation(key,[doc.reviewedAt||doc.updatedAt,year,doc.grade,doc.stage,doc.assessment,doc.subject,doc.authorName,doc.status,guideText({roteiro:doc})]);
}
export async function releasedGuides(year,grades){
 const bundle=scheduleBundle(await read(scheduleKey(year),{items:[]}));
 const candidates=bundle.plans.filter(p=>grades.includes(p.grade));
 if(!candidates.length)return [];
 const records=await Promise.all(candidates.map(p=>read(teamReviewKey(year,p.id),null)));
 if(!records.some(Boolean))return [];
 const people=await roster(),excluded=departedTeacherIds(people);
 const ctx=await reviewContext(year,people.filter(p=>year<2027||!excluded.has(p.id)));
 const result=[];
 for(const [i,plan] of candidates.entries()){
  const record=records[i];if(!record)continue;
  const material=reviewMaterial(plan,bundle.items,ctx);
  if(!(await reviewStatus(year,record,material)).ready)continue;
  const rows=material.rows.map(r=>({date:r.date,subject:r.subject,text:guideText(r)}));
  result.push({id:'roteiro-'+record.version,grade:plan.grade,title:plan.assessment+' · '+plan.stage+'ª etapa · '+plan.grade,rows});
 }
 return result;
}
export function studyDay(date){
 const day=new Date(date+'T12:00:00Z');
 day.setUTCDate(day.getUTCDate()-(day.getUTCDay()===1?2:1));
 return day.toISOString().slice(0,10);
}
export function guidePosts(guides,grade,today){
 const posts=[];
 for(const g of guides.filter(g=>g.grade===grade)){
  const format=r=>r.subject+'\n'+r.text;
  posts.push({id:g.id,kind:'roteiro',title:g.title,date:g.rows[0].date,text:g.rows.map(r=>r.date.split('-').reverse().join('/')+' · '+format(r)).join('\n\n')});
  for(const date of new Set(g.rows.map(r=>r.date))){
   const day=studyDay(date);if(day>today||date<today)continue;
   const rows=g.rows.filter(r=>r.date===date);
   posts.push({id:g.id+'-'+date,kind:'aviso',date:day,title:'Estude para '+date.split('-').reverse().join('/')+' · '+rows.map(r=>r.subject).join(' e '),text:rows.map(format).join('\n\n')+'\n\nConsulte o roteiro geral em Roteiros.'});
  }
 }
 return posts;
}
export const roteiroConfig=supported;
export const roteiroRules={gradeOf,subjectOf,testOf,validDate,idFor,permittedSegment,cleanDoc,normalizePair,bootstrapTeacherLinks,effectiveAssignments,assignmentSupplement,cleanPlan,scheduleBundle};
