/* Netlify Scheduled Function — avisos futuros e lembretes por antecedência.
 * Executa a cada 30 min (UTC), sem acesso público por URL. */
import {getStore} from '@netlify/blobs';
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
export default async function handler(request,context){
 if(!process.env.CORA_SESSION_SECRET)return;
 const store=publicationStore(),{day,hour,minute}=todayInFortaleza();
 if(context?.deploy?.context==='production'){try{await initialize2027(store)}catch(e){console.error('CORA_PLANEJAMENTO_2027_MIGRACAO_FALHA',e.message)}}
 const years=await store.get('published-years',{type:'json',consistency:'strong'});
 if(!Array.isArray(years))return;
 // No mesmo dia, enviar lembretes por volta das 9h; cada item tem chave de deduplicação.
 const dailyReminder=hour===9&&minute<=35;
 for(const year of years.filter(y=>Number.isInteger(y)&&y>=2026&&y<=2099).slice(-8)){
  let data=await store.get('published-'+year,{type:'json',consistency:'strong'});
  if(!data)continue;
  const corrected=reconcileResults2026(data,year);if(corrected!==data){data=corrected;await store.setJSON('published-'+year,data);}
  const pending=[];
  for(const n of data.notices||[]){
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
