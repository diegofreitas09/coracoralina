const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
export function mountAudience(form,roster,initial){
 const block=form.querySelector('[data-audience]'),group=form.elements.className;
 const everyone=block.querySelector('[value=class]'),subset=block.querySelector('[value=selected]');
 const panel=block.querySelector('details'),summary=panel.querySelector('summary'),list=block.querySelector('ul'),search=block.querySelector('[type=search]'),count=block.querySelector('[role=status]');
 let selected=new Set(initial?.ids||[]);
 const students=()=>roster.filter(s=>s.className===group.value).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 function refresh(){
  const people=students(),all=everyone.checked;
  panel.hidden=all;count.textContent=all?'Toda a turma · '+people.length+' aluno(s)':selected.size+' de '+people.length+' selecionado(s)';
  summary.textContent='Escolher alunos';list.replaceChildren();
  const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  for(const s of people.filter(s=>norm(s.name).includes(norm(search.value.trim())))){
   const li=el('li'),label=el('label'),box=el('input');box.type='checkbox';box.checked=selected.has(s.id);
   box.onchange=()=>{if(box.checked)selected.add(s.id);else selected.delete(s.id);count.textContent=selected.size+' de '+people.length+' selecionado(s)';};
   label.append(box,document.createTextNode(s.name));li.append(label);list.append(li);
  }
  if(!list.children.length)list.append(el('li','Nenhum aluno encontrado.'));
 }
 subset.checked=initial?.mode==='selected';everyone.checked=!subset.checked;panel.open=subset.checked;
 subset.onchange=everyone.onchange=()=>{panel.open=subset.checked;refresh();};
 group.addEventListener('change',()=>{selected.clear();search.value='';refresh();});
 search.oninput=refresh;
 block.querySelector('[data-all]').onclick=()=>{selected=new Set(students().map(s=>s.id));refresh();};
 block.querySelector('[data-none]').onclick=()=>{selected.clear();refresh();};
 refresh();
 return ()=>{if(everyone.checked)return {mode:'class'};
  if(!selected.size){panel.open=true;search.focus();throw Error('Marque pelo menos um aluno ou escolha Toda a turma.');}
  return {mode:'selected',ids:[...selected]};
 };
}
