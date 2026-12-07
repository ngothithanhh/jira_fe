'use client';
import Link from 'next/link';
import {Card,InlineAlert} from '@/components/project-ui/kit';
import {useIssueContext,useIssueSearch} from '../issues/queries';
import {initialFilters} from '../issues/model';
import {useSprintSummary,useReportSprints} from '../reports/queries';
import {calendarTime} from '../reports/chart-model';
import {useAudit} from '../audit/queries';
import {emptyFilter} from '../audit/contract';
import {actionLabel} from '../display-labels';
import {auditDisplayTime} from '../audit/activity';

/** Các khối chỉ đọc API có sẵn sau gate dự án; không dùng số mẫu hoặc sửa dữ liệu để lấp màn hình. */
export function OverviewPanels({projectId}:{projectId:number}){
  const {actor,permitted}=useIssueContext(projectId);
  return <div className="grid gap-5 xl:grid-cols-2">{actor&&permitted('VIEW_PROJECT')&&<><MyWork projectId={projectId} actor={actor}/><ActiveSprint projectId={projectId} actor={actor}/></>}{permitted('UPDATE_PROJECT')&&<RecentActivity projectId={projectId}/>}</div>;
}
/** assigneeId là user_id của phiên hiện tại; chỉ lấy năm việc mới cập nhật trong chính dự án. */
function MyWork({projectId,actor}:{projectId:number;actor:number}){
  const query=useIssueSearch(projectId,{...initialFilters,assignee:String(actor),size:5,sort:'updatedAt'});
  return <Card title="Việc của tôi">{query.isPending?<p role="status">Đang tải việc của tôi…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:<><ul className="divide-y">{query.data.items.map(i=><li key={i.issueId} className="py-3"><Link className="text-sm hover:underline" href={`/app/projects/${projectId}/issues?assigneeId=${actor}`}><strong className="mr-2 text-[#0052cc]">{i.issueKey}</strong>{i.summary}</Link></li>)}</ul>{!query.data.items.length&&<p className="py-3 text-sm text-[#44546f]">Bạn chưa có công việc trong dự án này.</p>}<Link className="mt-3 inline-block text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/issues?assigneeId=${actor}`}>Xem tất cả ({query.data.totalItems})</Link></>}</Card>;
}
/** Chỉ đọc danh sách sprint để chọn ACTIVE, không tải backlog hoặc issues của sprint khác. */
function ActiveSprint({projectId,actor}:{projectId:number;actor:number}){
  const query=useReportSprints(actor,projectId),active=query.data?.find(s=>s.projectId===projectId&&s.state==='ACTIVE');
  return <Card title="Tiến độ sprint">{query.isPending?<p role="status">Đang tải tiến độ sprint…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:active?<SprintProgress projectId={projectId} actor={actor} sprint={{id:active.sprintId,name:active.sprintName,endDate:active.endDate}}/>:<p className="text-sm text-[#44546f]">Chưa có sprint đang chạy.</p>}</Card>;
}
/** Tiến độ tính theo số việc đã xong trong summary hiện tại; ngày còn lại dùng mốc lịch BE, không đổi timezone. */
function SprintProgress({projectId,actor,sprint}:{projectId:number;actor:number;sprint:{id:number;name:string;endDate:string|null}}){
  const query=useSprintSummary(actor,projectId,sprint.id),current=query.data?.current;
  const completed=current?Math.max(0,current.issueCount-current.remainingCount):0,percent=current?.issueCount?Math.max(0,Math.min(100,Math.round(completed/current.issueCount*100))):0;
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),days=sprint.endDate?Math.ceil((calendarTime(sprint.endDate.slice(0,10))-today)/86400000):null;
  return <div className="space-y-3"><Link className="text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/reports?sprintId=${sprint.id}`}>{sprint.name}</Link>{query.isPending?<p role="status">Đang tải số liệu sprint…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:<><div role="progressbar" aria-label="Tiến độ số công việc hoàn thành" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-[#dcdfe4]"><div className="h-full rounded-full bg-[#216e4e]" style={{width:percent+'%'}}/></div><p className="text-sm">{completed}/{current?.issueCount} công việc hoàn thành · {percent}%</p><p className="text-sm text-[#44546f]">{days===null?'Chưa có ngày kết thúc':days<0?`Quá hạn ${-days} ngày`:days===0?'Kết thúc hôm nay':`Còn ${days} ngày theo kế hoạch`}</p></>}</div>;
}
/** Chỉ người được đọc audit dự án mới mount query; lấy năm dòng mới nhất, không tải toàn bộ lịch sử. */
function RecentActivity({projectId}:{projectId:number}){
  const {logs,gate,permitted,switching}=useAudit(emptyFilter,0,5,projectId);
  // Gate audit mới là nguồn quyết định cuối; không trình bày cache cũ khi quyền hoặc phiên đã đổi.
  if(switching||gate.isPending)return <Card title="Hoạt động gần đây"><p role="status">Đang kiểm tra quyền nhật ký…</p></Card>;
  if(gate.isError||!permitted)return <Card title="Hoạt động gần đây"><p className="text-sm text-[#44546f]">Không thể xem hoạt động gần đây với quyền hiện tại.</p></Card>;
  return <Card title="Hoạt động gần đây">{logs.isPending&&!gate.isError?<p role="status">Đang tải hoạt động…</p>:logs.isError||gate.isError?<InlineAlert tone="error">Chưa tải được hoạt động gần đây.</InlineAlert>:<><ul className="divide-y">{logs.data?.items.map(row=><li key={row.auditId} className="py-3 text-sm"><strong>{row.actorId===null?'Hệ thống':row.actorName||'Người dùng'}</strong> đã {actionLabel(row.action)}<time className="mt-1 block text-xs text-[#44546f]" dateTime={row.createdAt}>{auditDisplayTime(row.createdAt)}</time></li>)}</ul>{!logs.data?.items.length&&<p className="text-sm">Chưa có hoạt động.</p>}</>}<Link className="mt-3 inline-block text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/audit`}>Xem nhật ký</Link></Card>;
}
