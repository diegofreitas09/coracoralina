import {getStore} from '@netlify/blobs';
import {randomUUID} from 'node:crypto';
const files=()=>getStore({name:'cora-private-lesson-files',consistency:'strong'});
export const CHUNK=512*1024,MAX=15*1024*1024;
const uuid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export function decodeMaterials(cell){
 try{const list=JSON.parse(cell||'[]');return Array.isArray(list)?list.filter(x=>uuid(x?.id)&&['classe','casa'].includes(x.kind)):[];}catch{return [];}
}
export async function uploadPart(owner,input){
 const db=files();
 if(input.step==='start'){
  if(!Number.isInteger(input.size)||input.size<=0||input.size>MAX||!['application/pdf','image/png'].includes(input.type)||!['classe','casa'].includes(input.kind))throw Error('Selecione um PDF ou PNG de até 15 MB.');
  const id=randomUUID(),record={id,owner,kind:input.kind,name:String(input.name||'Material').slice(0,160),type:input.type,size:input.size};
  await db.setJSON(id,record);return {id};
 }
 if(!uuid(input.id))throw Error('Arquivo inválido.');
 const record=await db.get(input.id,{type:'json'});
 if(!record||record.owner!==owner)throw Error('Arquivo indisponível.');
 const parts=Math.ceil(record.size/CHUNK);
 if(input.step==='part'){
  const i=input.index;
  if(record.ready||!Number.isInteger(i)||i<0||i>=parts||typeof input.bytes!=='string'||input.bytes.length>4*Math.ceil(CHUNK/3))throw Error('Parte inválida.');
  const bytes=Buffer.from(input.bytes,'base64');
  if(bytes.length!==Math.min(CHUNK,record.size-i*CHUNK))throw Error('Envio incompleto.');
  if(i===0&&!(record.type==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'))throw Error('O conteúdo não corresponde ao formato escolhido.');
  await db.set(record.id+'/'+i,bytes,{onlyIfNew:true});return {ok:true};
 }
 if(input.step!=='finish')throw Error('Operação inválida.');
 const stored=await Promise.all(Array.from({length:parts},(_,i)=>db.getMetadata(record.id+'/'+i)));
 if(stored.some(x=>x===null))throw Error('O arquivo ainda está incompleto.');
 await db.setJSON(record.id,{...record,ready:true});return {ok:true};
}
export async function lessonMaterials(owner,input,previous){
 if(input===undefined)return decodeMaterials(previous);
 if(!Array.isArray(input)||input.length>60||new Set(input).size!==input.length||!input.every(uuid))throw Error('Seleção de anexos inválida.');
 return Promise.all(input.map(async id=>{
  const r=await files().get(id,{type:'json'});if(!r?.ready||r.owner!==owner)throw Error('Material indisponível.');
  return {id,name:r.name,kind:r.kind,type:r.type,size:r.size};
 }));
}
export async function materialPart(material,index){
 if(!material||!Number.isInteger(index)||index<0||index>=Math.ceil(material.size/CHUNK))return null;
 const raw=await files().get(material.id+'/'+index,{type:'arrayBuffer'});
 return raw?{bytes:Buffer.from(raw).toString('base64')}:null;
}
