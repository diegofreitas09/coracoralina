/* Consulta do manual original da Coordenação Pedagógica. */
(() => {
 'use strict';
 const pages=window.CoraManualPages||[];
 const pdf='./manual-professor-cora-2027.pdf';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 let lastPage=1;
 function mount(host){
  if(!host||!pages.length)return;
  let page=lastPage;
  host.innerHTML='<section class="cd-manual" aria-label="Manual do Professor 2027">'+
   '<header class="cd-manual-head"><div><small>COLÉGIO CORA CORALINA · COORDENAÇÃO PEDAGÓGICA</small>'+
   '<h2>Manual do Professor 2027</h2><p>Portfólio de Prática Docente · '+pages.length+' páginas</p></div>'+
   '<a class="cd-manual-download" href="'+pdf+'" download="Manual_Professor_Cora_2027.pdf">↓ Baixar PDF</a></header>'+
   '<div class="cd-manual-controls"><label>Buscar no manual<input type="search" data-search placeholder="Ex.: política, avaliação, inclusão"></label>'+
   '<label>Seção / página<select data-page>'+pages.map(p=>'<option value="'+p.page+'">'+p.page+' · '+esc(p.title)+'</option>').join('')+'</select></label></div>'+
   '<div class="cd-manual-results" data-results hidden></div>'+
   '<div class="cd-manual-nav"><button type="button" data-prev>← Anterior</button><span data-counter aria-live="polite"></span><button type="button" data-next>Próxima →</button></div>'+
   '<figure class="cd-manual-page"><img data-image alt=""><figcaption data-caption></figcaption></figure>'+
   '<p class="cd-manual-links"><a data-open href="'+pdf+'" target="_blank" rel="noopener">Abrir página no PDF ↗</a></p>'+
   '<details class="cd-manual-text"><summary>Ler o texto desta página</summary><pre data-text></pre></details>'+
   '</section>';
  const $=s=>host.querySelector(s);
  function show(n){
   page=Math.max(1,Math.min(pages.length,Number(n)||1));lastPage=page;
   const p=pages[page-1];
   $('[data-page]').value=String(page);
   $('[data-counter]').textContent='Página '+page+' de '+pages.length;
   $('[data-prev]').disabled=page===1;$('[data-next]').disabled=page===pages.length;
   const img=$('[data-image]');img.src='./manual-professor-2027/pagina-'+String(page).padStart(2,'0')+'.webp';
   img.alt='Página '+page+' — '+p.title;
   $('[data-caption]').textContent=p.title;
   $('[data-open]').href=pdf+'#page='+page;
   $('[data-text]').textContent=p.text||p.title;
  }
  $('[data-prev]').onclick=()=>show(page-1);
  $('[data-next]').onclick=()=>show(page+1);
  $('[data-page]').onchange=e=>show(e.target.value);
  $('[data-search]').oninput=e=>{
   const query=norm(e.target.value).trim(),results=$('[data-results]');
   results.hidden=!query;if(!query){results.innerHTML='';return}
   const found=pages.filter(p=>norm(p.title+' '+p.text).includes(query));
   results.innerHTML=found.length?found.map(p=>'<button type="button" data-result="'+p.page+'">'+p.page+' · '+esc(p.title)+'</button>').join(''):'<p>Nenhuma página encontrada.</p>';
   results.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>{
    show(b.dataset.result);results.hidden=true;$('[data-search]').value='';
   });
  };
  show(page);
 }
 function open(){
  let dialog=document.getElementById('coraManualDialog');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='coraManualDialog';dialog.className='cd-manual-dialog';
   dialog.innerHTML='<div class="cd-manual-dialog-bar"><strong>Consulta da Gestão</strong><button type="button" aria-label="Fechar manual">Fechar ×</button></div><div data-reader></div>';
   document.body.appendChild(dialog);
   dialog.querySelector('button').onclick=()=>dialog.close();
  }
  mount(dialog.querySelector('[data-reader]'));
  if(!dialog.open)dialog.showModal();
 }
 window.CoraManual={mount,open};
})();
