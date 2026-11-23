import { useEffect,useRef,useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './icons';
import type { IconName } from './icons';

export interface LayoutLink {readonly label:string;readonly href:string;readonly icon:IconName;readonly active:boolean}
/** Presentation only: app supplies authorized links and confirmed identity. */
export function AppLayout({children,links,name,roleLabel,onLogout,location}:{children:ReactNode;links:readonly LayoutLink[];name:string;roleLabel:string;onLogout:()=>void;location:string}){
  const [open,setOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null),content=useRef<HTMLDivElement>(null);
  useEffect(()=>{setOpen(false);},[location]);
  function skip(){const main=content.current?.querySelector('main');if(main){main.tabIndex=-1;main.focus();}}
  return <div className="av-app">
    <a className="av-skip" href="#contenido" onClick={event=>{event.preventDefault();skip();}}>Saltar al contenido</a>
    <header className="av-mobile-bar"><a className="av-brand" href="/inicio"><Icon name="book"/><span>Academia<br/>Virtual</span></a>
      <button className="av-menu-button" ref={trigger} type="button" aria-expanded={open} aria-controls="av-sidebar" onClick={()=>setOpen(!open)}><Icon name={open?'close':'menu'}/><span>{open?'Cerrar menú':'Menú'}</span></button></header>
    <aside className={'av-sidebar'+(open?' is-open':'')} id="av-sidebar" onKeyDown={event=>{if(event.key==='Escape'&&open){event.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
      <a className="av-brand av-desktop-brand" href="/inicio"><Icon name="book"/><span>Academia<br/>Virtual</span></a>
      <p className="av-nav-label">MI ESPACIO</p>
      <nav aria-label="Navegación principal"><ul>{links.map(link=><li key={link.href}><a href={link.href} aria-current={link.active?'page':undefined} onClick={()=>setOpen(false)}><Icon name={link.icon}/><span>{link.label}</span></a></li>)}</ul></nav>
      <div className="av-sidebar-footer"><div className="av-identity"><span className="av-avatar" aria-hidden="true">{name.trim().slice(0,1).toLocaleUpperCase('es')}</span><div><strong>{name}</strong><span>{roleLabel}</span></div></div>
        <button className="av-logout" type="button" onClick={onLogout}><Icon name="logout"/>Cerrar sesión</button></div>
    </aside>
    <div ref={content} className="av-content">{children}<footer className="av-page-footer">Academia Virtual <span>Un espacio para seguir aprendiendo.</span></footer></div>
  </div>;
}
