// Horários semanais de 2027. Dados iniciais fornecidos pela Gestão via ambiente protegido.
import {getStore} from '@netlify/blobs';
import {gunzipSync} from 'node:zlib';
import {listScheduleMembers} from './cora-team-auth.mjs';
const DAYS=['Segunda','Terça','Quarta','Quinta','Sexta'];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
let seed;
function base(){
 if(seed)return seed;
 const encoded=process.env.CORA_HORARIOS_2027_BASE;
 if(!encoded)throw Error('Base de horários não configurada.');
 const b=JSON.parse(gunzipSync(Buffer.from(encoded,'base64')).toString('utf8'));
 if(!Array.isArray(b.c)||b.c.length!==7||!Array.isArray(b.l)||b.l.length!==168||!Array.isArray(b.g))throw Error('Base de horários inválida.');
 seed={classes:b.c,groups:b.g.map(([key,name,vacancy])=>({key,name:key==='docente:eloane'?'Erilania':name,vacancy:!!vacancy})),
  lessons:b.l.map(([classId,day,start,end,subject,groupKey])=>({classId,day,start,end,subject,groupKey}))};
 return seed;
}
const store=()=>getStore({name:'cora-horarios-2027',consistency:'strong'});
function defaultMember(g,members){
 if(g.vacancy||!g.name)return null;
 const n=norm(g.name);
 const matches=members.filter(m=>norm(m.name)===n||norm(m.name).startsWith(n+' '));
 return matches.length===1?matches[0]:null;
}
export async function horariosAction({role,member,request}){
 const data=base(), db=store();
 const saved=await db.get('state',{type:'json',consistency:'strong'})||{published:{},draft:null,updatedAt:null};
 const members=await listScheduleMembers();
 if(request.method==='POST'){
  if(role!=='gestao')return {error:'Apenas a Gestão pode alterar horários.',status:403};
  const raw=await request.text();
  if(raw.length>20000)return {error:'Dados muito extensos.',status:413};
  let input;try{input=JSON.parse(raw)}catch{return {error:'Dados inválidos.',status:400}}
  if(input.action==='save'){
   const changes=input.assignments;
   if(!changes||typeof changes!=='object'||Array.isArray(changes))return {error:'Atribuições inválidas.',status:400};
   const keys=new Set(data.groups.map(g=>g.key)), ids=new Set(members.map(m=>m.id));
   const next={...(saved.draft||saved.published||{})};
   for(const [k,id] of Object.entries(changes)){
    if(!keys.has(k)||(id!==null&&(typeof id!=='string'||!ids.has(id))))return {error:'Professor ou disciplina inválidos.',status:400};
    next[k]=id;
   }
   saved.draft=next;
  }else if(input.action==='publish'){
   if(!saved.draft)return {error:'Salve um rascunho primeiro.',status:400};
   await db.setJSON('backup-'+Date.now(),{published:saved.published,updatedAt:saved.updatedAt});
   saved.published=saved.draft;saved.draft=null;saved.updatedAt=new Date().toISOString();
  }else return {error:'Ação inválida.',status:400};
  await db.setJSON('state',saved);
 }else if(request.method!=='GET')return {error:'Método inválido.',status:405};
 const editing=role==='gestao', overrides={...(editing?(saved.draft||saved.published||{}):(saved.published||{}))};
 // Corrige vínculos antigos com a grafia incorreta apenas em Projeto de Vida.
 const oldId=overrides['docente:eloane'];
 const oldMember=members.find(m=>m.id===oldId);
 if(oldMember&&/^eloane(?: |$)/.test(norm(oldMember.name)))delete overrides['docente:eloane'];
 const groups=data.groups.map(g=>{
  const explicit=Object.prototype.hasOwnProperty.call(overrides,g.key);
  const assigned=explicit?members.find(m=>m.id===overrides[g.key])||null:defaultMember(g,members);
  const name=assigned?.name||(explicit?'':g.name);
  const lessons=data.lessons.filter(l=>l.groupKey===g.key);
  return {key:g.key,name,vacancy:g.vacancy,assignedId:editing?(assigned?.id||null):undefined,
   subjects:[...new Set(lessons.map(l=>l.subject))],classes:[...new Set(lessons.map(l=>data.classes[l.classId]))]};
 });
 const personalKeys=member?groups.filter(g=>{
  if(Object.prototype.hasOwnProperty.call(overrides,g.key))return overrides[g.key]===member.id;
  return defaultMember(data.groups.find(x=>x.key===g.key),members)?.id===member.id;
 }).map(g=>g.key):[];
 return {classes:data.classes,days:DAYS,lessons:data.lessons,groups,personalKeys,
  ...(editing?{members,hasDraft:!!saved.draft}:{}),updatedAt:saved.updatedAt};
}
