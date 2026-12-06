// Retificação oficial da coordenação de 06/12/2026; manter o ID histórico.
export const RESULTS_ID='oficial-2026-12-08-05';
export const RESULTS_DATE='2026-12-09';
export const RESULTS_NOTE='Entrega de resultados — quarta-feira, 09/12/2026, das 13h às 17h.';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const isResultsEvent=e=>e?.id===RESULTS_ID||(['2026-12-08','2026-12-09'].includes(e?.date)&&/entrega.*resultad|resultados finais/.test(norm(e?.title)));
export function correctResultsEvents(events=[]){
 const existing=events.find(e=>e?.id===RESULTS_ID)||events.find(isResultsEvent)||{};
 const entry={...existing,id:RESULTS_ID,date:RESULTS_DATE,title:'Entrega de resultados',type:'Reunião',time:'13:00',duration:240,notes:RESULTS_NOTE,audience:'Todos'};
 return [...events.filter(e=>!isResultsEvent(e)),entry].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
}
export const resultsNotice={id:'cora-retificacao-resultados-2026-12-09',title:'Retificação — entrega de resultados',body:'A entrega de resultados será na quarta-feira, 09/12/2026, das 13h às 17h. A data anterior, 08/12, foi retificada. Equipe pedagógica, atualizem suas agendas.',type:'Urgente',publishAt:'2026-12-06T19:00',expiresAt:'2026-12-09T17:00',eventDate:'2026-12-09',leadDays:1};
export function reconcileResults2026(state,year){
 if(!state||Number(year)!==2026)return state;
 const events=correctResultsEvents(state.events||[]),notices=(state.notices||[]).map(n=>{
  if(n.id===resultsNotice.id)return {...n,...resultsNotice};
  if(n.eventDate==='2026-12-08'&&/entrega.*resultad|resultados finais/.test(norm(n.title)))return {...n,eventDate:RESULTS_DATE,body:RESULTS_NOTE};
  return n;
 });
 if(!notices.some(n=>n.id===resultsNotice.id))notices.push({...resultsNotice});
 if(JSON.stringify(events)===JSON.stringify(state.events||[])&&JSON.stringify(notices)===JSON.stringify(state.notices||[]))return state;
 return {...state,events,notices};
}
