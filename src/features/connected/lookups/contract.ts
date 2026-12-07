export type LookupOption={id:number;label:string;description:string|null;state:string|null};
export type LookupPage={items:LookupOption[];page:number;size:number;totalItems:number;totalPages:number;selected:LookupOption|null};
export type LookupKind='projects'|'members'|'boards'|'sprints'|'parents';
export type LookupState='ALL'|'OPEN'|'STARTED'|'FUTURE';
const id=(value:string)=>/^[1-9]\d*$/.test(value)&&Number(value)<=2147483647;
/** Whitelist GET lookup và giới hạn query trước BFF; không cho chuyển actor, URL hay filter ngoài hợp đồng. */
export function lookupRoute(route:string,method:string,query:URLSearchParams):string|null {
  if(method!=='GET'||!(route==='lookups/projects'||/^projects\/[1-9]\d*\/lookups\/(members|boards|sprints)$/.test(route)))return null;
  if(route!=='lookups/projects'&&!id(route.split('/')[1]))throw Error('ID dự án không hợp lệ.');
  for(const [key,value]of query){if(!['keyword','page','size','selectedId','state'].includes(key)||query.getAll(key).length!==1)throw Error('Tham số tìm kiếm không hợp lệ.');
    if(key==='keyword'&&value.length>200||key==='selectedId'&&!id(value)||key==='page'&&(!/^\d+$/.test(value)||Number(value)>100000)
      ||key==='size'&&(!/^\d+$/.test(value)||Number(value)<1||Number(value)>50)||key==='state'&&!['ALL','OPEN','STARTED','FUTURE'].includes(value))throw Error('Bộ lọc tìm kiếm không hợp lệ.');}
  return query.size?'?'+query.toString():'';
}
