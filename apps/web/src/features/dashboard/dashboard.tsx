import { useEffect,useMemo,useSyncExternalStore } from 'react';
import { createPreview } from './dashboard-state';
import { StudentPanel } from './student-panel';
import type { StudentSources,ViewScope } from './types';
export function StudentDashboard({name,scope,sources}:{name:string;scope:ViewScope;sources:StudentSources}){
  const sections=useMemo(()=>({studies:createPreview(scope,sources.studies),orders:createPreview(scope,sources.orders)}),[scope,sources]);
  const studies=useSyncExternalStore(sections.studies.subscribe,sections.studies.snapshot,sections.studies.snapshot);
  const orders=useSyncExternalStore(sections.orders.subscribe,sections.orders.snapshot,sections.orders.snapshot);
  useEffect(()=>{void sections.studies.load();void sections.orders.load();return()=>{sections.studies.dispose();sections.orders.dispose();};},[sections]);
  return <StudentPanel name={name} studies={studies} orders={orders} onStudiesRetry={()=>void sections.studies.load()} onOrdersRetry={()=>void sections.orders.load()}/>;
}
