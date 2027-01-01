import {getStore} from '@netlify/blobs';

const portraits=()=>getStore({name:'cora-teacher-portraits',consistency:'strong'});
export async function readPortraits(ids){
 const unique=[...new Set(ids.filter(Boolean))];
 return Object.fromEntries((await Promise.all(unique.map(async id=>[id,await portraits().get(id)]))).filter(([,photo])=>photo));
}

export async function teacherPortrait(member,request){
 if(!member || member.profile!=='Professor')return {eligible:false};
 return profilePhoto(portraits(),member.id,request);
}
export const studentPhotos=()=>getStore({name:"cora-student-portraits",consistency:"strong"});
export async function profilePhoto(db,id,request){
 if(request.method==='GET')return {eligible:true,photo:await db.get(id)};
 if(request.method!=='POST'||request.headers.get('x-cora-request')!=='portal')return {status:403,error:'Solicitação inválida.'};
 const raw=await request.text();
 if(raw.length>50000)return {status:413,error:'Foto muito grande.'};
 const {photo}=JSON.parse(raw);
 if(photo===null){await db.delete(id);return {ok:true};}
 if(typeof photo!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo))return {status:400,error:'Formato de foto inválido.'};
 const bytes=Buffer.from(photo.split(',')[1],'base64');
 if(bytes.length<4||bytes.readUInt16BE(0)!==0xffd8||bytes.readUInt16BE(bytes.length-2)!==0xffd9)return {status:400,error:'Foto inválida.'};
 await db.set(id,photo);
 return {ok:true};
}

export function classSchedule(data,className){
 const id=data.classes.indexOf(className);
 if(id<0)return null;
 const lessons=data.lessons.filter(l=>l.classId===id).sort((a,b)=>a.day-b.day||a.start-b.start);
 const teachers={};
 for(const {groupKey} of lessons){
  const group=data.groups.find(g=>g.key===groupKey);
  teachers[groupKey]={name:group?.name||'A cadastrar',photo:data.photos?.[group?.portraitId]||null};
 }
 return {lessons,teachers};
}
