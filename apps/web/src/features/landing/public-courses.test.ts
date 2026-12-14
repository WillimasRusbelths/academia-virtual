import {expect,test,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {LandingPage} from './landing-page';
import {areaOf,filterCourses,isOpen,limaToday,loadPublicCourses,longDate,parsePublicCourses,shiftOf,shortDate,upcomingStarts} from './public-courses';
import type {PublicCourse} from './public-courses';

const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const course=(n:number,name:string,groups:PublicCourse['groups']):PublicCourse=>({id:id(n),name,description:'',groups});
const group=(n:number,start:string,time='08:00'):PublicCourse['groups'][number]=>({id:id(100+n),name:`Grupo ${n}`,periodStart:start,periodEnd:'2027-06-30',schedule:[{dayOfWeek:1,startTime:time,endTime:'10:00'}]});
const catalog=[
  course(1,'Anatomía humana',[group(1,'2027-01-15'),group(2,'2027-01-20','19:00')]),
  course(2,'Biología celular',[group(3,'2027-01-22','14:00')]),
  course(3,'Química general',[group(4,'2026-11-01')]),
];

test('acepta solo la forma pactada y omite cursos mal formados',()=>{
  const body={data:{items:[{...catalog[0]},{id:'x',name:'Malo',description:'',groups:[]},{...catalog[1],groups:[{...group(9,'2027-01-01'),schedule:[{dayOfWeek:9,startTime:'08:00',endTime:'09:00'}]}]}]}};
  expect(parsePublicCourses(body).map(c=>c.name)).toEqual(['Anatomía humana']);
  expect(()=>parsePublicCourses({items:[]})).toThrow();
});

test('pide la oferta sin credenciales y falla si la API no responde bien',async()=>{
  const transport=vi.fn(async()=>new Response(JSON.stringify({data:{items:[catalog[1]]}}),{status:200}));
  await expect(loadPublicCourses(new AbortController().signal,transport as typeof fetch)).resolves.toHaveLength(1);
  expect(transport).toHaveBeenCalledWith('/api/v1/public/courses',expect.objectContaining({method:'GET',credentials:'omit',redirect:'error'}));
  const down=vi.fn(async()=>new Response('',{status:502}));
  await expect(loadPublicCourses(new AbortController().signal,down as typeof fetch)).rejects.toThrow();
});

test('deduce área y turno para íconos y filtros',()=>{
  expect(areaOf({name:'Anatomía humana',description:''})).toBe('ANATOMIA');
  expect(areaOf({name:'Biología celular',description:''})).toBe('BIOLOGIA');
  expect(areaOf({name:'Bioquímica clínica',description:''})).toBe('BIOLOGIA');
  expect(areaOf({name:'Química general',description:''})).toBe('QUIMICA');
  expect(areaOf({name:'Enfermería básica',description:''})).toBe('ENFERMERIA');
  expect(areaOf({name:'Semiología',description:''})).toBe('MEDICINA');
  expect([shiftOf({dayOfWeek:1,startTime:'11:59',endTime:'12:30'}),shiftOf({dayOfWeek:1,startTime:'12:00',endTime:'13:00'}),shiftOf({dayOfWeek:1,startTime:'18:00',endTime:'20:00'})]).toEqual(['MANANA','TARDE','NOCHE']);
});

test('filtra por área, nombre sin tildes, turno y matrícula abierta',()=>{
  const today='2026-12-10';
  expect(filterCourses(catalog,{query:'',openOnly:true},today).map(c=>c.name)).toEqual(['Anatomía humana','Biología celular']);
  expect(filterCourses(catalog,{query:'',openOnly:false},today)).toHaveLength(3);
  expect(filterCourses(catalog,{query:'anatomia',openOnly:true,shift:'NOCHE'},today)[0].groups.map(g=>g.name)).toEqual(['Grupo 2']);
  expect(filterCourses(catalog,{query:'',openOnly:true,area:'QUIMICA'},today)).toEqual([]);
  expect(isOpen(group(1,today),today)).toBe(false);
});

test('ordena los próximos inicios y da formato a las fechas',()=>{
  const next=upcomingStarts(catalog,'2026-12-10',3);
  expect(next.map(n=>[n.course.name,n.group.periodStart,n.shift])).toEqual([['Anatomía humana','2027-01-15','MANANA'],['Anatomía humana','2027-01-20','NOCHE'],['Biología celular','2027-01-22','TARDE']]);
  expect([shortDate('2027-01-15'),longDate('2027-01-15')]).toEqual(['15 ene','15 de enero']);
  expect(limaToday(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-10');
});

test('la portada tiene un único h1, accesos a login y registro y no muestra precios',()=>{
  const html=renderToStaticMarkup(createElement(LandingPage,{load:()=>new Promise<PublicCourse[]>(()=>{})}));
  expect(html.match(/<h1/g)).toHaveLength(1);
  expect(html).toContain('href="/login"');expect(html).toContain('href="/registro"');
  expect(html).toContain('AcademiaMedx');
  expect(html).not.toMatch(/S\/\s?\d|\bPEN\b|precio/i);
});
