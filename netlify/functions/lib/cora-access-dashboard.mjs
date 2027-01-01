export function accessDashboard(students,events,teachers,year){
 const stats=new Map(),seen=new Set();
 for(const e of events){
  if(e[3]!=='Aluno'||e[6]!=='login'||!Number.isFinite(Date.parse(e[1])))continue;
  if(e[0]&&seen.has(e[0]))continue;if(e[0])seen.add(e[0]);
  const key=String(e[4]),s=stats.get(key)||{count:0,last:null};s.count++;
  if(!s.last||Date.parse(e[1])>Date.parse(s.last))s.last=e[1];stats.set(key,s);
 }
 return {students:students.filter(s=>s[0]&&s[4]===year).map(s=>({name:s[2],group:s[5],status:s[7],...(stats.get(String(s[0]))||{count:0,last:null})})),
 teachers:teachers.map(m=>({name:m.name,status:m.status,group:'',count:Number.isSafeInteger(m.accessCount)?m.accessCount:null,last:m.lastLogin||null}))};
}
