import type {Burndown} from './queries';

/** Timestamp BE là giờ lịch; dùng UTC như hệ tọa độ, không dịch ngày theo timezone máy xem. */
export function calendarTime(value:string){
  const [date,time='00:00:00']=value.split('T'),[y,m,d]=date.split('-').map(Number),[h,min,sec=0]=time.split(':').map(Number);
  return Date.UTC(y,m-1,d,h,min,sec);
}
/** Chế độ ngày giữ sự kiện cuối mỗi ngày có dữ liệu, không tạo điểm thực tế ở ngày tương lai hoặc ngày trống. */
export function dailyEvents(events:Burndown['points']){
  const days=new Map<string,Burndown['points'][number]>();
  for(const event of [...events].sort((a,b)=>calendarTime(a.recordedAt)-calendarTime(b.recordedAt)))days.set(event.recordedAt.slice(0,10),event);
  return [...days.values()];
}
/** Trục bao trùm kế hoạch và quan sát thật; kế hoạch thiếu/không hợp lệ vẫn có khoảng thời gian hữu hạn. */
export function chartDomain(data:Burndown){
  const times=data.points.map(p=>calendarTime(p.recordedAt)).filter(Number.isFinite);
  for(const time of [data.plannedStart,data.plannedEnd,data.finishedAt])if(time&&Number.isFinite(calendarTime(time)))times.push(calendarTime(time));
  const start=times.length?Math.min(...times):0,end=times.length?Math.max(...times):0;
  return {start,end:end>start?end:start+86400000};
}
