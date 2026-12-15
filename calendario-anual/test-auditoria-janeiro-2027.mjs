import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {alignJanuaryPlan,alignJanuaryPublication} from '../netlify/functions/lib/cora-janeiro-2027-audit.mjs';
import {normalizePlan,projectPlan} from '../netlify/functions/lib/cora-planning-2027.mjs';

const plan=normalizePlan(JSON.parse(readFileSync(new URL('./planejamento-2027.json',import.meta.url),'utf8')));
const state=()=>({planning2027:structuredClone(plan),events:projectPlan(plan)});
test('corrige datas de janeiro e preserva outros meses',()=>{
 const original=state(),next=alignJanuaryPublication(original);
 assert.ok(next);
 const dates=next.events.filter(e=>e.id.startsWith('cora-plan27-EV-00')).map(e=>[e.date,e.title]);
 assert.ok(dates.some(([d,t])=>d==='2027-01-27'&&t==='Início do uso dos livros'));
 assert.ok(dates.some(([d,t])=>d==='2027-01-14'&&t==='Formação com a equipe / Del Passeio'));
 assert.ok(!dates.some(([d,t])=>d==='2027-01-25'&&t==='Início do uso dos livros'));
 assert.deepEqual(next.events.filter(e=>e.date>='2027-02-01'),original.events.filter(e=>e.date>='2027-02-01'));
 assert.equal(alignJanuaryPublication(next),null);
 assert.equal(alignJanuaryPlan(next.planning2027),next.planning2027);
});
test('preserva edições da Gestão e publicação alterada',()=>{
 const changed=state();
 changed.planning2027.eventos.find(e=>e.id==='EV-007').inicio='2027-01-28';
 assert.equal(alignJanuaryPublication(changed),null);
 const edited=state();
 edited.events.find(e=>e.id.startsWith('cora-plan27-EV-007-')).title='Alteração da Gestão';
 assert.equal(alignJanuaryPublication(edited),null);
 const deleted=state();
 deleted.events=deleted.events.filter(e=>!e.id.startsWith('cora-plan27-EV-007-'));
 assert.equal(alignJanuaryPublication(deleted),null);
});

test('confere diferenças de eventos, etapas e projetos nos 12 meses',async()=>{
 const {runInNewContext}=await import('node:vm');
 const window={};
 runInNewContext(readFileSync(new URL('./year-sync.js',import.meta.url),'utf8'),{window});
 const compare=window.CoraYearSync.compare;
 const event={id:'cora-plan27-EV-001-2027-01-04',date:'2027-01-04',title:'Retorno',type:'Formação'};
 const base={year:2027,approved:[event],publication:{events:[event],projects:Array.from({length:12},()=>[]),stages:[],birthdays:[]},projects:Array.from({length:12},()=>[]),stages:[]};
 assert.equal(compare(base).months.length,12);
 assert.equal(compare(base).months[0].status,'Sincronizado');
 const changed=structuredClone(base);
 changed.publication.events[0]={...event,notes:'Alterado'};
 changed.stages=[{number:1,start:'2027-01-19',end:'2027-04-02'}];
 changed.publication.projects[5]=['Projeto antigo'];
 assert.equal(compare(changed).months[0].status,'Atualização pendente');
 assert.equal(compare(changed).months[3].status,'Atualização pendente');
 assert.equal(compare(changed).months[5].status,'Atualização pendente');
 const extra=structuredClone(base);
 extra.publication.events.push({...event,id:'cora-plan27-extra',date:'2027-02-01'});
 assert.equal(compare(extra).months[1].status,'Atualização pendente');
});
