import type { ReactNode } from 'react';
import { Icon } from './icons';
export function PublicLayout({children}:{children:ReactNode}){
  return <div className="av-public"><header className="av-public-header"><a className="av-brand" href="/"><Icon name="book"/><span>AcademiaMedix</span></a></header>{children}<footer className="av-page-footer">AcademiaMedix · Un espacio para seguir aprendiendo.</footer></div>;
}
