// Individual employee authorization for Cora Calendar.
// Google Sheets is an administrative roster; it is not an authorization or password database.
import { getStore } from '@netlify/blobs';
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { deleteUserRegistrations } from './cora-push-core.mjs';
import {isDemoTeacher} from './cora-demo-account.mjs';

const STORE='cora-calendar-team-accounts-v1';
const COOKIE='cora_portal_session';
const cookieFlags='Path=/calendario-anual/; HttpOnly; Secure; SameSite=Strict';
const db=()=>getStore(STORE);
const activity=()=>getStore('cora-calendar-team-activity-v1');
const deliveries=()=>getStore('cora-calendar-team-deliveries-v1');
const digest=x=>createHash('sha256').update(String(x||'')).digest('hex');
const secureEqual=(a,b)=>{
 const aa=Buffer.from(digest(a),'hex'),bb=Buffer.from(digest(b),'hex');
 return timingSafeEqual(aa,bb);
};
const emailOf=v=>String(v||'').trim().toLowerCase();
const validEmail=e=>e.length<=180&&/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const keyFor=email=>'member-'+digest(emailOf(email));
const securePassword=p=>typeof p==='string'&&p.length>=10&&p.length<=120&&/[A-Za-zÀ-ÿ]/.test(p)&&/[0-9]/.test(p);
const derive=(password,salt)=>scryptSync(password,salt,32).toString('hex');
const VALID_SEGMENTS=['Educação Infantil','Ensino Fundamental I','Ensino Fundamental II','Ensino Médio','Administrativo'];
const parseSegments=value=>{
 let values=Array.isArray(value)?value:typeof value==='string'?value.split(/\s*\+\s*/):[];
 if(values.length===1&&values[0]==='Ensino Fundamental')values=['Ensino Fundamental I','Ensino Fundamental II'];
 if(values.length===1&&values[0]==='Todos')return ['Todos'];
 if(!values.length||values.length>VALID_SEGMENTS.length||values.some(v=>!VALID_SEGMENTS.includes(v))||
    new Set(values).size!==values.length)return null;
 return VALID_SEGMENTS.filter(s=>values.includes(s));
};
const segmentsOf=record=>parseSegments(record.segments||record.segment)||[];
const segmentsLabel=values=>values.join(' + ');
const publicMember=r=>({id:r.id,name:r.name,email:r.email,profile:r.profile,demoAccount:isDemoTeacher(r),segment:r.segment,segments:segmentsOf(r),status:r.status,
 activatedAt:r.activatedAt||'',lastLogin:r.lastLogin||'',updatedAt:r.updatedAt||''});
const error=(message,status=400)=>({error:message,status});
const account=async id=>/^member-[0-9a-f]{64}$/.test(String(id||''))?
 db().get(id,{type:'json',consistency:'strong'}):null;
function signedSession(record,secret){
 const json={role:'equipe',uid:record.id,ver:record.sessionVersion,exp:Date.now()+12*3600e3,nonce:randomBytes(10).toString('hex')};
 const body=Buffer.from(JSON.stringify(json)).toString('base64url');
 const sig=createHmac('sha256',secret).update(body).digest('base64url');
 return COOKIE+'='+body+'.'+sig+'; Max-Age=43200; '+cookieFlags;
}
export async function currentMember(request,secret){
 const cookies=request.headers.get('cookie')||'',match=cookies.match(/(?:^|;\s*)cora_portal_session=([^;]+)/);
 if(!match)return null;
 const [body,sig]=match[1].split('.');if(!body||!sig)return null;
 const valid=createHmac('sha256',secret).update(body).digest('base64url');
 if(!secureEqual(sig,valid))return null;
 try{
  const p=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
  if(p.role!=='equipe'||p.exp<=Date.now()||!Number.isInteger(p.ver))return null;
  const r=await account(p.uid);
  return r&&r.status==='Ativo'&&r.sessionVersion===p.ver?r:null;
 }catch{return null}
}
export async function statuses(record,year){
 const result={},personal=await deliveries().get(record.id,{type:'json',consistency:'strong'})||{};
 for(let n=1;n<=4;n++){
  const item=personal?.[year+'-'+n];
  if(item&&['entregue','nao_entregou'].includes(item.status))result[n]={status:item.status,updatedAt:item.updatedAt};
 }
 return result;
}
export async function loginEmployee(input,secret){
 const email=emailOf(input.email),password=String(input.password||'');
 if(!validEmail(email)||password.length>120)return error('E-mail ou senha inválidos.',401);
 const r=await account(keyFor(email));
 if(!r||r.status!=='Ativo'||!r.salt||!r.passwordHash)return error('Conta não autorizada ou credenciais incorretas.',401);
 const authState=await activity().get(r.id,{type:'json',consistency:'strong'})||{};
 if(Date.parse(authState.lockedUntil||'')>Date.now())return error('Muitas tentativas. Tente novamente em alguns minutos.',429);
 const got=Buffer.from(derive(password,r.salt),'hex'),expected=Buffer.from(r.passwordHash,'hex');
 if(got.length!==expected.length||!timingSafeEqual(got,expected)){
  const count=(Number(authState.failedLogins)||0)+1;
  await activity().setJSON(r.id,{...authState,failedLogins:count>=7?0:count,
   lockedUntil:count>=7?new Date(Date.now()+10*60*1000).toISOString():''});
  return error('Conta não autorizada ou credenciais incorretas.',401);
 }
 const validNow=await account(r.id);
 if(validNow?.status!=='Ativo'||validNow.sessionVersion!==r.sessionVersion)return error('Conta suspensa ou desativada.',401);
 const accessedAt=new Date().toISOString();
 await activity().setJSON(r.id,{...authState,lastLogin:accessedAt,
  firstAccessAt:authState.firstAccessAt||accessedAt,
  accessCount:(Number.isSafeInteger(authState.accessCount)?authState.accessCount:0)+1,
  trackingStartedAt:authState.trackingStartedAt||accessedAt,
  failedLogins:0,lockedUntil:''});
 return {ok:true,role:'equipe',member:publicMember(validNow),cookie:signedSession(validNow,secret)};
}
export async function activateEmployee(input,secret){
 const email=emailOf(input.email),code=String(input.code||''),password=String(input.password||'');
 if(!validEmail(email)||!securePassword(password)||code.length<32||code.length>100)
  return error('Informe e-mail, convite válido e senha com pelo menos 10 caracteres, letras e números.');
 const r=await account(keyFor(email));
 if(!r||r.status!=='Pendente'||!r.inviteHash||!secureEqual(digest(code),r.inviteHash)||Date.parse(r.inviteExpiresAt)<Date.now())
  return error('Convite inválido ou expirado. Solicite outro à Gestão.',401);
 const salt=randomBytes(16).toString('hex'),now=new Date().toISOString();
 const updated={...r,status:'Ativo',salt,passwordHash:derive(password,salt),inviteHash:'',inviteExpiresAt:'',
  sessionVersion:(r.sessionVersion||0)+1,activatedAt:now,updatedAt:now,resetHash:'',resetExpiresAt:''};
 await db().setJSON(r.id,updated);
 const previous=await activity().get(r.id,{type:'json',consistency:'strong'})||{};
 await activity().setJSON(r.id,{...previous,firstAccessAt:previous.firstAccessAt||now,
   lastLogin:now,accessCount:(Number.isSafeInteger(previous.accessCount)?previous.accessCount:0)+1,
   trackingStartedAt:previous.trackingStartedAt||now,failedLogins:0,lockedUntil:''});
 return {ok:true,role:'equipe',member:publicMember(updated),cookie:signedSession(updated,secret)};
}
/**
 * Reset autorizado pela Gestão, sem apagar histórico ou mudar o status de conta ativa.
 * A senha antiga continua válida até o novo segredo ser confirmado.
 * O token aleatório só é armazenado como hash e expira em 24 horas.
 */
export async function resetEmployeePassword(input,secret){
 const email=emailOf(input?.email),code=String(input?.code||''),password=input?.password;
 if(!validEmail(email)||code.length<32||code.length>100||!securePassword(password))
  return error('Link inválido ou senha fora dos requisitos (mínimo 10 caracteres, com letras e números).');
 const record=await account(keyFor(email));
 if(!record||record.status!=='Ativo'||!record.resetHash||
    !secureEqual(digest(code),record.resetHash)||Date.parse(record.resetExpiresAt||'')<=Date.now())
  return error('Link de recuperação inválido ou expirado. Peça outro à Coordenação.',401);
 const now=new Date().toISOString(),salt=randomBytes(16).toString('hex');
 const updated={...record,salt,passwordHash:derive(password,salt),
  resetHash:'',resetExpiresAt:'',resetAt:now,
  sessionVersion:(record.sessionVersion||0)+1,updatedAt:now};
 await db().setJSON(record.id,updated);
 const oldAudit=await activity().get(record.id,{type:'json',consistency:'strong'})||{};
 await activity().setJSON(record.id,{...oldAudit,failedLogins:0,lockedUntil:'',passwordResetAt:now});
 // Os aparelhos antigos devem inscrever novamente suas notificações.
 await deleteUserRegistrations(record.id);
 return {ok:true,role:'equipe',member:publicMember(updated),
  cookie:signedSession(updated,secret)};
}

export async function accessPolicy(){
 const stored=await db().get('access-policy',{type:'json',consistency:'strong'});
 return {enforced:stored?.enforced===true,updatedAt:stored?.updatedAt||''};
}
export async function enforceIndividualAccess(){
 const index=await db().get('member-index',{type:'json',consistency:'strong'})||[];
 const accounts=await Promise.all((Array.isArray(index)?index:[]).map(account));
 const active=accounts.filter(u=>u?.status==='Ativo').length;
 if(active<1)return error('Ative pelo menos uma conta individual antes de bloquear a senha coletiva.',409);
 const p={enforced:true,updatedAt:new Date().toISOString(),activeAtCutover:active};
 await db().setJSON('access-policy',p);
 return {ok:true,...p};
}
export async function listEmployees(){
 const ids=await db().get('member-index',{type:'json',consistency:'strong'})||[];
 const records=await Promise.all((Array.isArray(ids)?ids:[]).slice(0,400).map(account));
 const members=await Promise.all(records.filter(Boolean).map(async r=>{
  const audit=await activity().get(r.id,{type:'json',consistency:'strong'})||{};
  return {...publicMember(r),lastLogin:audit.lastLogin||'',firstAccessAt:audit.firstAccessAt||'',
    accessCount:Number.isSafeInteger(audit.accessCount)?audit.accessCount:null,
    trackingStartedAt:audit.trackingStartedAt||'',
    accessHistoryIncomplete:Boolean(audit.lastLogin&&!Number.isSafeInteger(audit.accessCount))};
 }));
 return {members:members.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))};
}
export async function manageEmployee(input,baseUrl){
 const email=emailOf(input.email),operation=String(input.operation||'create');
 if(!validEmail(email))return error('E-mail inválido.');
 const id=keyFor(email),existing=await account(id),now=new Date().toISOString();
 const selected=parseSegments(input.segments??input.segment);
 if(operation==='create'){
  if(existing)return error('E-mail já cadastrado. Utilize Reemitir convite.',409);
  if(!String(input.name||'').trim()||String(input.name).trim().length<5||
     !['Professor','Coordenação','Funcionário'].includes(input.profile)||!selected)
   return error('Preencha nome completo, perfil e segmento válidos.');
 }else if(!existing)return error('Conta não localizada.',404);
 if(operation==='resetPassword'){
  if(existing.status!=='Ativo')return error('A recuperação só está disponível para contas ativas. Regularize a situação da conta primeiro.',409);
  const code=randomBytes(32).toString('base64url');
  const expiresAt=new Date(Date.now()+24*60*60*1000).toISOString();
  const updated={...existing,resetHash:digest(code),resetExpiresAt:expiresAt,resetRequestedAt:now,updatedAt:now};
  await db().setJSON(id,updated);
  const origin=new URL(baseUrl).origin;
  return {ok:true,member:publicMember(updated),
   resetUrl:origin+'/calendario-anual/#redefinir='+encodeURIComponent(code)+'&email='+encodeURIComponent(email),
   expiresAt};
 }
 if(operation==='create'||operation==='reinvite'){
  if(existing&&existing.status==='Desativado')return error('Reative a conta antes de emitir convite.');
  const code=randomBytes(32).toString('base64url'),expiry=new Date(Date.now()+7*86400000).toISOString();
  const base=existing||{id,email,name:String(input.name).trim().slice(0,100),profile:input.profile,segment:segmentsLabel(selected),segments:selected,
    statuses:{},createdAt:now,sessionVersion:0};
  const updated={...base,status:'Pendente',salt:'',passwordHash:'',inviteHash:digest(code),inviteExpiresAt:expiry,resetHash:'',resetExpiresAt:'',
    sessionVersion:(base.sessionVersion||0)+1,updatedAt:now};
  await db().setJSON(id,updated);
  const ids=await db().get('member-index',{type:'json',consistency:'strong'})||[];
  if(!ids.includes(id))await db().setJSON('member-index',[...ids,id].slice(0,400));
  await deleteUserRegistrations(id);
  const origin=new URL(baseUrl).origin;
  return {ok:true,member:publicMember(updated),inviteUrl:origin+'/calendario-anual/#ativar='+encodeURIComponent(code)+'&email='+encodeURIComponent(email),expiresAt:expiry};
 }
 if(operation==='updateName'){
  const name=typeof input.name==='string'?input.name.trim().replace(/\s+/g,' '):'';
  if(name.length<5||name.length>100||/[\u0000-\u001f\u007f]/.test(name))return error('Informe o nome completo (5 a 100 caracteres).');
  if(name===existing.name)return {ok:true,member:publicMember(existing)};
  const updated={...existing,name,updatedAt:now};
  await db().setJSON(id,updated);
  return {ok:true,member:publicMember(updated)};
 }
 if(operation==='updateSegments'){
  if(!selected)return error('Marque um ou mais segmentos válidos.');
  const updated={...existing,segments:selected,segment:segmentsLabel(selected),updatedAt:now};
  await db().setJSON(id,updated);
  return {ok:true,member:publicMember(updated)};
 }
 if(!['suspend','disable','enable'].includes(operation))return error('Operação inválida.');
 const next={suspend:'Suspenso',disable:'Desativado',enable:'Pendente'}[operation];
 const updated={...existing,status:next,sessionVersion:(existing.sessionVersion||0)+1,
    inviteHash:'',inviteExpiresAt:'',resetHash:'',resetExpiresAt:'',updatedAt:now};
 await db().setJSON(id,updated);
 await deleteUserRegistrations(id);
 return {ok:true,member:publicMember(updated)};
}
export async function markDelivery(member,input,isPublished){
 const year=Number(input.year),stage=Number(input.stage),status=String(input.status||'');
 if(!Number.isInteger(year)||year<2026||year>2099||![1,2,3,4].includes(stage)||!['entregue','nao_entregou'].includes(status))
   return error('Ano, etapa ou situação inválidos.');
 if(!await isPublished(year,stage))return error('Entrega não publicada pela Gestão.',409);
 const now=new Date().toISOString(),personal=await deliveries().get(member.id,{type:'json',consistency:'strong'})||{};
 personal[year+'-'+stage]={status,updatedAt:now};
 await deliveries().setJSON(member.id,personal);
 return {ok:true,name:member.name,stage,status,updatedAt:now,statuses:await statuses(member,year)};
}

// Minimal roster for timetable assignment. Never return credentials or session data.
export async function listScheduleMembers(){
 const ids=await db().get('member-index',{type:'json',consistency:'strong'})||[];
 const rows=await Promise.all((Array.isArray(ids)?ids:[]).slice(0,400).map(account));
 return rows.filter(r=>r&&!isDemoTeacher(r)&&['Ativo','Pendente'].includes(r.status))
  .map(r=>({id:r.id,name:r.name,status:r.status})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
