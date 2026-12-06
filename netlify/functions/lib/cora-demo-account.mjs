// Conta de coordenação usada exclusivamente para simulações docentes.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export const isDemoTeacher=member=>['diego freitas','diego sousa de freitas','prof. diego freitas','professor diego freitas'].includes(norm(member?.name));
