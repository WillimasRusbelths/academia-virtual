import { expect,test,vi } from 'vitest';
import { studentSources } from './dashboard-sources';
import type { Enrollment,EnrollmentApi } from '../features/enrollment/api';
import type { ViewScope } from '../features/dashboard/types';
test('dos lecturas page 1 size 5; histórico sin recursos, estado/orden/total intactos',async()=>{
  const row:Enrollment={id:'e',orderId:'o',courseId:'c',groupId:'g',courseName:'Nombre largo',groupName:'Grupo',state:'HISTORICAL',periodStart:'2020-01-01',periodEnd:'2020-02-01',confirmedAt:'2020-01-01',validUntil:'2020-02-02',schedule:[],timeZone:'America/Lima'};
  const enrollments=vi.fn<EnrollmentApi['enrollments']>().mockResolvedValue({items:[row],total:7,page:1,pageSize:5});
  const orders=vi.fn<EnrollmentApi['orders']>().mockResolvedValue({items:[],total:0,page:1,pageSize:5});
  const sources=studentSources({enrollments,orders}),signal=new AbortController().signal;
  const scope:ViewScope={accountId:'a',role:'STUDENT',sessionGeneration:3,requestGeneration:1,signal};
  const [studies,orderPage]=await Promise.all([sources.studies(scope),sources.orders(scope)]);
  expect(enrollments).toHaveBeenCalledExactlyOnceWith({page:1,pageSize:5},signal);expect(orders).toHaveBeenCalledExactlyOnceWith({page:1,pageSize:5},signal);
  expect(studies.total).toBe(7);expect(studies.items[0]).toMatchObject({id:'e',state:'HISTORICAL',href:'/mis-matriculas/e'});expect(studies.items[0].classesHref).toBeUndefined();expect(studies.items[0].materialsHref).toBeUndefined();expect(orderPage.total).toBe(0);
});
test('no disfraza otra página o un tamaño mayor como primera vista',async()=>{
  const scope:ViewScope={accountId:'a',role:'STUDENT',sessionGeneration:1,requestGeneration:1,signal:new AbortController().signal};
  const api={enrollments:vi.fn<EnrollmentApi['enrollments']>().mockResolvedValue({items:[],total:0,page:2,pageSize:20}),orders:vi.fn<EnrollmentApi['orders']>().mockResolvedValue({items:[],total:0,page:1,pageSize:5})};
  await expect(studentSources(api).studies(scope)).rejects.toMatchObject({status:503});
});
