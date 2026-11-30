import type { EnrollmentApi,Page } from '../features/enrollment/api';
import { ApiFailure } from '../shared/api-client';
import type { PagePreview,StudentOrder,StudentSources,Study } from '../features/dashboard/types';
import { materialsGroupHref } from './materials-routes';
import { classesGroupHref } from './classes-routes';
import type { academicOfferingApi } from '../features/academic-offering/api';
import type { TeacherSources } from '../features/dashboard/types';
function firstPreview<T>(page:Page<T>):Page<T>{
  if(page.page!==1||page.pageSize!==5||page.items.length>5)throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','No se pudo consultar esta vista. Puedes reintentar manualmente.');
  return page;
}
export function teacherSources(api:Pick<ReturnType<typeof academicOfferingApi>,'teachingGroups'>):TeacherSources{
  return {async groups(scope){
    const page=firstPreview(await api.teachingGroups({page:1,pageSize:5},scope.signal));
    return {page:1,pageSize:5,total:page.total,destination:'/mis-grupos',items:page.items.map(group=>({id:group.id,courseName:group.course.name,name:group.name,state:group.state,periodStart:group.periodStart,periodEnd:group.periodEnd,capacity:group.capacity,schedule:group.schedule,href:'/mis-grupos/'+group.id,materialsHref:materialsGroupHref(group.id),classesHref:classesGroupHref(group.id)}))};
  }};
}
export function studentSources(api:Pick<EnrollmentApi,'enrollments'|'orders'>):StudentSources{
  return {
    async studies(scope):Promise<PagePreview<Study>>{
      const page=firstPreview(await api.enrollments({page:1,pageSize:5},scope.signal));
      return {page:1,pageSize:5,total:page.total,destination:'/mis-matriculas',items:page.items.map(item=>({id:item.id,courseName:item.courseName,groupName:item.groupName,state:item.state,
        periodStart:item.periodStart,periodEnd:item.periodEnd,confirmedAt:item.confirmedAt,validUntil:item.validUntil,href:'/mis-matriculas/'+item.id,
        ...(item.state==='ENROLLED'?{materialsHref:materialsGroupHref(item.groupId),classesHref:classesGroupHref(item.groupId)}:{})}))};
    },
    async orders(scope):Promise<PagePreview<StudentOrder>>{
      const page=firstPreview(await api.orders({page:1,pageSize:5},scope.signal));
      return {page:1,pageSize:5,total:page.total,destination:'/mis-ordenes',items:page.items.map(item=>({id:item.id,courseNames:item.items.map(row=>row.courseName),state:item.state,paymentState:item.paymentState,expiresAt:item.expiresAt,href:'/mis-ordenes/'+item.id}))};
    },
  };
}
