import { useEffect,useRef } from 'react';
import type { ReactNode } from 'react';
export function Page({title,eyebrow,description,children,className=''}:{title:string;eyebrow?:string;description?:string;children:ReactNode;className?:string}){
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  return <main className={'av-page '+className} id="contenido"><header className="av-page-heading">{eyebrow&&<p className="av-eyebrow">{eyebrow}</p>}<h1 ref={heading} tabIndex={-1}>{title}</h1>{description&&<p>{description}</p>}</header>{children}</main>;
}
