'use client';
import {useState} from 'react';
import {Btn} from '@/components/project-ui/kit';
import {calendarTime,chartDomain,dailyEvents} from './chart-model';
import type {Burndown} from './queries';

/** Dữ liệu thật chỉ nối tới quan sát cuối; đường lý tưởng là tham chiếu từ cam kết, không dự đoán kết quả tương lai. */
export function BurndownChart({data,committed}:{data:Burndown;committed:number|null}){
  const [daily,setDaily]=useState(false),[hover,setHover]=useState<number|null>(null),events=daily?dailyEvents(data.points):data.points;
  const {start,end}=chartDomain(data),left=56,right=700,top=30,bottom=230;
  const max=Math.max(1,committed??0,...events.flatMap(e=>[e.totalPoints,e.remainingPoints]));
  const x=(time:number)=>left+(time-start)/(end-start)*(right-left),y=(value:number)=>bottom-value/max*(bottom-top);
  const idealStart=data.plannedStart?calendarTime(data.plannedStart):NaN,idealEnd=data.plannedEnd?calendarTime(data.plannedEnd):NaN;
  const ideal=data.baselineAvailable&&committed!==null&&Number.isFinite(idealStart)&&idealEnd>idealStart;
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate(),now.getHours(),now.getMinutes());
  const label=(time:number)=>new Date(time).toISOString().slice(0,10).split('-').reverse().slice(0,2).join('/');
  const series=[{field:'totalPoints',label:'Phạm vi',color:'#626f86',dash:'6 4'},{field:'remainingPoints',label:'Còn lại',color:'#0052cc',dash:undefined}] as const;
  const selected=hover===null?undefined:events[hover];
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-4 text-sm">{series.map(s=><span key={s.field} className="flex items-center gap-2"><svg width="24" height="10" aria-hidden><path d="M0 5H24" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash}/></svg>{s.label}</span>)}{ideal&&<span className="flex items-center gap-2"><svg width="24" height="10" aria-hidden><path d="M0 5H24" stroke="#216e4e" strokeWidth="2" strokeDasharray="3 4"/></svg>Lý tưởng</span>}</div>
      <div className="flex gap-1" role="group" aria-label="Độ chi tiết biểu đồ"><Btn variant={!daily?'primary':'secondary'} aria-pressed={!daily} onClick={()=>{setDaily(false);setHover(null);}}>Theo thay đổi</Btn><Btn variant={daily?'primary':'secondary'} aria-pressed={daily} onClick={()=>{setDaily(true);setHover(null);}}>Theo ngày</Btn></div></div>
    <div className="overflow-x-auto"><svg role="group" aria-label="Biểu đồ điểm công việc còn lại" viewBox="0 0 730 276" className="block w-full min-w-[480px]">
      <title>Điểm còn lại trong toàn bộ thời gian sprint. Dùng Tab đến từng điểm để xem số liệu.</title>
      {[0,1,2,3,4].map(n=><g key={n}><path d={`M${left} ${y(max*n/4)}H${right}`} stroke="#dcdfe4"/><text x={left-8} y={y(max*n/4)+4} textAnchor="end" fontSize="12" fill="#44546f">{+(max*n/4).toFixed(1)}</text><text x={x(start+(end-start)*n/4)} y={bottom+24} textAnchor="middle" fontSize="12" fill="#44546f">{label(start+(end-start)*n/4)}</text></g>)}
      {ideal&&<path data-ideal-line d={`M${x(idealStart)} ${y(committed!)}L${x(idealEnd)} ${y(0)}`} fill="none" stroke="#216e4e" strokeWidth="2" strokeDasharray="3 4"/>}
      {today>=start&&today<=end&&<g><path data-today-marker d={`M${x(today)} ${top}V${bottom}`} stroke="#8270db" strokeDasharray="3 3"/><text x={Math.min(right-42,Math.max(left,x(today)+4))} y={18} fontSize="12" fill="#5e4db2">Hôm nay</text></g>}
      {series.map(s=><path key={s.field} data-series={s.field} d={events.map((e,i)=>`${i?'H':'M'}${x(calendarTime(e.recordedAt))}${i?'V':' '}${y(e[s.field])}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash}/>)}
      {events.map((e,i)=><circle key={e.recordedAt+':'+i} tabIndex={0} role="img" aria-label={`${e.recordedAt}: còn ${e.remainingPoints} trên ${e.totalPoints} điểm`} cx={x(calendarTime(e.recordedAt))} cy={y(e.remainingPoints)} r="4" fill="#0052cc" className="cursor-help focus:stroke-[#172b4d] focus:stroke-[3px]" onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)}><title>{label(calendarTime(e.recordedAt))}: còn {e.remainingPoints} / {e.totalPoints} điểm</title></circle>)}
    </svg></div>
    <p className="min-h-6 text-sm text-[#44546f]" aria-live="polite">{selected?`${selected.recordedAt.slice(0,10).split('-').reverse().join('/')} ${selected.recordedAt.slice(11,16)} · Còn ${selected.remainingPoints} / ${selected.totalPoints} điểm · ${selected.remainingCount} việc chưa xong`:daily?'Mỗi điểm là quan sát cuối ngày có dữ liệu.':'Di chuột hoặc dùng Tab đến một điểm để xem chi tiết.'}</p>
    <p className="text-xs text-[#44546f]">{ideal?'Đường lý tưởng giảm đều từ cam kết lúc bắt đầu đến cuối kế hoạch.':'Chưa đủ mốc kế hoạch hoặc cam kết để vẽ đường lý tưởng.'} Dữ liệu thực tế dừng ở lần ghi nhận cuối.</p>
  </div>;
}
