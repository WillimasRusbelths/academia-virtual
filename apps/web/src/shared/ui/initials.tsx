/** Iniciales decorativas de una persona; el nombre completo siempre está en el texto. */
export function initialsOf(name:string){
  const words=name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0]??'')+(words.length>1?words[words.length-1][0]:'')).toLocaleUpperCase('es')||'?';
}
const tones=['','av-initials-2','av-initials-3','av-initials-4'];
export function Initials({name,tone=0}:{name:string;tone?:number}){
  return <span className={('av-initials '+tones[tone%tones.length]).trim()} aria-hidden="true">{initialsOf(name)}</span>;
}
