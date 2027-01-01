import webpush from 'web-push';
import {getStore} from '@netlify/blobs';
import {fingerprint,vapidKeys,hasDelivered,markDelivered,deliveryId} from './cora-push-core.mjs';
const devices=()=>getStore({name:'cora-student-devices',consistency:'strong'});
export async function registerStudentDevice(uid,sub){
 const url=new URL(sub.endpoint);
 if(url.protocol!=='https:'||url.username||url.password||url.port||
 !/^(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(url.hostname)||
 !/^[\w-]{87}$/.test(sub.keys?.p256dh||'')||!/^[\w-]{22}$/.test(sub.keys?.auth||''))throw Error('Inscrição inválida');
 await devices().setJSON(fingerprint(sub),{uid,sub});
}
export async function sendStudentReminders(notices,date,title='Meu Cora · Aulas de amanhã'){
 const db=devices(),vapidDetails=vapidKeys();
 for await(const page of db.list({paginate:true})){
  for(const {key} of page.blobs){
   const record=await db.get(key,{type:'json'}),notice=notices.get(record?.uid);
   if(!notice)continue;
   const tag=deliveryId('student-evening',2027,key,date);
   if(await hasDelivered(tag))continue;
   try{
    await webpush.sendNotification(record.sub,JSON.stringify({title,body:notice,tag,url:'./',kind:'reminder',year:2027}),{vapidDetails,TTL:14400,timeout:4500});
    await markDelivered(tag,{date});
   }catch(e){if(e.statusCode===410||e.statusCode===404)await db.delete(key);}
  }
 }
}
