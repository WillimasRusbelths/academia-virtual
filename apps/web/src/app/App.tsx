import { useCallback, useMemo, useState } from 'react';
import { AppRouter,navigate } from './router';
import { createApiClient, enrollmentApi,enrollmentAdminApi,materialsApi,classesApi,studentClassesApi,classVideoApi,classChatApi } from './http';
import { classesRoutes,classesGroupHref,studentClassesRoutes } from './classes-routes';
import { materialsRoutes,materialsGroupHref } from './materials-routes';
import { enrollmentRoutes,enrollmentAdminRoutes } from './enrollment-routes';
import { academicOfferingApi } from '../features/academic-offering/api';
import type { CourseCatalog } from '../features/enrollment/prices-page';
import { SessionProvider, useSession } from './session';
import { ProtectedRoute } from './protected-route';
import { AppFrame } from './app-frame';
import { studentSources,teacherSources } from './dashboard-sources';
import { StudentDashboard,TeacherDashboard } from '../features/dashboard/dashboard';
import { AdminDashboard } from '../features/dashboard/admin-panel';
import { adminDestinations } from './admin-destinations';
import type { ViewScope } from '../features/dashboard/types';
import { LoginPage } from '../features/auth/login-page';
import { ProfilePage } from '../features/profile/profile-page';
import { RegisterPage } from '../features/auth/register-page';
import { VerifyEmailPage } from '../features/auth/verify-email-page';
import { InitialPasswordPage } from '../features/auth/initial-password-page';
import { ForgotPasswordPage } from '../features/auth/forgot-password-page';
import { ResetPasswordPage } from '../features/auth/reset-password-page';
import { AccountsPage } from '../features/admin-users/accounts-page';
import { AccountDetailPage } from '../features/admin-users/account-detail-page';
import { AdminCoursesPage } from '../features/academic-offering/admin-courses-page';
import { AdminCoursePage } from '../features/academic-offering/admin-course-page';
import { AdminGroupPage } from '../features/academic-offering/admin-group-page';
import { CatalogPage } from '../features/academic-offering/catalog-page';
import { CoursePage } from '../features/academic-offering/course-page';
import { GroupPage } from '../features/academic-offering/group-page';
import { TeachingGroupsPage } from '../features/academic-offering/teaching-groups-page';
import { TeachingGroupPage } from '../features/academic-offering/teaching-group-page';
import { Page } from '../shared/ui/page';
export function App() {
  return <SessionProvider><SessionRoutes/></SessionProvider>;
}
function SessionRoutes() {
  const session=useSession();
  const enrollment=useMemo(()=>enrollmentApi(session.api),[session.api]);
  const dashboardSources=useMemo(()=>studentSources(enrollment),[enrollment]);
  const teachingSources=useMemo(()=>teacherSources(academicOfferingApi(session.api)),[session.api]);
  const dashboardScope=useMemo<ViewScope>(()=>({accountId:session.user?.id??'',role:session.user?.role??'STUDENT',sessionGeneration:session.generation,requestGeneration:0,signal:session.signal}),[session.user?.id,session.user?.role,session.generation,session.signal]);
  const enrollmentAdmin=useMemo(()=>enrollmentAdminApi(session.api),[session.api]);
  const loadSummary=useCallback((signal:AbortSignal)=>enrollmentAdmin.summary(signal),[enrollmentAdmin]);
  const materials=useMemo(()=>materialsApi(session.api),[session.api]);
  const classes=useMemo(()=>classesApi(session.api),[session.api]);
  const studentClasses=useMemo(()=>studentClassesApi(session.api),[session.api]);
  const chat=useMemo(()=>classChatApi(session.api,session.user?.role==='STUDENT'?'STUDENT':'MANAGER',session.signal),[session.api,session.user?.role,session.signal]);
  const video=useMemo(()=>classVideoApi(session.api),[session.api]);
  const courseCatalog=useMemo<CourseCatalog>(()=>({async courses(input,signal){const page=await academicOfferingApi(session.api).courses(input,signal);return {page:page.page,pageSize:page.pageSize,total:page.total,items:page.items.map(course=>({id:course.id,name:course.name}))};}}),[session.api]);
  const reservationHref=session.user?.role==='STUDENT'?'/reservar':undefined;
  const [publicApi]=useState(()=>createApiClient(()=>navigate('/login',true)));
  return <AppRouter protect={(element,access)=><ProtectedRoute access={access}><AppFrame>{element}</AppFrame></ProtectedRoute>} routes={[
    {path:'/',element:<Page title="Tu siguiente paso empieza aquí" eyebrow="AcademiaMedix" description="Un espacio para aprender, enseñar y continuar tus estudios."><a className="av-button" href="/login">Iniciar sesión</a><p><a href="/registro">Crear cuenta de alumno</a></p></Page>},
    {path:'/login',element:<LoginPage onLogin={session.login} notice={session.notice}/>},
    {path:'/registro',element:<RegisterPage api={publicApi}/>},
    {path:'/verificar-correo',element:<VerifyEmailPage api={publicApi}/>},
    {path:'/establecer-contrasena',element:<InitialPasswordPage api={publicApi}/>},
    {path:'/recuperar',element:<ForgotPasswordPage api={publicApi}/>},
    {path:'/restablecer',element:<ResetPasswordPage api={publicApi}/>},
    {path:'/inicio',access:'authenticated',element:session.user?.role==='STUDENT'?<StudentDashboard key={`${session.user.id}:${session.generation}`} name={session.user.name} scope={dashboardScope} sources={dashboardSources}/>:session.user?.role==='TEACHER'?<TeacherDashboard key={`${session.user.id}:${session.generation}`} name={session.user.name} scope={dashboardScope} sources={teachingSources}/>:session.user?.role==='ADMIN'?<AdminDashboard key={`${session.user.id}:${session.generation}`} name={session.user.name} destinations={adminDestinations} load={loadSummary}/>:null},
    {path:'/perfil',access:'authenticated',element:<ProfilePage user={session.user} loading={session.loading} error={session.error}
      onLogout={session.logout} onRefresh={session.refresh}/>},
    {path:'/admin/cuentas',access:'admin',element:<AccountsPage api={session.api}/>},
    {path:'/admin/cuentas/:id',access:'admin',render:params=><AccountDetailPage api={session.api} id={params.id}/>},
    {path:'/admin/oferta',access:'admin',element:<AdminCoursesPage api={session.api} navigate={navigate}/>},
    {path:'/admin/oferta/cursos/:id',access:'admin',render:params=><AdminCoursePage api={session.api} id={params.id} navigate={navigate}/>},
    {path:'/admin/oferta/grupos/:id',access:'admin',render:params=><AdminGroupPage api={session.api} id={params.id} navigate={navigate} materialsHref={materialsGroupHref(params.id)} classesHref={classesGroupHref(params.id)}/>},
    {path:'/oferta',access:'student',element:<CatalogPage api={session.api} reservationHref={reservationHref}/>},
    {path:'/oferta/cursos/:id',access:'student',render:params=><CoursePage api={session.api} id={params.id} reservationHref={reservationHref}/>},
    {path:'/oferta/cursos/:courseId/grupos/:id',access:'student',render:params=><GroupPage api={session.api} courseId={params.courseId} id={params.id} reservationHref={reservationHref}/>},
    ...enrollmentRoutes(enrollment,materialsGroupHref,session.user?.id,classesGroupHref),
    ...materialsRoutes(materials,session.user?.id,session.user?.role),
    ...(session.user?.role==='STUDENT'?studentClassesRoutes(studentClasses,`${session.user.id}:${session.generation}`,!session.loading,chat):classesRoutes(classes,`${session.user?.id??'session'}:${session.generation}`,!session.loading&&!!session.user,video,chat)),
    ...enrollmentAdminRoutes(enrollmentAdmin,courseCatalog),
    {path:'/mis-grupos',access:'teacher',element:<TeachingGroupsPage api={session.api}/>},
    {path:'/mis-grupos/:id',access:'teacher',render:params=><TeachingGroupPage api={session.api} id={params.id} materialsHref={materialsGroupHref(params.id)} classesHref={classesGroupHref(params.id)}/>},
  ]}/>;
}
