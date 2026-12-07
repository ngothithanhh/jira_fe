import {PriorityIcon} from '@/components/project-ui/kit';
import {priorityLabel} from './display-labels';
const codes=['HIGHEST','HIGH','MEDIUM','LOW','LOWEST'] as const;
const colors={HIGHEST:'bg-[#ffebe6] text-[#9c2518]',HIGH:'bg-[#fff1e7] text-[#8c3b10]',MEDIUM:'bg-[#fff7d6] text-[#6b4b00]',LOW:'bg-[#e9f2ff] text-[#0747a6]',LOWEST:'bg-[#f1f2f4] text-[#44546f]'};
/** Mã ưu tiên của issue chỉ quyết định nhãn/màu hiển thị; dữ liệu API và thứ tự ưu tiên giữ nguyên. */
export function PriorityBadge({value}:{value:string|null|undefined}){
  const known=codes.includes(value as typeof codes[number]),code=value as typeof codes[number];
  return <span className={'inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs font-medium '+(known?colors[code]:'bg-slate-100 text-slate-700')}>
    {known&&<span aria-hidden><PriorityIcon priority={code} label={priorityLabel(value)}/></span>}{priorityLabel(value)}
  </span>;
}
