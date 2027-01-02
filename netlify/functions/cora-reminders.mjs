import {releasedGuides,studyDay} from './lib/cora-roteiros.mjs';
import {flushGuideValidations} from './lib/cora-google-sheets-mirror.mjs';
import {nextTeachingDate,eveningLists} from './lib/cora-evening-schedule.mjs';
import {sendStudentReminders} from './lib/cora-student-push.mjs';
import {readFamilyAgendaRows,publishFamilyItem} from './lib/cora-google-sheets-mirror.mjs';
import {horariosAction} from './lib/cora-horarios-2027.mjs';
import {listEmployees} from './lib/cora-team-auth.mjs';
/* Netlify Scheduled Function — avisos futuros e lembretes por antecedência.
 * Executa a cada 30 min (UTC), sem acesso público por URL. */
import {getStore} from '@netlify/blobs';
import {publishManualNotice,MANUAL_NOTICE_ID} from './lib/cora-manual-notice.mjs';
import {initialize2027} from './lib/cora-planning-2027-migration.mjs';
import {reconcileResults2026} from './lib/cora-results-correction.mjs';
import {dispatchPush,deliveryId,hasDelivered,markDelivered} from './lib/cora-push-core.mjs';
const publicationStore=()=>getStore('cora-calendar-publications');
const toLocalTime=value=>{
 if(!value)return NaN;
 const s=String(value);
 return Date.parse(s.endsWith('Z')||/[+-]\d\d:\d\d$/.test(s)?s:s+':00-03:00');
};
const todayInFortaleza=()=>{
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',minute:'2-digit'});
 const p=Object.fromEntries(fmt.formatToParts(new Date()).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return {day:p.year+'-'+p.month+'-'+p.day,hour:Number(p.hour),minute:Number(p.minute)};
};
const daysUntil=(date,today)=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return null;
 return Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))/86400000);
};
// Publica uma única vez o aviso da grade de 2027. O envio usa a fila de avisos existente.
async function publishHorariosNotice(store,day){
 const marker='cora-horarios-2027-aviso-publicado-v1';
 if(await store.get(marker,{type:'json',consistency:'strong'}))return;
 const notice={id:'cora-horarios-2027-disponiveis-v1',title:'Horários de 2027 disponíveis!',
  body:'Professores, a grade de 2027 do Fundamental II e do Ensino Médio está disponível no Cora Connect. Acesse Horários 2027 para consultar sua grade individual e os horários das turmas. Em caso de dúvida, procure a Coordenação Pedagógica.',
  type:'Informativo',publishAt:day+'T00:00',expiresAt:'',eventDate:'',leadDays:0};
 for(const year of [2027,2026]){
  let done=false;
  for(let attempt=0;attempt<4&&!done;attempt++){
   const current=await store.getWithMetadata('published-'+year,{type:'json',consistency:'strong'});
   if(!current?.data){if(year===2027)throw Error('Grade de 2027 indisponível');done=true;break}
   if(year===2027&&!current.data.planning2027)throw Error('Planejamento de 2027 indisponível');
   const notices=current.data.notices||[];
   if(notices.some(n=>n.id===notice.id)){done=true;break}
   // Na visualização de 2026, o aviso fica disponível sem gerar um segundo push.
   const item=year===2027?notice:{...notice,publishAt:''};
   const result=await store.setJSON('published-'+year,{...current.data,notices:[item,...notices],updatedAt:new Date().toISOString()},{onlyIfMatch:current.etag});
   done=Boolean(result.modified);
  }
  if(!done)throw Error('Publicação concorrente do aviso '+year);
 }
 await store.setJSON(marker,{at:new Date().toISOString(),id:notice.id},{onlyIfNew:true});
}

const agendaNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
async function remindMissingLessons(day,data){
 const weekday=new Date(day+'T12:00:00Z').getUTCDay()-1;
 if(weekday<0||weekday>4||day<'2027-01-19')return;
 const events=(data.events||[]).filter(e=>e.date===day);
 if(events.some(e=>/feriado|recesso|sem aula|não letivo|férias/i.test([e.type,e.title].join(' '))))return;
 const [students,,,posts]=await readFamilyAgendaRows();
 const classes=new Set(students.filter(s=>s[4]==='2027'&&['ativo','confirmado'].includes(String(s[7]).toLowerCase())).map(s=>agendaNorm(s[5])));
 if(!classes.size)return;
 const schedule=await horariosAction({role:'gestao',publishedOnly:true,request:{method:'GET'}});
 const roster=(await listEmployees()).members||[];
 const coordinators=roster.filter(m=>m.profile==='Coordenação'&&m.status==='Ativo').map(m=>m.id);
 const byTeacher=new Map();
 for(const lesson of schedule.lessons.filter(l=>l.day===weekday&&l.start<720)){
  const group=schedule.groups.find(g=>g.key===lesson.groupKey),name=schedule.classes[lesson.classId];
  if(!group?.assignedId||!classes.has(agendaNorm(name)))continue;
  const periods=[...new Set(schedule.lessons.filter(l=>l.day===weekday&&l.classId===lesson.classId&&l.start<720).map(l=>l.start))].sort((x,y)=>x-y);
  const period=String(periods.indexOf(lesson.start)+1);
  if(posts.some(p=>p[4]===group.assignedId&&p[8]===day&&agendaNorm(p[2])===agendaNorm(name)&&agendaNorm(p[3])===agendaNorm(lesson.subject)&&String(p[12]||'').split(',').includes(period)))continue;
  if(!byTeacher.has(group.assignedId))byTeacher.set(group.assignedId,[]);
  byTeacher.get(group.assignedId).push(name+' · '+lesson.subject+' · '+period+'ª');
 }
 const audit=getStore('cora-agenda-pendencias');
 for(const [teacher,lessons] of byTeacher){
  const key=day+'-'+teacher;
  await audit.setJSON(key,{day,teacher,lessons,deadline:'07:10',checkedAt:new Date().toISOString()});
  for(const id of new Set([teacher,...coordinators])){
   const tag=deliveryId('agenda-pendente',2027,key,id);
   if(await hasDelivered(tag))continue;
   const stats=await dispatchPush({id:tag,tag,year:2027,kind:'reminder',title:'Agenda da manhã pendente',body:'Prazo 7h10. '+lessons.join(' • '),urgent:true},{targetUserId:id});
   if(stats.sent>0)await markDelivered(tag,{kind:'agenda-pendente',year:2027,sent:stats.sent});
  }
 }
}

async function eveningReminders(day,data){
 const tomorrow=nextTeachingDate(day,data.events||[]);if(!tomorrow)return;
 const {date,weekday,friday}=tomorrow;
 const when=friday?'Na segunda-feira':'Amanhã, '+['segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira'][weekday];
 const schedule=await horariosAction({role:'gestao',publishedOnly:true,request:{method:'GET'}});
 const {classes,teachers}=eveningLists(schedule,weekday);
 const [rows,,,posts]=await readFamilyAgendaRows(),notices=new Map();
 for(const [className,lessons] of classes){
  const students=rows.filter(s=>s[0]&&s[4]==='2027'&&s[5]===className&&['ativo','confirmado'].includes(String(s[7]).toLowerCase()));
  if(!students.length)continue;
  const id='aulas-amanha-'+deliveryId(friday?'class-weekend':'class',2027,className,date),stamp=new Date().toISOString();
  const text=when+' ('+date.split('-').reverse().join('/')+'), você terá estas aulas:\n'+lessons.join('\n')+(friday?'\nBom descanso! Reserve um momento no fim de semana para revisar as disciplinas de segunda.':'\nJá fez as atividades de casa e organizou a mochila? Bom descanso!');
  if(!posts.some(p=>p[0]===id))await publishFamilyItem([id,'2027',className,'','gestao','aviso','Aulas de '+date.split('-').reverse().join('/'),text,date,'publicada','Gestão',stamp],students.map(s=>[id,'agenda',s[0],className,stamp]));
  for(const s of students)if(s[6])notices.set(s[6],'Olá, '+s[2].split(' ')[0]+'! '+text);
 }
 if(friday){await sendStudentReminders(notices,'fim-de-semana-'+date,'Meu Cora · Sua segunda-feira');return;}
 const staff=(await listEmployees()).members||[],inbox=getStore('cora-teacher-evening');
 for(const [id,lessons] of teachers){
  const m=staff.find(m=>m.id===id&&m.status==='Ativo'&&m.profile==='Professor');if(!m)continue;
  const body='Olá, '+m.name.split(' ')[0]+'! Suas aulas de '+date.split('-').reverse().join('/')+':\n'+lessons.join('\n')+'\nOrganize suas agendas e atividades. Bom descanso e bom trabalho!';
  await inbox.setJSON(id,{date,body});
  const tag=deliveryId('teacher-evening',2027,id,date);if(await hasDelivered(tag))continue;
  const stats=await dispatchPush({tag,kind:'reminder',year:2027,title:'Suas aulas de amanhã',body},{targetUserId:id});
  if(stats.sent)await markDelivered(tag,{date});
 }
 await sendStudentReminders(notices,date);
}
export default async function handler(request,context){
 if(!process.env.CORA_SESSION_SECRET)return;
 const store=publicationStore(),{day,hour,minute}=todayInFortaleza();
 if(context?.deploy?.context==='production'){try{await initialize2027(store)}catch(e){console.error('CORA_PLANEJAMENTO_2027_MIGRACAO_FALHA',e.message)}}
 if(context?.deploy?.context==='production'){try{await publishHorariosNotice(store,day)}catch(e){console.error('CORA_HORARIOS_AVISO_FALHA',e.message)}}
 if(context?.deploy?.context==='production'){try{await publishManualNotice(store)}catch(e){console.error('CORA_MANUAL_AVISO_FALHA',e.message)}}
 if(context?.deploy?.context==='production'){
  try{await flushGuideValidations();}catch(e){console.error('Espelho de roteiros pendente',e.message);}
  if(hour===Number(process.env.CORA_EVENING_HOUR||19)){
   const year=Number(day.slice(0,4));
   const [students]=await readFamilyAgendaRows();
   const eligible=students.filter(s=>s[4]===String(year)&&s[6]&&['ativo','confirmado'].includes(String(s[7]).toLowerCase()));
   const guides=await releasedGuides(year,[...new Set(eligible.map(s=>s[5]))]);
   const alerts=new Map();
   for(const student of eligible){
    const rows=guides.filter(g=>g.grade===student[5]).flatMap(g=>g.rows).filter(r=>studyDay(r.date)===day);
    if(rows.length)alerts.set(student[6],rows.map(r=>r.subject+': '+r.text).join(' · ').slice(0,240)+' · Veja o aviso completo no Meu Cora.');
   }
   if(alerts.size)await sendStudentReminders(alerts,'provas-'+day,'Meu Cora · Roteiro de estudo');
  }
 }
 const years=await store.get('published-years',{type:'json',consistency:'strong'});
 if(!Array.isArray(years))return;
 // No mesmo dia, enviar lembretes por volta das 9h; cada item tem chave de deduplicação.
 const dailyReminder=hour===9&&minute<=35;
 for(const year of years.filter(y=>Number.isInteger(y)&&y>=2026&&y<=2099).slice(-8)){
  let data=await store.get('published-'+year,{type:'json',consistency:'strong'});
  if(!data)continue;
  const corrected=reconcileResults2026(data,year);if(corrected!==data){data=corrected;await store.setJSON('published-'+year,data);}
  if(context?.deploy?.context==='production'&&year===2027&&hour===Number(process.env.CORA_EVENING_HOUR||19)){
   try{await eveningReminders(day,data);}catch(e){console.error('Falha nos lembretes da noite',e.message);}
  }
  if(year===2027&&day.startsWith('2027-')&&hour===Number(process.env.CORA_AGENDA_ALERT_HOUR||8)){
   try{await remindMissingLessons(day,data);}catch(e){console.error('Falha ao conferir agendas da manhã',e.message);}
  }
  const pending=[];
  for(const n of data.notices||[]){
   // O aviso aparece nos dois anos, mas o push é agendado somente em 2027.
   if(year===2026&&n.id===MANUAL_NOTICE_ID)continue;
   const publishTime=toLocalTime(n.publishAt);
   if(!Number.isFinite(publishTime)||publishTime>Date.now()||Date.now()-publishTime>7*86400000)continue;
   const expiry=toLocalTime(n.expiresAt);if(Number.isFinite(expiry)&&expiry<Date.now())continue;
   const id=deliveryId('notice',year,n.id,n.title+'|'+n.body+'|'+n.publishAt);
   pending.push({id,kind:'notice',title:n.title,body:n.body,tag:'notice-'+n.id});
   if(dailyReminder&&n.eventDate&&daysUntil(n.eventDate,day)===Number(n.leadDays||0)){
    const rid=deliveryId('reminder',year,n.id,n.eventDate+'-'+day);
    pending.push({id:rid,kind:'reminder',title:'Lembrete: '+n.title,body:n.body,tag:'reminder-'+n.id+'-'+n.eventDate});
   }
  }
  if(dailyReminder){
   const lead=Math.max(0,Math.min(14,Number(data.config?.defaultLeadDays??3)));
   for(const e of data.events||[]){
    if(/\[a validar\]/i.test(e.title||''))continue;
    const distance=daysUntil(e.date,day);
    if(e.assessmentDelivery===true){
      // Inicia os avisos em D-5 e repete em dias posteriores somente se nenhum envio foi aceito.
      if(distance===null||distance<0||distance>5)continue;
      const stage=Math.max(1,Math.min(4,Number(e.stageNumber)||1));
      const until=e.date.split('-').reverse().join('/');
      const body='Lembrete: entregar '+(e.deliveryTypes||'as avaliações')+
        ' à coordenação até '+until+'. Fundamental: '+
        (e.fundamentalEmail||'coordenacaofundamentalcora@gmail.com')+
        '. Ensino Médio: '+(e.medioEmail||'coordenacaomediocora@gmail.com')+'.';
      pending.push({id:deliveryId('assessment-deadline',year,e.id,e.date+'-5d'),
        kind:'assessment-deadline',stageNumber:stage,title:'Entrega das avaliações — '+stage+'ª etapa',
        body,tag:'entrega-avaliacoes-'+year+'-'+stage+'-'+e.date,urgent:true});
      continue;
    }
    if(e.type==='Entrega de conteúdo'){
      if(distance===null||distance<0||distance>5)continue;
      pending.push({id:deliveryId('content-deadline',year,e.id,e.date+'-5d'),
        kind:'assessment-deadline',title:'Prazo de entrega de conteúdo',
        body:(e.title||'Entrega de conteúdo')+' — entregar à coordenação até '+e.date.split('-').reverse().join('/')+'. '+(e.notes||'Confira o calendário da Gestão.'),
        tag:'entrega-conteudo-'+year+'-'+e.id+'-'+e.date,urgent:true});
      continue;
    }
    if(distance!==lead)continue;
    pending.push({id:deliveryId('event',year,e.id,e.date+'-'+day),kind:'event',
      title:'Próxima atividade: '+e.title,body:e.notes||e.type||'Confira o calendário escolar',
      tag:'event-'+e.id+'-'+e.date});
   }
  }
  for(const item of pending.slice(0,45)){
   if(await hasDelivered(item.id))continue;
   try{
    const stats=await dispatchPush({...item,year,urgent:item.kind==='notice'||item.kind==='assessment-deadline'});
    // Não registrar como entregue quando todos os serviços de push recusarem o envio.
    if(stats.sent>0)await markDelivered(item.id,{kind:item.kind,year,sent:stats.sent,failed:stats.failed});
   }catch(e){console.error('Erro de envio agendado',e.message)}
  }
 }
}
export const config={schedule:'*/30 * * * *'};

