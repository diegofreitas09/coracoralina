import {readAudience,resolveAudience,recipientMatches} from './lib/cora-lesson-audience.mjs';
import {uploadPart,decodeMaterials,lessonMaterials,materialPart} from './lib/cora-lesson-files.mjs';
import {accessDashboard} from './lib/cora-access-dashboard.mjs';
import {familyCalendar} from './lib/cora-family-calendar.mjs';
import {registerStudentDevice} from './lib/cora-student-push.mjs';
import {updateEnrollment,issueStudentPassword,familyAccessRows,recordFamilyEvents,publishFamilyItem,readFamilyAgendaRows,updateLessonRows,appendFamilyActivity,publishFamilyActivity} from './lib/cora-google-sheets-mirror.mjs';
import {publishManualNotice,MANUAL_NOTICE_ID} from './lib/cora-manual-notice.mjs';
import {teacherPortrait,classSchedule,studentPhotos,profilePhoto} from './lib/cora-portraits.mjs';
import {horariosAction} from './lib/cora-horarios-2027.mjs';
import {gradebookAction} from './lib/cora-gradebook.mjs';
import {normalizePlan,mergePlanEvents,stagesForPlan} from './lib/cora-planning-2027.mjs';
import {initialize2027} from './lib/cora-planning-2027-migration.mjs';
import {roteiroAction,releasedGuides,guidePosts} from './lib/cora-roteiros.mjs';
// Access-controlled publication API for the Cora Coralina calendar.
// Passwords and session keys are set in Netlify project environment variables, never in Git.
import { createHmac, createHash, timingSafeEqual, randomBytes, scryptSync } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import {currentMember,loginEmployee,activateEmployee,resetEmployeePassword,listEmployees,manageEmployee,statuses,markDelivery,accessPolicy,enforceIndividualAccess} from './lib/cora-team-auth.mjs';
import {vapidKeys,registrations,saveRegistration,deleteRegistration,dispatchPush,deliveryId,hasDelivered,markDelivered,testDevicePush} from './lib/cora-push-core.mjs';
import {mirrorStatus,syncEmployeesToSheets} from './lib/cora-google-sheets-mirror.mjs';
import {listHelpdesk,readHelpdesk,createQuestion,replyQuestion,markHelpdeskRead} from './lib/cora-helpdesk.mjs';
import {reconcileCarnaval2027} from './lib/cora-carnaval-2027.mjs';
import {reconcileResults2026} from './lib/cora-results-correction.mjs';
import {isDemoTeacher} from './lib/cora-demo-account.mjs';

const COOKIE='cora_portal_session';
const YEAR=2026;

const STAGES_2026=[{number:1,start:'2026-01-20',end:'2026-04-17'},{number:2,start:'2026-04-20',end:'2026-06-30'},{number:3,start:'2026-08-03',end:'2026-09-25'},{number:4,start:'2026-10-05',end:'2026-11-27'}];
const schoolYear=v=>{const n=Number(v);return Number.isInteger(n)&&n>=2026&&n<=2099?n:null};
const publishedKey=y=>'published-'+y;
const validYearDate=(s,y)=>{const value=String(s||'');if(!new RegExp('^'+y+'-[0-9]{2}-[0-9]{2}$').test(value))return false;const date=new Date(value+'T12:00:00Z');return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value};
const stagesFor=(a,y)=>[1,2,3,4].map(n=>{const s=(Array.isArray(a)?a:[]).find(x=>Number(x.number)===n)||{};return {number:n,start:validYearDate(s.start,y)?s.start:'',end:validYearDate(s.end,y)?s.end:''}});

// Aniversariantes de novembro e dezembro confirmados no planejamento institucional; somente dia/mês.
const DEFAULT_BIRTHDAYS=[{"id":"cora-nov-nadja","name":"Nadja","role":"Professora","day":1,"month":11},{"id":"cora-nov-emanuel","name":"Prof. Emanuel","role":"Professor","day":10,"month":11},{"id":"cora-nov-ana-paula","name":"Ana Paula","role":"","day":10,"month":11},{"id":"cora-nov-aparecida","name":"Aparecida","role":"","day":16,"month":11},{"id":"cora-nov-mikael","name":"Mikael","role":"","day":16,"month":11},{"id":"cora-nov-mendonca","name":"Mendonça","role":"","day":21,"month":11},{"id":"cora-nov-ruth","name":"Ruth","role":"","day":25,"month":11},{"id":"cora-nov-john","name":"John","role":"","day":26,"month":11},{"id":"cora-dec-1","name":"Diego","role":"","day":9,"month":12},{"id":"cora-dec-2","name":"Breno","role":"","day":11,"month":12},{"id":"cora-dec-3","name":"Renan","role":"","day":24,"month":12}];
// Cadastro institucional confirmado pela coordenação em novembro de 2026.
// Aniversariantes são recorrentes: publicar somente nome, dia e mês.
// Não incluir e-mail nem ano de nascimento no calendário compartilhado.
const VERIFIED_STAFF_BIRTHDAYS=[
 {id:'cora-staff-herculano-feitosa',name:'Herculano Feitosa de Souza',day:7,month:9,role:''},
 {id:'cora-dec-2',name:'Alysson Breno Bezerra da Silva',day:11,month:12,role:''},
 {id:'cora-nov-john',name:'Jonseli Marques dos Santos Filho',day:26,month:11,role:''},
 {id:'cora-staff-alana-sales',name:'Alana Sales Neco',day:12,month:7,role:''},
 {id:'cora-dec-3',name:'Renan Viana Almeida Paixão',day:24,month:12,role:''},
 {id:'cora-staff-gleiciane-felix',name:'Gleiciane Felix Pereira Silva',day:11,month:8,role:''},
 {id:'cora-staff-marcia-cristina',name:'Márcia Cristina de Santiago Matos',day:24,month:1,role:''},
 {id:'cora-staff-julia-barbosa',name:'Júlia Barbosa de Alencar Monteiro',day:14,month:3,role:''},
 {id:'cora-staff-charles-andrade',name:'Charles Andrade Lucas',day:6,month:7,role:''},
 {id:'cora-staff-maria-lucivania',name:'Maria Lucivânia da Rocha',day:30,month:6,role:''}
];
const VERIFIED_BIRTHDAY_ALIASES={
 'cora-nov-john':['John'],
 'cora-dec-2':['Breno'],
 'cora-dec-3':['Renan']
};
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const answer=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...HEADERS,...extra}});
const vars=()=>({gestao:process.env.CORA_GESTAO_PASSWORD,equipe:process.env.CORA_EQUIPE_PASSWORD,secret:process.env.CORA_SESSION_SECRET});
const configured=()=>{const v=vars();return Boolean(v.gestao&&v.secret&&v.secret.length>=32)};
const originAllowed=(request)=>{const origin=request.headers.get('origin');return !origin||origin===new URL(request.url).origin};
const hash=x=>createHash('sha256').update(String(x||'')).digest();
const equal=(a,b)=>timingSafeEqual(hash(a),hash(b));
const token=(role)=>{const payload=Buffer.from(JSON.stringify({role,exp:Date.now()+12*3600e3,nonce:randomBytes(12).toString('hex')})).toString('base64url');const sig=createHmac('sha256',vars().secret).update(payload).digest('base64url');return `${payload}.${sig}`};
const cookie=(request)=>{const c=request.headers.get('cookie')||'';const m=c.match(/(?:^|;\s*)cora_portal_session=([^;]+)/);return m?.[1]||''};
const roleOf=(request)=>{const t=cookie(request),parts=t.split('.');if(parts.length!==2)return null;const expected=createHmac('sha256',vars().secret).update(parts[0]).digest('base64url');if(!equal(parts[1],expected))return null;try{const p=JSON.parse(Buffer.from(parts[0],'base64url').toString());return p.exp>Date.now()&&(p.role==='gestao'||(p.role==='equipe'&&!p.uid))?p.role:null}catch{return null}};
const baseCookie=`Path=/calendario-anual/; HttpOnly; Secure; SameSite=Strict`;
const str=(v,len=255)=>String(v??'').trim().slice(0,len);
const cleanEvent=e=>{
 const item={id:str(e.id,140),date:str(e.date,10),title:str(e.title,170),type:str(e.type,36),notes:str(e.notes,600)};
 // Preserva também os detalhes do cadastro, utilizados no PDF completo da Equipe.
 // Publicações antigas sem esses campos permanecem compatíveis.
 const time=str(e.time,5);
 if(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))item.time=time;
 const place=str(e.place,180);if(place)item.place=place;
 const audience=str(e.audience,100);if(audience)item.audience=audience;
 const mode=str(e.mode,20).toLowerCase();
 if(['presencial','online','hibrido','híbrido'].includes(mode))item.mode=mode;
 const duration=Math.trunc(Number(e.duration)||0);
 if(duration>=15&&duration<=480)item.duration=duration;
 const meet=str(e.meet,500);
 if(mode==='online'&&/^https:\/\//i.test(meet))item.meet=meet;
 // Metadados de funcionamento escolar: publicados somente como eventos da Gestão.
 if(e.holidayManaged===true && /^cora-hm-[a-z0-9]+(?:-transfer|-principal)?$/.test(item.id) && item.type==='Feriado'){
  item.holidayManaged=true;
  const decision=str(e.holidayDecision,20);
  if(['sem','com','antecipado','manter'].includes(decision))item.holidayDecision=decision;
  const origin=str(e.holidayOriginalDate,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(origin))item.holidayOriginalDate=origin;
  const moved=str(e.holidayTransferredTo,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(moved))item.holidayTransferredTo=moved;
  item.holidayScope=str(e.holidayScope,40);
  item.holidayReference=str(e.holidayReference,200);
 }
 // Campos de entrega de avaliações mantidos na publicação compartilhada.
 // Eventos comuns não recebem metadados de alerta obrigatório.
 if(e.assessmentDelivery===true && /^cora-entrega-avaliacoes-\d{4}-[1-4]$/.test(item.id)){
  item.assessmentDelivery=true;
  item.stageNumber=Math.max(1,Math.min(4,Math.trunc(Number(e.stageNumber)||1)));
  item.leadDays=5;
  item.deliveryTypes=str(e.deliveryTypes,160);
  item.fundamentalEmail='coordenacaofundamentalcora@gmail.com';
  item.medioEmail='coordenacaomediocora@gmail.com';
 }
 return item;
};
// Cronograma histórico recebido oficialmente da coordenação em 2026.
// Disponível no portal da equipe mesmo em publicações anteriores à integração de prazos.
// As entradas existentes do mesmo ID têm prioridade: edições da Gestão são preservadas.
const OFFICIAL_DELIVERIES_2026=[
 {stage:1,date:'2026-01-05',types:'AP2 e AD'},
 {stage:2,date:'2026-03-06',types:'AP2, AD e Recomposição do 1º semestre'},
 {stage:3,date:'2026-06-29',types:'AD'},
 {stage:4,date:'2026-08-28',types:'AP2, AD e Recomposição do 2º semestre'}
].map(({stage,date,types})=>cleanEvent({
 id:'cora-entrega-avaliacoes-2026-'+stage,date,
 title:'Entrega das avaliações à coordenação — '+stage+'ª etapa',
 type:'Avaliação',notes:'Entrega de '+types+' à coordenação. Fundamental: coordenacaofundamentalcora@gmail.com. Médio: coordenacaomediocora@gmail.com.',
 assessmentDelivery:true,stageNumber:stage,deliveryTypes:types
}));
function includeOfficial2026Deliveries(state){
 if(!state)return state;
 const existing=Array.isArray(state.events)?state.events:[];
 const officialById=new Map(OFFICIAL_DELIVERIES_2026.map(e=>[e.id,e]));
 const repaired=existing.map(event=>{
  const original=officialById.get(String(event?.id||''));
  if(!original||event.assessmentDelivery===true)return event;
  // Um cadastro legado com o mesmo ID pode ter perdido o indicador de entrega.
  // Restaura os metadados sem mudar a data definida posteriormente pela Gestão.
  return {...original,...event,assessmentDelivery:true,stageNumber:original.stageNumber,
   deliveryTypes:str(event.deliveryTypes||original.deliveryTypes,160),
   fundamentalEmail:original.fundamentalEmail,medioEmail:original.medioEmail,leadDays:5};
 });
 const ids=new Set(repaired.map(e=>String(e?.id||'')));
 const additions=OFFICIAL_DELIVERIES_2026.filter(e=>!ids.has(e.id));
 if(!additions.length&&repaired.every((event,i)=>event===existing[i]))return state;
 return {...state,events:[...repaired,...additions].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')))};
}
const cleanNotice=e=>({id:str(e.id,120),title:str(e.title,130),body:str(e.body,1800),type:['Informativo','Urgente','Reunião','Avaliação'].includes(e.type)?e.type:'Informativo',publishAt:str(e.publishAt,30),expiresAt:str(e.expiresAt,30),eventDate:str(e.eventDate,10),leadDays:Math.max(0,Math.min(30,Number(e.leadDays)||0))});
const cleanBirthday=b=>({id:str(b.id,140),name:str(b.name,100),role:str(b.role,85),day:Number(b.day),month:Number(b.month)});
const validBirthday=b=>b.id&&b.name&&Number.isInteger(b.month)&&b.month>=1&&b.month<=12&&Number.isInteger(b.day)&&b.day>=1&&b.day<=new Date(Date.UTC(2024,b.month,0)).getUTCDate();
// Migração versionada para respeitar alterações posteriores da Gestão.
const BIRTHDAY_SEED_VERSION=3;
const normalBirthdayName=v=>str(v,100).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
function sameBirthdayPerson(saved,item){
 if(String(saved.id||'')===item.id)return true;
 if(Number(saved.day)!==item.day||Number(saved.month)!==item.month)return false;
 const actual=normalBirthdayName(saved.name),target=normalBirthdayName(item.name);
 return actual===target||(VERIFIED_BIRTHDAY_ALIASES[item.id]||[]).some(alias=>actual===normalBirthdayName(alias));
}
function migrateBirthdays(state){
 if(Number(state?.birthdaySeedVersion||0)>=BIRTHDAY_SEED_VERSION)return state;
 const draft=state||{year:YEAR,updatedAt:new Date().toISOString(),events:[],notices:[],config:{defaultLeadDays:3}};
 const existing=Array.isArray(draft.birthdays)?draft.birthdays:DEFAULT_BIRTHDAYS.filter(x=>x.month===11);
 const birthdays=[...existing];
 // Respeita o lote legado (dezembro de 2026) sem duplicar registros já adicionados.
 if(Number(draft.birthdaySeedVersion||0)<2){
  for(const item of DEFAULT_BIRTHDAYS.filter(x=>x.month===12)){
   if(!birthdays.some(p=>sameBirthdayPerson(p,item)))birthdays.push({...item});
  }
 }
 for(const item of VERIFIED_STAFF_BIRTHDAYS){
  const matches=birthdays.map((p,i)=>sameBirthdayPerson(p,item)?i:-1).filter(i=>i>=0);
  if(!matches.length){birthdays.push({...item});continue}
  // Prioriza o cadastro completo, preserva ID/role antigos e evita a duplicação de apelidos.
  const full=matches.find(i=>normalBirthdayName(birthdays[i].name)===normalBirthdayName(item.name));
  const keep=full??matches[0];
  const old=birthdays[keep];
  birthdays[keep]={...old,name:item.name,day:item.day,month:item.month};
  for(const i of matches.filter(i=>i!==keep).sort((a,b)=>b-a))birthdays.splice(i,1);
 }
 birthdays.sort((a,b)=>Number(a.month)-Number(b.month)||Number(a.day)-Number(b.day)||String(a.name).localeCompare(String(b.name),'pt-BR'));
 return {...draft,birthdays,birthdaySeedVersion:BIRTHDAY_SEED_VERSION};
}

const validISO=(s,y)=>validYearDate(s,y);
async function queueMirror(context){
 // Login, ativação e bloqueio pertencem à Gestão; falha do Google nunca altera a autorização.
 if(!process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON?.trim())return;
 const job=listEmployees().then(report=>syncEmployeesToSheets(report.members)).catch(()=>{});
 if(typeof context?.waitUntil==='function')context.waitUntil(job);
 else await job;
}
function sheetsDiagnostic(err){
 const msg=String(err?.message||'');
 if(msg==='Credencial da conta de serviço Google inválida.')return 'O conteúdo da variável de produção não é um JSON válido.';
 if(msg==='Conta de serviço Google incompleta.')return 'A credencial está sem o e-mail ou a chave privada da conta de serviço.';
 if(/decoder|unsupported|private key|PEM/i.test(msg))return 'O servidor não conseguiu interpretar a chave privada do JSON.';
 if(msg.startsWith('Não foi possível autenticar a conta de serviço Google'))return 'O Google recusou a autenticação da conta de serviço.';
 if(msg.startsWith('Falha ao atualizar Google Sheets'))return msg.match(/HTTP \d{3}/)?.[0]+' ao consultar o Sheets. Confira a API, a planilha e suas permissões.';
 return 'Falha ao consultar a planilha. Tente novamente e confira os registros do servidor.';
}
export default async function handler(request,context){
 const url=new URL(request.url),action=url.searchParams.get('action')||'me';
 if(request.method==='OPTIONS')return new Response('',{status:405,headers:HEADERS});
 if(!configured())return answer({error:'Configuracao segura pendente: definir as tres variaveis CORA_* nas configuracoes protegidas do Netlify.',configured:false},503);
 if(!originAllowed(request))return answer({error:'Origem não autorizada'},403);

 if(['family-agenda','family-reset','family-event','family-change-password','student-photo','student-push','family-file'].includes(action)){
  if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
  const key=process.env.CORA_FAMILY_FIREBASE_API_KEY;
  if(!key)return answer({error:'A escola ainda está configurando o acesso de famílias e alunos.'},503);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos.'},400)}
  const email=String(input?.email||'').trim().toLowerCase();
  if(!email.includes('@')||email.length>254||String(input?.password||'').length>512)return answer({error:'Dados inválidos.'},400);
  try{
   const reset=action==='family-reset';
   const tracking=action==='family-event';
   const changing=action==='family-change-password';
   const authenticatedAction=tracking||changing||action==='student-photo'||action==='student-push'||action==='family-file';
   const method=authenticatedAction?'lookup':reset?'sendOobCode':'signInWithPassword';
   const identity=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+encodeURIComponent(key),{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
    body:JSON.stringify(authenticatedAction?{idToken:input.token}:reset?{requestType:'PASSWORD_RESET',email}:{email,password:input.password,returnSecureToken:true})
   });
   if(reset)return identity.status>=500?answer({error:'Serviço indisponível.'},503):answer({ok:true});
   if(!identity.ok)return answer({error:'Acesso não autorizado. Confira seu cadastro e sua senha.'},401);
   const auth=await identity.json(),user=authenticatedAction?auth.users?.[0]:auth;
   if(!user||user.disabled===true)return answer({error:'Sessão expirada.'},401);
   const norm=value=>String(value||'').trim().toLowerCase();
   if(!user.localId||norm(user.email)!==email)return answer({error:'Acesso não autorizado.'},403);
   const [students,links,recipients,posts]=await readFamilyAgendaRows();
   const active=students.filter(s=>s[0]&&['ativo','confirmado'].includes(norm(s[7])));
   const children=active.filter(s=>(s[6]===user.localId&&norm(s[3])===email)||links.some(link=>link[0]===s[0]&&link[1]===user.localId&&norm(link[2])==='ativo'&&norm(link[3])===email));
   if(!children.length)return answer({error:'Nenhum aluno com acesso ativo vinculado a esta conta.'},403);
   if(action==='student-photo'||action==='student-push'){
    const student=children.find(s=>s[0]===input.studentId&&s[6]===user.localId&&norm(s[3])===email);
    if(!student)return answer({error:'Acesso exclusivo do aluno.'},403);
    if(action==='student-push'){
     if(!input.subscription)return answer({publicKey:vapidKeys().publicKey});
     await registerStudentDevice(user.localId,input.subscription);return answer({ok:true});
    }
    const photoRequest=input.photo===undefined?new Request(request.url):new Request(request.url,{method:'POST',headers:{'x-cora-request':'portal'},body:JSON.stringify({photo:input.photo})});
    const response=await profilePhoto(studentPhotos(),user.localId,photoRequest);return answer(response,response.status||200,{'Cache-Control':'no-store'});
   }
   if(changing){
    if(typeof input.newPassword!=='string'||input.newPassword.length<8||input.newPassword.length>128)return answer({error:'Use uma senha de 8 a 128 caracteres.'},400);
    const updated=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:update?key='+encodeURIComponent(key),{
     method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
     body:JSON.stringify({idToken:input.token,password:input.newPassword,returnSecureToken:false})
    });
    return updated.ok?answer({ok:true}):answer({error:'Entre novamente e confira os requisitos da senha.'},400);
   }
   const accounts=children.map(s=>{
    const deliveries=recipients.filter(r=>r[2]===s[0]);
    return {id:s[0],profile:s[6]===user.localId&&norm(s[3])===email?'Aluno':'Responsável',name:s[2],className:s[5],posts:posts.filter(p=>deliveries.some(r=>recipientMatches(r,p))&&p[1]===s[4]&&p[2]===s[5]&&['publicada','publicado','liberada','liberado'].includes(norm(p[9]))&&p[11]&&(!p[14]||Date.parse(p[14])<=Date.now())).flatMap(p=>{
      const base={id:p[0],title:p[6],periods:p[12]||'',subject:p[3],date:p[8]||String(p[11]).slice(0,10)};
      return p[5]==='aula'?[{...base,kind:'classe',text:p[7],url:p[15],files:decodeMaterials(p[19]).filter(f=>f.kind==='classe')},{...base,kind:'casa',text:p[13],url:p[16],files:decodeMaterials(p[19]).filter(f=>f.kind==='casa')}].filter(item=>item.text||item.url||item.files?.length):[{...base,kind:p[5],text:p[7]}];
    })};
   });
   const now=new Date().toISOString(), makeRow=(student,event,item)=>[crypto.randomUUID(),now,user.localId,student.profile,student.id,student.className,event,item||'',''];
   if(!authenticatedAction||tracking){
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza'}).format(new Date());
    for(const year of new Set(children.map(s=>s[4]))){
     const group=accounts.filter((_,i)=>children[i][4]===year);
     const guides=await releasedGuides(Number(year),group.map(a=>a.className));
     for(const a of group)a.posts.push(...guidePosts(guides,a.className,today));
    }
   }
   if(action==='family-file'){
    const student=accounts.find(a=>a.id===input.studentId);
    const material=student?.posts.filter(p=>p.id===input.postId).flatMap(p=>p.files||[]).find(f=>f.id===input.fileId);
    const part=await materialPart(material,input.index);if(!part)return answer({error:'Arquivo indisponível.'},403);
    if(input.index===0)await recordFamilyEvents([makeRow(student,'download_solicitado',input.fileId)]);
    return answer(part,200,{'Cache-Control':'no-store'});
   }
   if(tracking){
    const student=accounts.find(s=>s.id===input.studentId);
    if(!student)return answer({error:'Aluno fora do vínculo.'},403);
    const item=student.posts.find(p=>p.id===input.item),event=input.event;
    const permitted=event==='atividades' ? student.posts.some(p=>['classe','casa'].includes(p.kind)&&p.date===input.item)
      : item&&({aviso:['aviso_lido'],lembrete:['lembrete_aberto'],roteiro:['roteiro_aberto','roteiro_download_solicitado']}[item.kind]||[]).includes(event);
    if(!permitted)return answer({error:'Material indisponível.'},403);
    await recordFamilyEvents([makeRow(student,event,input.item)]);return answer({ok:true});
   }
   for(const schoolYear of new Set(children.map(s=>s[4]))){
    const published=await getStore('cora-calendar-publications').get('published-'+schoolYear,{type:'json',consistency:'strong'});
    accounts.forEach((a,i)=>{if(children[i][4]===schoolYear)a.calendar=familyCalendar(published,schoolYear,a.className);});
   }
   if(children.some(s=>s[4]==='2027')){
    try{
     const schedule=await horariosAction({role:'equipe',publishedOnly:true,request:new Request(request.url)});
     for(const [i,student] of accounts.entries())if(children[i][4]==='2027')student.schedule=classSchedule(schedule,student.className);
    }catch{for(const [i,student] of accounts.entries())if(children[i][4]==='2027')student.scheduleUnavailable=true;}
   }
   await recordFamilyEvents(accounts.map(s=>makeRow(s,'login','')));
   return answer({students:accounts,token:user.idToken},200,{'Cache-Control':'no-store'});
  }catch{return answer({error:'A agenda está indisponível. Tente novamente mais tarde.'},503)}
 }
 const policy=await accessPolicy(),member=await currentMember(request,vars().secret),legacy=roleOf(request),role=legacy==='gestao'?'gestao':member?'equipe':!policy.enforced&&legacy==='equipe'?'equipe':null;
 if(action==='me'&&request.method==='GET')return answer({configured:true,role,individualRequired:policy.enforced,member:member?{name:member.name,email:member.email,profile:member.profile}:null});
 if(action==='login'&&request.method==='POST'){
  const size=Number(request.headers.get('content-length')||0);if(size>2048)return answer({error:'Entrada muito longa'},413);
  let p;try{p=await request.json()}catch{return answer({error:'Entrada inválida'},400)};
  if(p.role==='gestao'){
   if(!equal(p.password,vars().gestao))return answer({error:'Acesso não autorizado.'},401);
   return answer({role:'gestao',configured:true},200,{'set-cookie':`${COOKIE}=${token('gestao')}; Max-Age=43200; ${baseCookie}`});
  }
  if(p.role!=='equipe')return answer({error:'Ambiente inválido.'},400);
  if(!String(p.email||'').trim()&&!policy.enforced){
   if(!vars().equipe||!equal(p.password,vars().equipe))return answer({error:'Senha coletiva incorreta.'},401);
   return answer({role:'equipe',legacy:true,configured:true},200,{'set-cookie':`${COOKIE}=${token('equipe')}; Max-Age=43200; ${baseCookie}`});
  }
  const result=await loginEmployee(p,vars().secret);
  if(result.error)return answer({error:result.error},result.status||401);
  await queueMirror(context);
  return answer({role:'equipe',configured:true,member:result.member},200,{'set-cookie':result.cookie});
 }
 if(action==='activate'&&request.method==='POST'){
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação não autorizada.'},400);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos.'},400)}
  const result=await activateEmployee(input,vars().secret);
  if(result.error)return answer({error:result.error},result.status||400);
  await queueMirror(context);
  return answer({role:'equipe',member:result.member,ok:true},200,{'set-cookie':result.cookie});
 }
 if(action==='reset-password'&&request.method==='POST'){
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>1800)return answer({error:'Solicitação muito longa.'},413);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos.'},400)}
  const result=await resetEmployeePassword(input,vars().secret);
  if(result.error)return answer({error:result.error},result.status||400);
  await queueMirror(context);
  return answer({role:'equipe',member:result.member,ok:true},200,{'set-cookie':result.cookie});
 }
 if(action==='logout'&&request.method==='POST')return answer({ok:true},200,{'set-cookie':`${COOKIE}=; Max-Age=0; ${baseCookie}`});
 if(!role)return answer({error:'Sessão expirada. Faça login.'},401);


 if(action==='teacher-tomorrow'||action==='class-portraits'){
  if(member?.profile!=='Professor'||request.method!=='GET')return answer({error:'Acesso exclusivo do professor.'},403);
  if(action==='teacher-tomorrow'){
   const notice=await getStore('cora-teacher-evening').get(member.id,{type:'json',consistency:'strong'});
   return answer({notice:notice&&Date.now()<Date.parse(notice.date+'T23:59:59-03:00')?notice:null},200,{'Cache-Control':'no-store'});
  }
  const schedule=await horariosAction({role:'gestao',publishedOnly:true,request:new Request(request.url)});
  const groups=new Set(schedule.groups.filter(g=>g.assignedId===member.id).map(g=>g.key));
  const classes=new Set(schedule.lessons.filter(l=>groups.has(l.groupKey)).map(l=>schedule.classes[l.classId]));
  const [rows]=await readFamilyAgendaRows();
  const roster=rows.filter(s=>s[4]==='2027'&&classes.has(s[5])&&['ativo','confirmado','rematrícula confirmada'].includes(String(s[7]).toLowerCase()));
  return answer({students:await Promise.all(roster.map(async s=>({name:s[2],className:s[5],photo:s[6]?await studentPhotos().get(s[6]):null})))},200,{'Cache-Control':'no-store'});
 }
 if(action==='teacher-portrait'){
  try{const result=await teacherPortrait(member,request);return answer(result,result.status||200,{'Cache-Control':'no-store'});}
  catch{return answer({error:'Não foi possível acessar a foto.'},500);}
 }
 if(action==='access-dashboard'){
  if(role!=='gestao'||request.method!=='GET')return answer({error:'Área restrita à Gestão.'},403);
  try{
   const [[students],events,team]=await Promise.all([readFamilyAgendaRows(),familyAccessRows(),listEmployees()]);
   const teachers=team.members.filter(m=>m.profile==='Professor'&&!isDemoTeacher(m));
   return answer(accessDashboard(students,events,teachers,url.searchParams.get('year')),200,{'Cache-Control':'no-store'});
  }catch{return answer({error:'Não foi possível consultar os registros de acesso.'},503);}
 }
 if(action==='family-management'){
  if(role!=='gestao')return answer({error:'Área restrita à Gestão.'},403);
  if(!process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON?.trim())return answer({error:"A integração com o Google Sheets ainda não foi configurada no servidor do Meu Cora. Configure CORA_GOOGLE_SERVICE_ACCOUNT_JSON no Netlify e conceda à conta de serviço acesso de edição à planilha da Agenda."},503);
  try{
   const [students,links,recipients,posts]=await readFamilyAgendaRows();
   const year=url.searchParams.get('year');
   const roster=students.filter(s=>s[0]&&s[4]===year);
   if(request.method==='GET'){
    const events=await familyAccessRows(), ids=new Set(roster.map(s=>s[0]));
    return answer({students:roster.map(s=>({id:s[0],name:s[2],email:s[3],issued:Boolean(s[6]),className:s[5],status:s[7],contacts:links.filter(l=>l[0]===s[0]).map(l=>({id:l[1],email:l[3],status:l[2]}))})),
     events:events.filter(e=>ids.has(e[4])&&String(e[1]).startsWith(year)).map(e=>({time:e[1],user:e[2],profile:e[3],student:e[4],event:e[6],item:e[7]})),
     posts:posts.filter(p=>p[1]===year&&p[9]==='publicada'&&p[11]&&(!p[14]||Date.parse(p[14])<=Date.now())).map(p=>({id:p[0],title:p[6],kind:p[5],text:p[7],date:p[8],home:p[13],className:p[2],audience:[...new Set(recipients.filter(r=>recipientMatches(r,p)).map(r=>r[2]))]}))},200,{'Cache-Control':'no-store'});
   }
   if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
   const input=await request.json(),id=crypto.randomUUID(),stamp=new Date().toISOString();
   if(['student-first-access','student-password','enrollment-status','enrollment-class'].includes(input.operation)){
    const matches=roster.filter(s=>s[0]===input.studentId);
    if(matches.length!==1)return answer({error:'Matrícula não identificada.'},409);
    const student=matches[0],index=students.indexOf(student);
    if(input.operation==='enrollment-class'){
     if(!roster.some(s=>s[5]===input.className&&s[5]))return answer({error:'Turma inválida.'},400);
     await updateEnrollment(index,{F:input.className});return answer({ok:true});
    }
    if(input.operation==='enrollment-status'){
     if(!['Ativo','Inativo'].includes(input.status))return answer({error:'Situação inválida.'},400);
     await updateEnrollment(index,{H:input.status});return answer({ok:true});
    }
    if(!['ativo','confirmado','rematrícula confirmada'].includes(String(student[7]).trim().toLowerCase()))return answer({error:'Ative a matrícula antes de emitir o acesso.'},409);
    if(roster.some(s=>s!==student&&String(s[3]).toLowerCase()===String(student[3]).toLowerCase()))return answer({error:'Login duplicado na turma ou no ano. Confira o cadastro.'},409);
    if(input.operation==='student-first-access'&&student[6])return answer({error:'Acesso já emitido.'},409);
    try{return answer({password:await issueStudentPassword(student,index,input.operation==='student-first-access')},200,{'Cache-Control':'no-store'});}
    catch(err){return answer({error:err?.cardMessage||'A emissão não foi confirmada. Verifique a conexão do servidor e o registro da matrícula.'},503);}
   }
   const audience=roster.filter(s=>s[5]===input.className&&['ativo','confirmado'].includes(String(s[7]).trim().toLowerCase()));
   if(!audience.length||!['aviso','lembrete'].includes(input.kind)||typeof input.title!=='string'||!input.title.trim()||input.title.length>150||typeof input.text!=='string'||!input.text.trim()||input.text.length>8000)return answer({error:'Confira o texto e a turma com alunos ativos.'},400);
   await publishFamilyItem([id,year,input.className,'','gestao',input.kind,input.title.trim(),input.text.trim(),stamp.slice(0,10),'publicada','Gestão',stamp],audience.map(s=>[id,'agenda',s[0],s[5],stamp]));
   return answer({ok:true});
  }catch(err){return answer({error:sheetsDiagnostic(err)},503)}
 }
 if(action==='upload-lesson-file'){
  if(member?.profile!=='Professor'||request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Envio exclusivo do professor.'},403);
  try{return answer(await uploadPart(member.id,await request.json()));}catch(e){return answer({error:e.message},400);}
 }
 if(action==='school-agenda'){
  const manager=role==='gestao';
  if(!manager&&(!member||member.profile!=='Professor'&&member.profile!=='Coordenação'))return answer({error:'Use sua conta individual da escola.'},403);
  if(!process.env.CORA_GOOGLE_SERVICE_ACCOUNT_JSON?.trim())return answer({error:manager?"A integração com o Google Sheets ainda não foi configurada no servidor do Meu Cora. Configure CORA_GOOGLE_SERVICE_ACCOUNT_JSON no Netlify e conceda à conta de serviço acesso de edição à planilha da Agenda.":'A conexão da escola com a Agenda está pendente. A coordenação pode verificar a configuração na Gestão.'},503);
  const year=Number(url.searchParams.get('year'));
  if(!Number.isInteger(year)||year<2026||year>2100)return answer({error:'Ano inválido.'},400);
  try{
   const [students,,recipients,posts]=await readFamilyAgendaRows();
   const own=posts.filter(p=>p[1]===String(year)&&(manager?p[9]!=='rascunho':p[4]===member.id));
   const enrolled=students.filter(s=>s[0]&&s[4]===String(year)&&['ativo','confirmado','rematrícula confirmada'].includes(String(s[7]).trim().toLowerCase()));
   let classes=[...new Set(enrolled.map(s=>s[5]).filter(Boolean))].sort();
   // A grade publicada disponível nesta integração é exclusivamente a de 2027.
   if(!manager&&member.profile==='Professor'&&year!==2027)classes=[];
   if(!manager&&member.profile==='Professor'&&year===2027){
    const timetable=await horariosAction({role:'gestao',publishedOnly:true,request:new Request(request.url)});
    const ownGroups=new Set(timetable.groups.filter(g=>g.assignedId===member.id).map(g=>g.key));
    const permitted=new Set(timetable.lessons.filter(l=>ownGroups.has(l.groupKey)).map(l=>timetable.classes[l.classId]));
    classes=classes.filter(c=>permitted.has(c));
   }
   if(request.method==='GET')return answer({classes,roster:enrolled.filter(s=>classes.includes(s[5])).map(s=>({id:s[0],name:s[2],className:s[5]})),posts:own.map(p=>({id:p[0],audience:readAudience(p[20]),className:p[2],subject:p[3],kind:p[5],title:p[6],text:p[7],date:p[8],periods:p[12],home:p[13],release:p[14],classUrl:p[15],homeUrl:p[16],revision:p[17],submitted:p[18],files:decodeMaterials(p[19]),status:p[9]==='publicada'&&Date.parse(p[14])>Date.now()?'agendada':p[9],recipients:new Set(recipients.filter(r=>recipientMatches(r,p)).map(r=>r[2])).size}))},200,{'Cache-Control':'no-store'});
   if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
   const input=await request.json();
   if(input.operation==='read-file'){
    const post=own.find(p=>p[0]===input.postId),f=decodeMaterials(post?.[19]).find(f=>f.id===input.fileId);
    const part=await materialPart(f,input.index);return part?answer(part,200,{'Cache-Control':'no-store'}):answer({error:'Arquivo indisponível.'},403);
   }
   if(['lesson','draft','reschedule'].includes(input.operation)&&!manager){
    const stamp=new Date().toISOString(), date=String(input.date||''), release=String(input.release||'');
    const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
    if(!validDate(date)||Number(date.slice(0,4))!==year)return answer({error:'Selecione uma data do ano letivo aberto.'},400);
    if(release&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}-03:00$/.test(release)||!validDate(release.slice(0,10))||!Number.isFinite(Date.parse(release))))return answer({error:'Horário de liberação inválido.'},400);
    const selected=input.items||[];
    if(!Array.isArray(selected)||selected.length>120||new Set(selected.map(x=>x.id)).size!==selected.length)return answer({error:'Seleção inválida.'},400);
    const changes=[];
    for(const item of selected){
     const index=posts.findIndex(p=>p[0]===item.id&&p[1]===String(year)&&p[4]===member.id&&p[5]==='aula');
     if(index<0||!classes.includes(posts[index][2]))return answer({error:'Aula indisponível.'},403);
     if(posts[index][17]!==item.revision)return answer({error:'A aula foi alterada. Atualize o painel.'},409);
     const row=Array.from({length:21},(_,i)=>posts[index][i]||'');
     row[8]=date;row[14]=release;row[17]=stamp;
     changes.push({index,row});
    }
    if(input.operation==='reschedule'){
     if(!changes.length)return answer({error:'Selecione as aulas.'},400);
     await updateLessonRows(changes);return answer({ok:true});
    }
    const clean=(v,n)=>typeof v==='string'&&v.length<=n?v.trim():'';
    const validLink=v=>!v||typeof v==='string'&&v.length<=2048&&/^https:\/\//i.test(v);
    const subject=clean(input.subject,100),title=clean(input.title,150),lesson=clean(input.text,8000),home=clean(input.home,8000);
    const draft=input.operation==='draft', previous=changes[0]?.row;
    if(draft&&previous&&previous[9]!=='rascunho')return answer({error:'Somente rascunhos podem voltar ao editor privado.'},409);
    const periods=String(input.periods||'');
    if(changes.length>1||!classes.includes(input.className)||!title||!validLink(input.classUrl)||!validLink(input.homeUrl))return answer({error:'Confira o título, a turma e os materiais.'},400);
    if(periods&&!/^(10|[1-9])(,(10|[1-9]))*$/.test(periods))return answer({error:'Horários inválidos.'},400);
    let files;try{files=await lessonMaterials(member.id,input.fileIds,previous?.[19]);}catch(e){return answer({error:e.message},400);}
    if(!draft&&(!subject||!periods||!(lesson||home||input.classUrl||input.homeUrl||files.length)))return answer({error:'Informe disciplina, horários e atividade para enviar à coordenação.'},400);
    if(previous&&previous[9]!=='rascunho'&&input.className!==previous[2])return answer({error:'Crie uma nova aula para mudar de turma.'},400);
    const audience=input.audience===undefined?readAudience(previous?.[20]):input.audience;
    let audienceIds;try{audienceIds=resolveAudience(audience,enrolled,input.className);}catch(e){return answer({error:e.message},400);}
    const row=[previous?.[0]||crypto.randomUUID(),year,input.className,subject,member.id,'aula',title,lesson,date,draft?'rascunho':'enviada','','',periods,home,release,input.classUrl||'',input.homeUrl||'',stamp,previous?.[18]||stamp,JSON.stringify(files),JSON.stringify(audience.mode==='class'?{mode:'class'}:{mode:'selected',ids:audienceIds})];
    if(previous)await updateLessonRows([{index:changes[0].index,row}]);else await appendFamilyActivity(row);
    return answer({ok:true});
   }
   if(input.operation==='submit'&&!manager){
    const clean=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
    const title=clean(input.title,150),body=clean(input.text,8000),subject=clean(input.subject,100),kind=input.kind;
    if(!title||!body||!subject||!classes.includes(input.className)||!['classe','casa'].includes(kind))return answer({error:'Confira turma, tipo, disciplina, título e texto.'},400);
    await appendFamilyActivity([crypto.randomUUID(),year,input.className,subject,member.id,kind,title,body,'','enviada','','']);
    return answer({ok:true});
   }
   if(input.operation==='publish'&&manager){
    const index=posts.findIndex(p=>p[0]===input.id&&p[1]===String(year));
    if(index<0)return answer({error:'Atividade não encontrada.'},404);
    const post=posts[index];if(post[9]==='publicada')return answer({ok:true});
    if(post[9]!=='enviada')return answer({error:'Atividade fora da fila de aprovação.'},409);
    let ids;try{ids=resolveAudience(readAudience(post[20]),enrolled,post[2]);}catch(e){return answer({error:'A matrícula de um destinatário mudou. Peça ao professor para revisar a seleção.'},409);}
    if(!ids.length)return answer({error:'Confirme os alunos desta turma antes de publicar.'},409);
    const stamp=new Date().toISOString();
    await publishFamilyActivity(index+2,ids.map(id=>[post[0],'agenda',id,post[2],stamp]),stamp);
    return answer({ok:true});
   }
   return answer({error:'Operação não autorizada.'},403);
  }catch(err){return answer({error:manager?sheetsDiagnostic(err):'Não foi possível acessar a base da Agenda. Confira com a coordenação.'},503)}
 }
 if(action==='horarios-2027'&&(request.method==='GET'||request.method==='POST')){
  try{const result=await horariosAction({role,member,request});return answer(result,result.status||200)}
  catch(error){console.error('Falha nos horários 2027',error.message);return answer({error:'Não foi possível carregar os horários. Contate a Gestão.'},503)}
 }

 // Atendimento pedagógico — acesso restrito à Gestão e à conta individual.
 if(action==='help-list'&&request.method==='GET'){
  const result=await listHelpdesk(role,member);
  return answer(result,result.status||200);
 }
 if(action==='help-thread'&&request.method==='GET'){
  const result=await readHelpdesk(role,member,{id:url.searchParams.get('id'),ownerId:url.searchParams.get('ownerId')});
  return answer(result,result.status||200);
 }
 if(action==='help-read'&&request.method==='POST'){
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>1500)return answer({error:'Solicitação muito longa.'},413);
  let payload;try{payload=await request.json()}catch{return answer({error:'Solicitação inválida.'},400)}
  const result=await markHelpdeskRead(role,member,payload);
  return answer(result,result.status||200);
 }
 if(['help-create','help-reply'].includes(action)&&request.method==='POST'){
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},403);
  const size=Number(request.headers.get('content-length')||0);
  if(size>6000)return answer({error:'Mensagem muito longa.'},413);
  let payload;try{payload=await request.json()}catch{return answer({error:'Mensagem inválida.'},400)}
  const result=action==='help-create'?await createQuestion(role,member,payload):await replyQuestion(role,member,payload);
  if(result.error)return answer({error:result.error},result.status||400);
  if(action==='help-reply'&&role==='gestao'&&result.recipientId){
   const job=dispatchPush({title:'Resposta da Gestão Escolar',body:'Sua dúvida recebeu uma resposta. Acesse o aplicativo para consultar.',kind:'helpdesk',
    tag:'cora-helpdesk-'+String(payload.id||'').slice(0,65)},{targetUserId:result.recipientId}).catch(e=>console.warn('Notificação de resposta não enviada',e.message));
   if(context?.waitUntil)context.waitUntil(job);else await job;
  }
  return answer({ok:true,id:result.id||payload.id,at:result.at||result.createdAt,ownerId:result.ownerId||null});
 }


 if(action==='push-key'&&request.method==='GET'){
  return answer({publicKey:vapidKeys().publicKey,enabled:true});
 }
 if(action==='push-register'&&request.method==='POST'){
  if(role!=='equipe'||!member)return answer({error:'Acesso individual necessário para ativar notificações'},403);
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Requisição inválida'},400);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos'},400)}
  try{return answer(await saveRegistration(input.subscription,{userId:member.id,version:member.sessionVersion}),200)}catch(e){return answer({error:e.message},400)}
 }
 if(action==='push-remove'&&request.method==='POST'){
  if(role!=='equipe'||!member)return answer({error:'Acesso pessoal necessário para cancelar notificações'},403);
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Requisição inválida'},400);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos'},400)}
  return answer(await deleteRegistration(input.subscription,member.id),200);
 }
 if(action==='push-test'&&request.method==='POST'){
  if(role!=='equipe'||!member)return answer({error:'Acesso individual necessário para testar notificações'},403);
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Requisição inválida'},400);
  let body;try{body=await request.json()}catch{return answer({error:'Inscrição inválida'},400)}
  try{return answer(await testDevicePush(body.subscription,member.id),200)}
  catch(error){return answer({error:'O serviço push não confirmou o envio: '+error.message},502)}
 }
 if(action==='push-status'&&request.method==='GET'){
  if(role!=='gestao')return answer({error:'Apenas gestão'},403);
  return answer({devices:(await registrations()).length},200);
 }

 if(action==='accounts-policy'&&role==='gestao'){
  if(request.method==='GET')return answer(policy);
  if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Acesso negado'},403);
  const outcome=await enforceIndividualAccess();
  return outcome.error?answer({error:outcome.error},outcome.status||400):answer(outcome);
 }
 if(action==='accounts-sheet'&&role==='gestao'){
  if(request.method==='GET')return answer(await mirrorStatus());
  if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Acesso negado.'},403);
  const status=await syncEmployeesToSheets((await listEmployees()).members);
  return answer(status,status.configured&&!status.synced?502:200);
 }
 if(action==='accounts'&&role==='gestao'){
  if(request.method==='GET')return answer(await listEmployees());
  if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},400);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos.'},400)}
  const result=await manageEmployee(input,request.url);
  if(result.error)return answer({error:result.error},result.status||400);
  await queueMirror(context);
  return answer(result);
 }
 if(action==='roteiros'&&(request.method==='GET'||request.method==='POST')){
  // Identidade individual obrigatória: contas coletivas não podem escrever roteiros.
  if(role!=='gestao'&&!member)return answer({error:'Entre com seu e-mail e senha individual para acessar roteiros.'},403);
  try{
   const result=await roteiroAction({role,member,request,url});
   return result.error?answer({error:result.error},result.status||400):answer(result);
  }catch(err){console.error('Roteiros integration error',err);return answer({error:'Não foi possível acessar o módulo de roteiros.'},503);}
 }
 if(action==='gradebook'&&(request.method==='GET'||request.method==='POST')){
  if(role!=='equipe'||!member)return answer({error:'Entre na conta individual da Equipe para usar o corretor.'},403);
  try{
   const result=await gradebookAction(member,request);
   return result.error?answer({error:result.error},result.status||400):answer(result);
  }catch(error){
   console.error('Gradebook failure',error);
   return answer({error:'Não foi possível acessar o corretor de gabaritos.'},503);
  }
 }
 if(action==='team-stats'&&request.method==='GET'){
  // Somente agregados para docentes autenticados; nenhum nome, e-mail ou histórico individual.
  if(role!=='equipe'||!member)return answer({error:'Acesso individual necessário para consultar este painel.'},403);
  const result=await listEmployees(),members=Array.isArray(result.members)?result.members.filter(m=>!isDemoTeacher(m)):[];
  const norm=v=>String(v||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const group=m=>{const p=norm(m.profile);return p.startsWith('professor')?'Professores':p.includes('coorden')?'Coordenação':p.includes('funcion')?'Funcionários':'Outros'};
  const statuses=['Ativo','Pendente','Suspenso','Desativado'];
  const byStatus=statuses.map(label=>({label,count:members.filter(m=>m.status===label).length}));
  const other=members.filter(m=>!statuses.includes(m.status)).length;
  if(other)byStatus.push({label:'Outros',count:other});
  const profiles=['Professores','Coordenação','Funcionários','Outros'].map(label=>({label,count:members.filter(m=>group(m)===label).length})).filter(x=>x.count>0);
  const tracked=members.filter(m=>Number.isSafeInteger(m.accessCount)&&m.accessCount>=0);
  return answer({total:members.length,teachers:members.filter(m=>group(m)==='Professores').length,
    active:byStatus.find(x=>x.label==='Ativo').count,pending:byStatus.find(x=>x.label==='Pendente').count,
    monitoredLogins:tracked.length?tracked.reduce((sum,m)=>sum+m.accessCount,0):null,
    trackedAccounts:tracked.length,statuses:byStatus,profiles,updatedAt:new Date().toISOString()});
 }
 if(action==='delivery-profile'&&request.method==='GET'){
  if(role!=='equipe'||!member)return answer({identified:false,statuses:{}});
  const year=schoolYear(url.searchParams.get('year'))||YEAR;
  return answer({identified:true,name:member.name,email:member.email,statuses:await statuses(member,year)});
 }
 if(action==='delivery-mark'&&request.method==='POST'){
  if(role!=='equipe'||!member)return answer({error:'Acesso pessoal necessário.'},403);
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Solicitação inválida.'},400);
  let input;try{input=await request.json()}catch{return answer({error:'Dados inválidos.'},400)}
  const result=await markDelivery(member,input,async(year,stage)=>{
   const store=getStore('cora-calendar-publications');
   let pub=await store.get(publishedKey(year),{type:'json',consistency:'strong'});
   if(year===2026)pub=includeOfficial2026Deliveries(pub);
   return Boolean(pub?.events?.some(e=>e.assessmentDelivery===true&&Number(e.stageNumber)===stage));
  });
  return result.error?answer({error:result.error},result.status||400):answer(result);
 }
 const store=getStore('cora-calendar-publications');

 if(action==='state'&&request.method==='GET'){
  const year=schoolYear(url.searchParams.get('year')||YEAR);
  if(!year)return answer({error:'Ano letivo inválido'},400);
  // Migração de implantação autorizada, sem aceitar alterações de clientes sem permissão.
  if(year===2027&&context?.deploy?.context==='production'){
   try{await initialize2027(store)}catch(error){console.error('CORA_PLANEJAMENTO_2027_MIGRACAO_FALHA',error.message)}
  }
  if((year===2026||year===2027)&&context?.deploy?.context==='production'){
   try{await publishManualNotice(store)}catch(error){console.error('CORA_MANUAL_AVISO_FALHA',error.message)}
  }
  const yearsStored=await store.get('published-years',{type:'json',consistency:'strong'});
  const availableYears=Array.from(new Set([2026,...(Array.isArray(yearsStored)?yearsStored:[]).filter(schoolYear)])).sort((a,b)=>a-b);
  let state=await store.get(publishedKey(year),{type:'json',consistency:'strong'});
  if((year===2026||state)&&Number(state?.birthdaySeedVersion||0)<BIRTHDAY_SEED_VERSION){
    state=migrateBirthdays(state);
    await store.setJSON(publishedKey(year),state);
  }
  if(state&&!Array.isArray(state.stages))state={...state,stages:year===2026?STAGES_2026:stagesFor([],year)};
  // Repara publicações antigas em tempo de leitura sem mexer em comunicados ou em anos posteriores.
  if(year===2026){state=includeOfficial2026Deliveries(state);const corrected=reconcileResults2026(state,year);if(corrected!==state){state=corrected;await store.setJSON(publishedKey(year),state);}}
  // Elimina o Carnaval falso que 2026 importou para 15–17/02/2027.
  // A Equipe recebe a leitura saneada mesmo com o aplicativo antigo instalado.
  if(state&&year===2027){
   const fixed=reconcileCarnaval2027(state.events,year);
   if(fixed.removed.length){
    const before=state;
    state={...state,events:fixed.events};
    if(role==='gestao'){
     // Backup da publicação original para auditoria e reversibilidade.
     const backupKey='backup-carnaval-2027-before-fix';
     const previousBackup=await store.get(backupKey,{type:'json',consistency:'strong'});
     if(!previousBackup)await store.setJSON(backupKey,{
      at:new Date().toISOString(),year,previousPublication:before,
      removedEventIds:fixed.removed.map(e=>String(e.id||''))
     });
     await store.setJSON(publishedKey(year),state);
    }
   }
  }
  return answer({role,year,availableYears,publication:state});
 }
 if(action==='publish'&&request.method==='POST'){
  if(role!=='gestao')return answer({error:'Apenas a Gestão pode publicar.'},403);
  if(request.headers.get('x-cora-request')!=='portal')return answer({error:'Requisição inválida'},400);
  const size=Number(request.headers.get('content-length')||0);
  if(size>420000)return answer({error:'Publicação muito grande'},413);
  let input;try{input=await request.json()}catch{return answer({error:'JSON inválido'},400)}
  const year=schoolYear(input.year||YEAR);if(!year)return answer({error:'Ano letivo inválido'},400);
  if(!Array.isArray(input.events)||!Array.isArray(input.notices)||input.events.length>5000||input.notices.length>300)return answer({error:'Dados inválidos'},400);
  const parsedEvents=input.events.map(cleanEvent).filter(e=>validISO(e.date,year)&&e.id&&e.title);
  if(parsedEvents.length!==input.events.length)return answer({error:'Eventos com datas inválidas ou de outro ano: revise o calendário.'},400);
  // Impede a republicação futura dos dias falsos a partir de rascunhos antigos.
  const {events:incomingEvents,removed:removedCarnaval}=reconcileCarnaval2027(parsedEvents,year);
  let notices=input.notices.map(cleanNotice).filter(n=>n.id&&n.title);
  if(input.birthdays!==undefined&&(!Array.isArray(input.birthdays)||input.birthdays.length>500))return answer({error:'Aniversariantes inválidos'},400);
  const previous=await store.get(publishedKey(year),{type:'json',consistency:'strong'});
  let planning2027=year===2027?previous?.planning2027:null;
  const savingPlan=year===2027&&input.planning2027!==undefined;
  if(savingPlan){
   if((input.planningExpected??null)!==(previous?.updatedAt??null))return answer({error:'A publicação foi alterada. Recarregue o planejamento antes de salvar.'},409);
   try{planning2027=normalizePlan(input.planning2027)}catch(error){return answer({error:error.message},400)}
   // Mantém uma cópia da publicação anterior à primeira importação.
   if(!previous?.planning2027&&previous){
    const backupKey='backup-planejamento-2027-before-v21';
    if(!await store.get(backupKey,{type:'json',consistency:'strong'}))await store.setJSON(backupKey,previous);
   }
   // Não substitui comunicados, projetos ou aniversários já publicados.
   const byNotice=new Map((previous?.notices||[]).map(n=>[n.id,n]));
   for(const n of notices)byNotice.set(n.id,n);
   if(!byNotice.has('cora-planejamento-2027-publicado-v21'))byNotice.set('cora-planejamento-2027-publicado-v21',cleanNotice({
    id:'cora-planejamento-2027-publicado-v21',title:'Calendário Pedagógico 2027 atualizado!',
    body:'Professores, o planejamento pedagógico de 2027 está disponível na Agenda do Cora Connect. Consultem etapas, avaliações, prazos de entrega, revisões, simulados e eventos institucionais. As datas propostas estão identificadas e poderão ser ajustadas conforme orientação da Coordenação Pedagógica.',
    type:'Informativo',publishAt:'',expiresAt:'',eventDate:'',leadDays:0
   }));
   notices=[...byNotice.values()];
  }else if(planning2027){
   const prior=(previous?.notices||[]).find(n=>n.id==='cora-planejamento-2027-publicado-v21');
   if(prior&&!notices.some(n=>n.id===prior.id))notices.push(prior);
  }
  // A publicação nova nunca perde o histórico das quatro entregas oficiais de 2026.
  // Dados enviados agora pela Gestão prevalecem; em seguida vêm edições já publicadas;
  // só então completamos IDs inexistentes com as datas oficiais originais.
  let events=year===2026?includeOfficial2026Deliveries({events:[...incomingEvents,
    ...(previous?.events||[]).filter(e=>e.assessmentDelivery===true&&
      /^cora-entrega-avaliacoes-2026-[1-4]$/.test(String(e.id||''))&&
      !incomingEvents.some(n=>n.id===e.id))]})?.events||incomingEvents:incomingEvents;
  if(planning2027){try{events=mergePlanEvents(savingPlan?(previous?.events||incomingEvents):events,planning2027).map(cleanEvent)}catch(error){return answer({error:error.message},400)}}
  const legacy=year===2026?previous:await store.get(publishedKey(2026),{type:'json',consistency:'strong'});
  const baseBirthdays=input.birthdays===undefined?(Array.isArray(legacy?.birthdays)?legacy.birthdays:DEFAULT_BIRTHDAYS):input.birthdays.map(cleanBirthday).filter(validBirthday);
  // Um novo ano inicia sua própria versão da lista, sem bloquear importações de 2027+.
  const migrated=migrateBirthdays({...legacy,birthdays:baseBirthdays,birthdaySeedVersion:Number(previous?.birthdaySeedVersion||0)});
  const birthdays=migrated.birthdays.filter((b,i,a)=>a.findIndex(p=>p.id===b.id)===i).sort((a,b)=>a.month-b.month||a.day-b.day||a.name.localeCompare(b.name,'pt-BR'));
  const projects=Array.from({length:12},(_,i)=>(Array.isArray(input.projects?.[i])?input.projects[i]:previous?.projects?.[i]||[])
    .slice(0,80).map(x=>str(x,170)).filter(Boolean));
  const stages=planning2027?stagesForPlan(planning2027):stagesFor(input.stages??(previous?.stages||(year===2026?STAGES_2026:[])),year);
  if(stages.some(st=>(!planning2027&&Boolean(st.start)!==Boolean(st.end))||(st.start&&st.end&&st.start>st.end)))return answer({error:'Etapa com início e fim inconsistentes'},400);
  const state=reconcileResults2026({year,updatedAt:new Date().toISOString(),events,notices,birthdays,stages,projects,birthdaySeedVersion:BIRTHDAY_SEED_VERSION,config:{defaultLeadDays:Math.max(0,Math.min(30,Number(input.config?.defaultLeadDays??3)))}},year);
  if(planning2027)state.planning2027=planning2027;
  await store.setJSON(publishedKey(year),state);
  const previousYears=await store.get('published-years',{type:'json',consistency:'strong'});
  const years=Array.from(new Set([2026,year,...(Array.isArray(previousYears)?previousYears:[]).filter(schoolYear)])).sort((a,b)=>a-b);
  await store.setJSON('published-years',years);
  const sentStats={registered:0,sent:0,failed:0,expired:0,notices:0};
  const oldNotices=new Map((previous?.notices||[]).map(n=>[String(n.id),n]));
  const now=Date.now();
  for(const notice of state.notices){
   if(year===2026&&notice.id===MANUAL_NOTICE_ID)continue;
   if(notice.publishAt&&Date.parse(notice.publishAt+'-03:00')>now)continue;
   const old=oldNotices.get(String(notice.id));
   if(old&&old.title===notice.title&&old.body===notice.body&&old.publishAt===notice.publishAt)continue;
   const id=deliveryId('notice',year,notice.id,notice.title+'|'+notice.body+'|'+notice.publishAt);
   if(await hasDelivered(id))continue;
   try{
    const stats=await dispatchPush({title:notice.title,body:notice.body,year,tag:'notice-'+notice.id,
      urgent:notice.type==='Urgente',kind:'notice'});
    sentStats.registered=stats.registered;
    sentStats.sent+=stats.sent;sentStats.failed+=stats.failed;sentStats.expired+=stats.expired;
    // Um cadastro ativo não equivale a envio aceito pelo provedor push.
    if(stats.sent>0){await markDelivered(id,{...stats,year,kind:'notice'});sentStats.notices++}
   }catch(error){console.error('Falha ao enviar push da Gestão',error.message)}
  }
  return answer({ok:true,year,availableYears:years,updatedAt:state.updatedAt,push:sentStats,
   fixedCarnavalEvents:removedCarnaval.length,
   counts:{events:state.events.length,notices:state.notices.length,birthdays:birthdays.length,stages:stages.filter(x=>x.start&&x.end).length}});
 }
 return answer({error:'Recurso inexistente'},404);
}
export const config={path:'/calendario-anual/api'};
