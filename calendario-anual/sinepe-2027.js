/* SINEPE-CE 2027: referência editável, não uma aprovação automática de calendário.
 * PDF enviado à Gestão: "CALENDÁRIO ESCOLAR Atualizado Copa Feminina" (2026).
 * Não sobrescrever etapas já conferidas, nem publicar para a Equipe sem aprovação.
 */
(()=>{
 "use strict";
 const YEAR=2027;
 const SOURCE="Sugestão SINEPE-CE 2027 · Opção B · Escala 5×2";
 const STAGES=[
  {number:1,start:"2027-01-12",end:"2027-04-02",days:53,saturdays:0},
  {number:2,start:"2027-04-05",end:"2027-06-22",days:55,saturdays:0},
  {number:3,start:"2027-07-26",end:"2027-10-01",days:49,saturdays:1},
  {number:4,start:"2027-10-04",end:"2027-12-06",days:43,saturdays:1}
 ];
 const MILESTONES=[
  {date:"2027-01-04",title:"Início da semana pedagógica (até 11/01)"},
  {date:"2027-01-12",title:"Início das aulas regulares"},
  {date:"2027-06-22",title:"Encerramento do primeiro semestre"},
  {date:"2027-07-22",title:"Fim das férias coletivas docentes"},
  {date:"2027-07-23",title:"Planejamento do segundo semestre"},
  {date:"2027-12-06",title:"Último dia das aulas regulares"},
  {date:"2027-12-07",title:"Correções e fechamento de notas (07–08/12; sem aulas)"},
  {date:"2027-12-08",title:"Resultados finais — horário a definir"},
  {date:"2027-12-09",title:"Início da recuperação final — 10 dias úteis fora dos 200"},
  {date:"2027-12-22",title:"Encerramento da recuperação final"},
  {date:"2027-12-23",title:"Início do recesso escolar (até 03/01/2028)"},
  {date:"2027-06-23",title:"Início das férias escolares e férias coletivas docentes"},
  {date:"2027-07-25",title:"Término proposto das férias escolares — Copa Feminina 2027"},
  {date:"2027-07-26",title:"Retorno proposto às aulas — 3ª etapa de 2027"}
 ];
 const SAT_KEY="cora_sinepe2027_opcao_b_sabados_v1";
 const E_KEY="cora_calendario_eventos_2027_v1";
 const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const read=(key,fallback)=>{try{const x=JSON.parse(localStorage.getItem(key)||"null");return x===null?fallback:x}catch{return fallback}};
 const isoToBR=x=>String(x).slice(8,10)+"/"+String(x).slice(5,7)+"/"+String(x).slice(0,4);
 const saturdaysIn=st=>{
  const dates=[];
  for(let d=new Date(st.start+"T12:00:00Z");d<=new Date(st.end+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1)){
   if(["2027-08-14","2027-10-16"].includes(d.toISOString().slice(0,10)))dates.push(d.toISOString().slice(0,10));
  }
  return dates;
 };
 const targets=()=>STAGES.map(x=>({...x,possibleSaturdays:saturdaysIn(x)}));
 function getSelections(){
  const raw=read(SAT_KEY,["2027-08-14","2027-10-16"]);
  const permitted=new Set(STAGES.flatMap(s=>saturdaysIn(s)));
  return new Set(Array.isArray(raw)?raw.filter(x=>permitted.has(x)):[]);
 }
 function compare(){
  const existing=window.CoraStages?.get?.(YEAR)||[];
  return STAGES.map((s,i)=>{
   const e=existing[i]||{};
   const exact=e.start===s.start&&e.end===s.end;
   const protectedStage=Boolean(e.start&&e.end&&!e.needsReview);
   const action=exact?"igual":protectedStage?"validada":"sugestao";
   return {...s,current:e,action};
  });
 }
 function addDrafts(items){
  const original=read(E_KEY,[]);
  if(!Array.isArray(original))throw new Error("Os registros locais de 2027 estão inválidos. Restaure o backup antes de importar.");
  const current=original.filter(x=>x&&String(x.date||"").startsWith("2027-"));
  const created=[];
  for(const a of items){
   if(current.some(e=>String(e.id)===a.id||e.date===a.date&&String(e.title||"").trim().toLowerCase()===a.title.toLowerCase()))continue;
   created.push({...a,type:"Pedagógico",status:"Em revisão",needsReview:true,
    source:SOURCE,notes:"Modelo SINEPE-CE 2027: sugestão sujeita à aprovação da Gestão e conferência da CCT, escala 5×2 e legislação local. Não publicar automaticamente.",
    createdAt:new Date().toISOString()});
  }
  if(created.length){
   localStorage.setItem(E_KEY,JSON.stringify([...original,...created]));
   window.dispatchEvent(new CustomEvent("cora-events-updated",{detail:{year:YEAR,source:"sinepe-2027"}}));
   window.dispatchEvent(new CustomEvent("cora-data-changed",{detail:{year:YEAR}}));
  }
  return created.length;
 }
 function mount({host,getYear}={}){
  if(!host||host.querySelector("#cpSinepe27"))return;
  const anchor=host.querySelector("#cpLegalCompliance")||host.querySelector(".cp-manager-bar");
  if(!anchor)return;
  anchor.insertAdjacentHTML("afterend",
   '<section id="cpSinepe27" class="cp-sinepe27" aria-label="Modelo escolar 2027 SINEPE CE" hidden>'+
   '<details><summary><span class="cp-sinepe-symbol">2027</span><span><strong>Modelo SINEPE-CE · Opção B / escala 5×2</strong><small>200 dias · 2 sábados letivos · Opção B em revisão</small></span><span>Consultar ▾</span></summary>'+
   '<div class="cp-sinepe-body"><p class="cp-sinepe-intro">Circular SINEPE-CE 029/2026 de 01/12/2026, Opção B. Atualizada pela Lei 15.565/2026: a adequação à Copa é facultada aos sistemas de ensino. Não substitui decisões da escola ou atos do sistema de ensino.</p>'+
   '<div class="cp-sinepe-kpis"><div><strong>108</strong><small>1º semestre</small></div><div><strong>92</strong><small>2º semestre</small></div><div><strong>2</strong><small>Sábados no modelo</small></div><div><strong>23/06–25/07</strong><small>Copa / período proposto de férias</small></div></div>'+
   '<h3>Comparação das etapas propostas com a Gestão</h3><div class="cp-sinepe-table-wrap"><table><thead><tr><th>Etapa</th><th>Período</th><th>Dias</th><th>Sábados</th><th>Na Gestão</th></tr></thead><tbody id="cpSinepeRows"></tbody></table></div>'+
   '<div class="cp-sinepe-actions"><button type="button" class="cp-btn" id="cpSinepeStages">Aplicar etapas como sugestões</button><button type="button" class="cp-btn soft" id="cpSinepeRecess">Inserir marcos anuais em revisão</button></div>'+
   '<p id="cpSinepeStatus" role="status" aria-live="polite"></p>'+
   '<h3>Planejador de sábados letivos</h3><p class="cp-sinepe-hint">A Opção B fixa <b>14/08 e 16/10</b>, nas semanas com feriado letivo docente em 11/08 e 11/10. Confira duas folgas individuais e jornada dos auxiliares. Eles serão guardados como planejamento local, e qualquer evento gerado continuará <b>em revisão</b>, sem convocação automática de professores.</p>'+
   '<div id="cpSinepeSatGroups" class="cp-sinepe-saturdays"></div>'+
   '<p id="cpSinepeSatCount" class="cp-sinepe-hint" role="status"></p>'+
   '<div class="cp-sinepe-actions"><button type="button" class="cp-btn soft" id="cpSinepeSaveSats">Salvar sábados selecionados</button><button type="button" class="cp-btn" id="cpSinepeDraftSats">Criar eventos de sábado para revisão</button></div>'+
   '<p class="cp-sinepe-note"><b>Atenção jurídica:</b> 19/03 (São José) é feriado <b>municipal em Fortaleza</b>, não estadual, conforme Lei municipal 8.796/2003. Carnaval, Cinzas e as datas exclusivas de descanso docente precisam de tratamento próprio. Use o Gestor de Feriados para decidir cada município.</p>'+
   '<p class="cp-sinepe-note"><b>Outras verificações do PDF:</b> a Lei estadual 16.746/2018 fixa 01/11/2026 para disponibilizar a lista de materiais de 2027, se exigida pela escola. Confira o comprovante. A semana de 25/05/2027 exige atividades sobre o desporto escolar (Lei 14.579/2023). Em 2027, 25/03 coincide com a Data Magna e a Quinta-feira Santa: não conte a mesma data duas vezes.</p>'+ 
   '<p class="cp-sinepe-note"><b>Vinculação à Equipe:</b> validar datas e publicação é obrigatório. Salvar este modelo não modifica jornadas docentes, não autoriza sábados nem publica novos eventos.</p>'+
   '<div class="cp-sinepe-links"><b>Opção A (referência anterior):</b> 190 dias úteis + 10 sábados; 18/01 a 23/06 e 26/07 a 30/11. Opção B: 198 dias úteis + 2 sábados. <b>Auditoria:</b> 200 dias não bastam: EF 800h e EM 1.000h; recuperação final fora dos 200. Não use férias ou recesso como banco de horas. Revise os sábados herdados e as datas da ExpoCora antes de publicar.<br>Base legal: <a href="https://www2.camara.leg.br/legin/fed/lei/2026/lei-15421-1-junho-2026-799207-normaatualizada-pl.html" target="_blank" rel="noopener">Lei 15.421/2026</a> · <a href="https://planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/l15565.htm" target="_blank" rel="noopener">Lei 15.565/2026</a> · <a href="https://agenciagov.ebc.com.br/noticias/202609/mec-homologa-parecer-sobre-ano-letivo-na-copa-feminina" target="_blank" rel="noopener">Parecer CNE/CEB 7/2026</a></div>'+
   '</div></details></section>');
  const element=host.querySelector("#cpSinepe27"),$=s=>element.querySelector(s);
  const year=()=>Number(getYear?.()||window.CoraYears?.activeYear||2026);
  function update(){
   if(!element.isConnected)return;
   element.hidden=year()!==YEAR;
   if(element.hidden)return;
   $("#cpSinepeRows").innerHTML=compare().map(e=>{
    const text=e.action==="igual"?(e.current.needsReview?"Período coincide — em revisão":"Período coincide — conferido"):e.action==="validada"?"Data validada diferente — preservar":"Vazio / importado em revisão";
    return '<tr><th>'+e.number+'ª</th><td>'+isoToBR(e.start)+' a '+isoToBR(e.end)+'</td><td>'+e.days+'</td><td>'+e.saturdays+'</td><td>'+esc(text)+'</td></tr>';
   }).join("");
   const selected=getSelections();
   const groups=targets();
   $("#cpSinepeSatGroups").innerHTML=groups.map(st=>{
    const count=st.possibleSaturdays.filter(x=>selected.has(x)).length;
    return '<fieldset class="cp-sinepe-stage"><legend>'+st.number+'ª etapa <small>'+count+'/'+st.saturdays+' selecionados</small></legend>'+
     '<div class="cp-sinepe-day-grid">'+st.possibleSaturdays.map(date=>'<label><input type="checkbox" data-cp-saturday="'+date+'" data-stage="'+st.number+'" '+(selected.has(date)?"checked":"")+'><span>'+isoToBR(date).slice(0,5)+'</span></label>').join("")+'</div></fieldset>';
   }).join("");
   refreshCount();
  }
  function selectedFromForm(){
   return new Set([...element.querySelectorAll("[data-cp-saturday]:checked")].map(i=>i.dataset.cpSaturday));
  }
  function refreshCount(){
   const chosen=selectedFromForm();
   const parts=STAGES.map(st=>saturdaysIn(st).filter(d=>chosen.has(d)).length);
   const n=parts.reduce((a,b)=>a+b,0);
   const correct=parts.every((x,i)=>x===STAGES[i].saturdays);
   $("#cpSinepeSatCount").textContent=n+"/2 selecionados · distribuição "+parts.join(" + ")+(correct?" · corresponde ao modelo SINEPE. Ainda exige avaliação trabalhista.":" · distribuição diferente ou incompleta; revisar.");
   $("#cpSinepeDraftSats").disabled=n===0;
  }
  element.addEventListener("change",e=>{
   if(!e.target.matches("[data-cp-saturday]"))return;
   const chosen=selectedFromForm();
   const st=STAGES[Number(e.target.dataset.stage)-1];
   const count=saturdaysIn(st).filter(d=>chosen.has(d)).length;
   if(count>st.saturdays){e.target.checked=false;alert("A "+st.number+"ª etapa prevê "+st.saturdays+" sábados na proposta. Ajuste a seleção.");}
   refreshCount();
  });
  $("#cpSinepeSaveSats").addEventListener("click",()=>{
   try{localStorage.setItem(SAT_KEY,JSON.stringify([...selectedFromForm()].sort()));$("#cpSinepeStatus").textContent="Seleção de sábados salva apenas neste aparelho. Ainda não existem convocações."}catch{$("#cpSinepeStatus").textContent="Falha ao salvar. Faça o backup."}
   update();
  });
  $("#cpSinepeStages").addEventListener("click",()=>{
   if(year()!==YEAR)return;
   const original=window.CoraStages?.get?.(YEAR);
   if(!Array.isArray(original)||original.length!==4){$("#cpSinepeStatus").textContent="Não foi possível ler o cadastro das etapas.";return}
   const changes=compare().filter(x=>x.action==="sugestao");
   if(!changes.length){$("#cpSinepeStatus").textContent="Todas as etapas já estão preenchidas ou validadas. Nenhuma data alterada.";return}
   if(!confirm("Aplicar as "+changes.length+" etapas ainda vazias ou em revisão como sugestão SINEPE 2027? Etapas já validadas serão preservadas. A publicação continua manual."))return;
   const updated=original.map((e,i)=>{
    const source=STAGES[i],choice=changes.some(x=>x.number===source.number);
    return choice?{number:source.number,start:source.start,end:source.end,needsReview:true,originYear:2027}:e;
   });
   const r=window.CoraStages.save(YEAR,updated);
   $("#cpSinepeStatus").textContent=r.ok?changes.length+" etapa(s) preenchida(s) em revisão. Confira e valide individualmente na Gestão.":r.message;
   update();
  });
  $("#cpSinepeRecess").addEventListener("click",()=>{
   if(!confirm("Inserir os marcos anuais da Opção B como eventos EM REVISÃO de 2027, sem publicação para os professores?"))return;
   try{
    const count=addDrafts(MILESTONES.map((e,i)=>({...e,id:"cora-sinepe-2027-b-marco-"+e.date+"-"+i})));
    $("#cpSinepeStatus").textContent=count+" marco(s) adicionado(s). Confira as datas antes de publicar; eventos existentes não foram sobrescritos.";
   }catch(error){$("#cpSinepeStatus").textContent=error.message}
  });
  $("#cpSinepeDraftSats").addEventListener("click",()=>{
   const chosen=[...selectedFromForm()].sort();
   if(!chosen.length)return;
   const distribution=STAGES.map(st=>saturdaysIn(st).filter(d=>chosen.includes(d)).length);
   if(!distribution.every((n,i)=>n===STAGES[i].saturdays)){
    alert("Para usar o modelo de 200 dias do SINEPE, selecione exatamente 0, 0, 1 e 1 sábados. Os sábados atuais ainda não totalizam o previsto.");return;
   }
   if(!confirm("Criar "+chosen.length+" eventos de sábado como RASCUNHOS, sujeitos à conferência da carga horária, CCT e jornada de cada professor?"))return;
   try{
    localStorage.setItem(SAT_KEY,JSON.stringify(chosen));
    const count=addDrafts(chosen.map(date=>({id:"cora-sinepe-2027-sabado-"+date,date,title:"Sábado letivo — programação a definir"})));
    $("#cpSinepeStatus").textContent=count+" sábado(s) inserido(s) em revisão; "+(chosen.length-count)+" já existente(s). Valide no calendário antes de publicar.";
   }catch(error){$("#cpSinepeStatus").textContent="Falha: "+error.message}
  });
  window.addEventListener("cora-year-changed",update);
  window.addEventListener("cora-stages-updated",update);
  window.addEventListener("storage",update);
  update();
  return {refresh:update};
 }
 window.CoraSinepe2027={mount,STAGES,targets,compare};
})();