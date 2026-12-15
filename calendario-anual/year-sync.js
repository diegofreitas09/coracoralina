/* Auditoria segura: compara a Gestão local com o que foi publicado para cada mês. */
(() => {
 'use strict';
 const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
 const inMonth=(v,i)=>Number(String(v?.date||'').slice(5,7))===i+1;
 const evKey=v=>JSON.stringify(['id','date','title','type','notes','time','audience','mode','place']
  .map(k=>String(v[k]??'').trim()));
 const stringList=v=>Array.isArray(v)?v.map(s=>String(s||'').trim()).filter(Boolean):[];
 const projectKey=v=>JSON.stringify(stringList(v).slice().sort());
 const bKey=v=>[String(v.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase(),Number(v.day),Number(v.month)].join('|');
 const birthdays=v=>Array.isArray(v)?v.filter(x=>x&&x.name&&Number(x.day)>=1&&Number(x.day)<=31&&Number(x.month)>=1&&Number(x.month)<=12):[];
 // Compare apenas eventos aprovados neste dispositivo. Eventos exclusivos do servidor podem
 // ter sido publicados por outra Gestão e não representam inconsistência.
 const approvedChanged=(approved,published)=>{
  const remote=new Map((Array.isArray(published)?published:[]).map(e=>[String(e.id||''),e]));
  return (Array.isArray(approved)?approved:[]).some(e=>{
   const item=remote.get(String(e.id||''));return !item||evKey(item)!==evKey(e);
  });
 };
 function compare({year,drafts=[],approved=[],publication=null,projects=[],birthdaysLocal=[],stages=[]}){
  const published=publication?.events||[],publishedProjects=publication?.projects||[],
   birthdaysPublished=birthdays(publication?.birthdays),localBirthdays=birthdays(birthdaysLocal);
  const hasPublished=Boolean(publication);
  const monthsReport=months.map((name,i)=>{
   const localReady=approved.filter(v=>inMonth(v,i)),publicEvents=published.filter(v=>inMonth(v,i));
   const pending=drafts.filter(v=>inMonth(v,i)&&(v.status==='Em revisão'||v.needsReview===true));
   const localP=stringList(projects?.[i]),publishedP=stringList(publishedProjects?.[i]);
   const localB=localBirthdays.filter(v=>Number(v.month)===i+1);
   const publishedB=birthdaysPublished.filter(v=>Number(v.month)===i+1);
   const localIds=new Set(localReady.map(e=>String(e.id||'')));
   const extraManaged=publicEvents.filter(e=>/^cora-(plan27-|entrega-avaliacoes-2027-|periodo-avaliacao-2027-|simulado-sae-2027-)/.test(String(e.id||''))&&!localIds.has(String(e.id||''))).length;
   const publishedBirthdaysSet=new Set(publishedB.map(bKey));
   const missingBirthdays=localB.some(e=>!publishedBirthdaysSet.has(bKey(e)))||
    publishedB.some(e=>!new Set(localB.map(bKey)).has(bKey(e)));
   const stageMarks=list=>(Array.isArray(list)?list:[]).flatMap(st=>
    ['start','end'].filter(k=>Number(String(st?.[k]||'').slice(5,7))===i+1)
     .map(k=>[Number(st.number),k,st[k]].join('|'))).sort().join(';');
   const stagesChanged=stageMarks(stages)!==stageMarks(publication?.stages);
   const stagesPending=(Array.isArray(stages)?stages:[]).filter(st=>st?.needsReview&&
      (Number(String(st.start||'').slice(5,7))===i+1||Number(String(st.end||'').slice(5,7))===i+1)).length;
   const changed=hasPublished&&(
    approvedChanged(localReady,publicEvents)||extraManaged>0||
    projectKey(localP)!==projectKey(publishedP)||missingBirthdays||stagesChanged);
   const noAcademicActivities=!localReady.length&&!publicEvents.length&&!localP.length&&!publishedP.length;
   const status=!hasPublished?'Não publicado':pending.length||stagesPending?'Em revisão':
    changed?'Atualização pendente':noAcademicActivities?'Sem atividades pedagógicas':'Sincronizado';
   return {name,month:i,ready:localReady.length,published:publicEvents.length,
    pending:pending.length,extraManaged,projects:localP.length,publishedProjects:publishedP.length,
    birthdays:localB.length,publishedBirthdays:publishedB.length,stagesPending,changed,status};
  });
  return {year:Number(year),hasPublished,updatedAt:publication?.updatedAt||null,
   months:monthsReport,counts:{
    synchronized:monthsReport.filter(m=>m.status==='Sincronizado').length,
    empty:monthsReport.filter(m=>m.status==='Sem atividades pedagógicas').length,
    pending:monthsReport.filter(m=>m.status==='Em revisão').length,
    stale:monthsReport.filter(m=>m.status==='Atualização pendente').length,
    unpublished:monthsReport.filter(m=>m.status==='Não publicado').length
   }};
 }
 window.CoraYearSync={compare,months};
})();
