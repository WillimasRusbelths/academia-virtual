import type { ReactNode } from 'react';
import background from './assets/fondo-microscopio.webp';
import './public-layout.css';

const perks=[
  {title:'Clases en vivo',text:'Entra a tu aula y pregunta por el chat.',icon:'M5 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM16 10l5-3v10l-5-3'},
  {title:'Materiales del curso',text:'Guías y lecturas de cada grupo.',icon:'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6'},
  {title:'Matrícula en línea',text:'Reserva tu cupo y completa el pago.',icon:'M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 14l2 2 4-4'},
];

/** Marco de las páginas públicas (acceso, registro y recuperación) con el estilo de la
 * portada. El formulario va en una tarjeta clara para conservar el contraste medido. */
export function PublicLayout({children}:{children:ReactNode}){
  // Cada página de acceso ya ofrece su propio enlace para iniciar sesión; la cabecera
  // ofrece registrarse y no lo repite. En el registro no se enlaza a sí misma.
  const path=typeof window!=='undefined'?window.location.pathname:'';
  return <div className="av-public" style={{['--av-public-image' as string]:`url(${background})`}}>
    <div className="av-public-frame">
      <header className="av-public-header">
        <div className="av-public-pill av-public-pill-left">
          <a className="av-public-brand" href="/"><BrandMark/>AcademiaMedx</a>
          <a className="av-public-link" href="/"><Svg d="M15 6l-6 6 6 6"/>Volver al inicio</a>
        </div>
        {path!=='/registro'&&<div className="av-public-pill av-public-pill-right">
          <a className="av-public-link" href="/registro">Registrarse<Svg d="M7 17L17 7M9 7h8v8"/></a>
        </div>}
      </header>
      <aside className="av-public-intro" aria-label="Sobre AcademiaMedx">
        <p className="av-public-kicker">MEDICINA Y CIENCIAS DE LA SALUD</p>
        <p className="av-public-big"><span>Aprende Ciencias</span> <span>De La Salud</span></p>
        <p className="av-public-lead">Clases en vivo, materiales y matrícula en línea para medicina, biología y ciencias de la salud.</p>
        <ul className="av-public-perks">{perks.map(perk=><li key={perk.title}><span className="av-public-perk-icon"><Svg d={perk.icon}/></span>
          <span><strong>{perk.title}</strong><small>{perk.text}</small></span></li>)}</ul>
      </aside>
      <div className="av-public-card">
        {children}
        <footer className="av-public-footer">AcademiaMedx · Un espacio para seguir aprendiendo.</footer>
      </div>
    </div>
  </div>;
}
function Svg({d}:{readonly d:string}){return <svg className="av-public-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={d}/></svg>;}
function BrandMark(){return <svg className="av-public-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12s10 6 10 6M8.5 7h7M8.5 17h7"/></svg>;}
