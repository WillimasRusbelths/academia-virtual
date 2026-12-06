import { expect,test,vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiFailure } from '../shared/api-client';
import type { UserView } from '../shared/user-view';
import { ProtectedRoute } from './protected-route';
const state=vi.hoisted(()=>({user:{role:'STUDENT'} as UserView|null,loading:false,error:undefined as ApiFailure|undefined,refresh:async()=>{},logout:async()=>{},ensure:()=>{}}));
vi.mock('./session',()=>({useSession:()=>state}));
test('suspende hijos cuando user sigue presente durante carga o error de sesión',()=>{
  for(const pending of [{loading:true,error:undefined},{loading:false,error:new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','No disponible')}]){
    Object.assign(state,pending);const html=renderToStaticMarkup(<ProtectedRoute access="enrollment"><p>dato protegido</p></ProtectedRoute>);
    expect(html).not.toContain('dato protegido');expect(html).toContain('Acceso');
  }
});
test('sesión confirmada conserva política de acceso por rol',()=>{
  Object.assign(state,{loading:false,error:undefined});expect(renderToStaticMarkup(<ProtectedRoute access="enrollment">permitido</ProtectedRoute>)).toContain('permitido');
  expect(renderToStaticMarkup(<ProtectedRoute access="admin">dato admin</ProtectedRoute>)).not.toContain('dato admin');
});
