export function readAudience(cell){
 if(!cell)return {mode:'class'};
 try{const a=JSON.parse(cell);if(a.mode==='class')return {mode:'class'};
  if(a.mode==='selected'&&Array.isArray(a.ids)&&a.ids.every(x=>typeof x==='string'))return {mode:'selected',ids:[...new Set(a.ids)]};
 }catch{}
 return {mode:'selected',ids:[]};
}
export function resolveAudience(a,roster,className){
 const ids=new Set(roster.filter(s=>s[5]===className).map(s=>s[0]));
 if(a?.mode==='class')return [...ids];
 if(a?.mode!=='selected'||!Array.isArray(a.ids)||!a.ids.length||a.ids.some(id=>!ids.has(id)))throw Error('Confira os alunos selecionados para esta turma.');
 return [...new Set(a.ids)];
}
export function recipientMatches(row,post){
 return row[0]===post[0]&&row[1]==='agenda'&&Boolean(row[4])&&(!post[20]||row[4]===post[11]);
}
