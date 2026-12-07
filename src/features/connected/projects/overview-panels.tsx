'use client';
import Link from 'next/link';
import {Info,ListChecks,TrendingUp,History} from 'lucide-react';
import {Card,InlineAlert} from '@/components/project-ui/kit';
import {useIssueContext,useIssueSearch} from '../issues/queries';
import {initialFilters} from '../issues/model';
import {useSprintSummary,useReportSprints} from '../reports/queries';
import {calendarTime} from '../reports/chart-model';
import {useAudit} from '../audit/queries';
import {emptyFilter} from '../audit/contract';
import {actionLabel} from '../display-labels';
import {auditDisplayTime} from '../audit/activity';
import type {ProjectDto} from './model';

/** Các khối chỉ đọc API có sẵn sau gate dự án; không dùng số mẫu hoặc sửa dữ liệu để lấp màn hình. */
export function OverviewPanels({project}:{project:ProjectDto}){
  const projectId=project.projectId,{actor,permitted}=useIssueContext(projectId);
  return <div className="space-y-5">
    {actor&&permitted('VIEW_PROJECT')&&<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"><ActiveSprint projectId={projectId} actor={actor}/><MyWork projectId={projectId} actor={actor}/></div>}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {permitted('UPDATE_PROJECT')&&<RecentActivity projectId={projectId}/>}
      <Card title="Thông tin dự án" icon={<Info/>}><dl className="grid gap-4 text-sm sm:grid-cols-[110px_minmax(0,1fr)]">
        <dt className="text-[#5e6c84]">Mã dự án</dt><dd className="break-words font-medium text-[#0052cc]">{project.projectKey}</dd>
        <dt className="text-[#5e6c84]">Trưởng dự án</dt><dd className="break-words">{project.leader?.userName||'Chưa có người phụ trách'}</dd>
        <dt className="text-[#5e6c84]">Mô tả</dt><dd className="whitespace-pre-wrap break-words leading-6">{project.description||'Chưa có mô tả.'}</dd>
      </dl></Card>
    </div>
  </div>;
}

/** assigneeId là user_id của phiên hiện tại; chỉ lấy năm việc mới cập nhật trong chính dự án. */
function MyWork({projectId,actor}:{projectId:number;actor:number}){
  const query=useIssueSearch(projectId,{...initialFilters,assignee:String(actor),size:5,sort:'updatedAt'});
  return <Card title="Việc của tôi" icon={<ListChecks/>}>{query.isPending?<p role="status">Đang tải việc của tôi…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:<><ul className="divide-y">{query.data.items.map(i=><li key={i.issueId} className="flex flex-wrap items-start justify-between gap-2 py-3"><Link className="min-w-0 flex-1 break-words text-sm leading-6 hover:underline" href={`/app/projects/${projectId}/issues?assigneeId=${actor}`}><strong className="mr-2 text-[#0052cc]">{i.issueKey}</strong>{i.summary}</Link><span className="max-w-full break-words rounded-[3px] bg-[#e9f2ff] px-2 py-1 text-xs text-[#0747a6]">{i.statusName}</span></li>)}</ul>{!query.data.items.length&&<p className="py-3 text-sm text-[#44546f]">Bạn chưa có công việc trong dự án này.</p>}<Link className="mt-3 inline-block text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/issues?assigneeId=${actor}`}>Xem tất cả ({query.data.totalItems})</Link></>}</Card>;
}
/** Chỉ đọc danh sách sprint để chọn ACTIVE, không tải backlog hoặc issues của sprint khác. */
function ActiveSprint({projectId,actor}:{projectId:number;actor:number}){
  const query=useReportSprints(actor,projectId),active=query.data?.find(s=>s.projectId===projectId&&s.state==='ACTIVE');
  return <Card title="Tiến độ sprint" icon={<TrendingUp/>}>{query.isPending?<p role="status">Đang tải tiến độ sprint…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:active?<SprintProgress projectId={projectId} actor={actor} sprint={{id:active.sprintId,name:active.sprintName,endDate:active.endDate}}/>:<p className="text-sm text-[#44546f]">Chưa có sprint đang chạy.</p>}</Card>;
}
/** Tiến độ tính theo số việc đã xong trong summary hiện tại; ngày còn lại dùng mốc lịch BE, không đổi timezone. */
function SprintProgress({projectId,actor,sprint}:{projectId:number;actor:number;sprint:{id:number;name:string;endDate:string|null}}){
  const query=useSprintSummary(actor,projectId,sprint.id),current=query.data?.current;
  const completed=current?Math.max(0,current.issueCount-current.remainingCount):0,percent=current?.issueCount?Math.max(0,Math.min(100,Math.round(completed/current.issueCount*100))):0;
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),days=sprint.endDate?Math.ceil((calendarTime(sprint.endDate.slice(0,10))-today)/86400000):null;
  return <div className="space-y-4"><Link className="text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/reports?sprintId=${sprint.id}`}>{sprint.name}</Link>{query.isPending?<p role="status">Đang tải số liệu sprint…</p>:query.isError?<InlineAlert tone="error">{query.error.message}</InlineAlert>:<><div role="progressbar" aria-label="Tiến độ số công việc hoàn thành" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-[#e9eff7]"><div className="h-full rounded-full bg-[#0052cc]" style={{width:percent+'%'}}/></div><p className="flex flex-wrap justify-between gap-2 text-sm"><span>{completed}/{current?.issueCount} công việc hoàn thành</span><strong className="text-[#0052cc]">{percent}%</strong></p><p className="text-sm text-[#44546f]">{days===null?'Chưa có ngày kết thúc':days<0?`Quá hạn ${-days} ngày`:days===0?'Kết thúc hôm nay':`Còn ${days} ngày theo kế hoạch`}</p></>}</div>;
}
/** Chỉ người được đọc audit dự án mới mount query; lấy năm dòng mới nhất, không tải toàn bộ lịch sử. */
function RecentActivity({projectId}:{projectId:number}){
  const {logs,gate,permitted,switching}=useAudit(emptyFilter,0,5,projectId);
  // Gate audit mới là nguồn quyết định cuối; không trình bày cache cũ khi quyền hoặc phiên đã đổi.
  if(switching||gate.isPending)return <Card title="Hoạt động gần đây" icon={<History/>}><p role="status">Đang kiểm tra quyền nhật ký…</p></Card>;
  if(gate.isError||!permitted)return <Card title="Hoạt động gần đây" icon={<History/>}><p className="text-sm text-[#44546f]">Không thể xem hoạt động gần đây với quyền hiện tại.</p></Card>;
  return <Card title="Hoạt động gần đây" icon={<History/>}>{logs.isPending&&!gate.isError?<p role="status">Đang tải hoạt động…</p>:logs.isError||gate.isError?<InlineAlert tone="error">Chưa tải được hoạt động gần đây.</InlineAlert>:<><ul className="space-y-4 border-l border-[#cce0ff] pl-4">{logs.data?.items.map(row=><li key={row.auditId} className="relative break-words text-sm leading-6 before:absolute before:-left-[21px] before:top-2 before:size-2 before:rounded-full before:bg-[#0052cc]"><strong>{row.actorId===null?'Hệ thống':row.actorName||'Người dùng'}</strong> đã {actionLabel(row.action)}<time className="mt-1 block text-xs text-[#44546f]" dateTime={row.createdAt}>{auditDisplayTime(row.createdAt)}</time></li>)}</ul>{!logs.data?.items.length&&<p className="text-sm">Chưa có hoạt động.</p>}</>}<Link className="mt-3 inline-block text-sm font-semibold text-[#0052cc] hover:underline" href={`/app/projects/${projectId}/audit`}>Xem nhật ký</Link></Card>;
}
