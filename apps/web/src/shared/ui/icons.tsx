export type IconName='book'|'home'|'courses'|'orders'|'user'|'video'|'folder'|'arrow'|'chevron'|'logout'|'menu'|'close'|'alert';
const paths:Record<IconName,string>={
  book:'M12 5C8 2 4 3 2 4v16c3-2 6-2 10 1 4-3 7-3 10-1V4c-2-1-6-2-10 1Zm0 0v16',
  home:'m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9',
  courses:'M4 4h16v16H4zM8 9l-3 3 3 3m8-6 3 3-3 3m-3-7-2 10',
  orders:'M3 7h18v13H3zM3 11h18M7 16h4M5 7V4h14v3',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
  video:'M9 8v8l7-4-7-4Zm13 4a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  folder:'M3 6h7l2 3h9v12H3zM3 6V3h7l2 3h7v3',
  arrow:'M4 12h16m-6-6 6 6-6 6',chevron:'m9 5 7 7-7 7',
  logout:'M9 4H3v16h6m5-14 6 6-6 6M8 12h12',menu:'M3 6h18M3 12h18M3 18h18',close:'m5 5 14 14M5 19 19 5',
  alert:'m12 3 10 18H2L12 3Zm0 6v5m0 3v1',
};
export function Icon({name,className=''}:{name:IconName;className?:string}){
  return <svg className={'av-icon '+className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]}/></svg>;
}
