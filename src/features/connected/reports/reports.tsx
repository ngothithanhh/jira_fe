'use client';
import {SelectField} from '@/components/project-ui/select-field';
import {ProjectPageHeader as PageHeading} from '../projects/page-header';

import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Btn, EmptyState, InlineAlert, TabBar } from '@/components/project-ui/kit';
import { ConnectedError } from '../client';
import { useSession } from '../session';
import { useConnectedProject } from '../projects/queries';
import { ConnectedEntityPicker } from '../lookups/picker';
import { useProjectVelocity, useReportSprintDetail, useReportSprintSelection, useSprintBurndown, useSprintSummary, type ReportSprint } from './queries';
import { BurndownPanel, SummaryPanel, SprintMetadata, VelocityPanel } from './panels';

type Tab = 'summary' | 'burndown' | 'velocity';
type ProjectSelection = { userId: number; projectId: number };
type SprintSelection = ProjectSelection & { sprint: ReportSprint };

const tabs: { value: Tab; label: string }[] = [
  { value: 'summary', label: 'Tổng kết sprint' },
  { value: 'burndown', label: 'Công việc còn lại' },
  { value: 'velocity', label: 'Năng suất sprint' },
];

function readId(value: string) {
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && id <= 2147483647 ? id : null;
}

/** Cập nhật tab/sprint trên cùng route. Đọc URL hiện tại để các lần chọn liên tiếp giữ đủ hai tham số. */
function replaceSelection(key: 'tab' | 'sprintId', value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(key, value);
  window.history.replaceState(null, '', url);
}

function QueryContent<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isPending) return <p role="status" className="text-sm text-[#42526e]">Đang tải dữ liệu báo cáo…</p>;
  if (query.isError) {
    const status = query.error instanceof ConnectedError ? query.error.status : undefined;
    const message = status === 403 ? 'Bạn không có quyền xem dữ liệu của dự án này.'
      : status === 404 ? 'Dữ liệu báo cáo không còn tồn tại.' : query.error.message;
    return (
      <div className="space-y-2">
        <InlineAlert tone="error">{message}</InlineAlert>
        <Btn variant="subtle" onClick={() => void query.refetch()}>Tải lại dữ liệu</Btn>
      </div>
    );
  }
  return children(query.data);
}

export function ConnectedReports({ projectId }: { projectId: string }) {
  const session = useSession();
  if (session.switching || !session.data) return null;
  return <Reports key={session.data.user.userId} userId={session.data.user.userId} requestedProjectId={projectId} />;
}

/** Đọc dự án từ route qua gate; đổi dự án bằng sidebar, không lặp bộ chọn trong trang báo cáo. */
function Reports({ userId, requestedProjectId }: { userId: number; requestedProjectId: string }) {
  const params=useSearchParams(),rawTab=params.get('tab');
  const tab:Tab=rawTab==='velocity'||rawTab==='burndown'?rawTab:'summary';
  const projectId=readId(requestedProjectId),project=useConnectedProject(projectId);
  return <section className="w-full min-w-0 max-w-7xl space-y-5">
    <PageHeading title="Báo cáo Scrum" breadcrumbs={[{label:'Dự án',href:'/app/projects'},{label:'Báo cáo Scrum'}]}/>
    {projectId===null?<EmptyState title="Dự án không khả dụng"/>:<QueryContent query={project}>{data=><>
      <TabBar label="Loại báo cáo" value={tab} onChange={value=>replaceSelection('tab',value)} tabs={tabs}/>
      {tab==='velocity'?<ProjectVelocity userId={userId} projectId={data.project.projectId}/>:<SprintReports userId={userId} projectId={data.project.projectId} tab={tab} requestedSprintId={params.get('sprintId')}/>}
    </>}</QueryContent>}
  </section>;
}

/** Một trang một option mặc định; ID trên URL được kiểm riêng, không tìm trong trang đầu rồi tự fallback. */
function SprintReports({ userId,projectId,tab,requestedSprintId }:ProjectSelection&{tab:'summary'|'burndown';requestedSprintId:string|null}) {
  const sprints=useReportSprintSelection(userId,projectId,requestedSprintId);
  return <QueryContent query={sprints}>{data=>{
    const selected=requestedSprintId===null?data.items[0]:data.selected;
    const sprint:ReportSprint|undefined=selected?{sprintId:selected.id,projectId,sprintName:selected.label,state:selected.state as ReportSprint['state'],startDate:null,endDate:null}:undefined;
    return <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-4"><div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto"><label htmlFor="report-sprint" className="text-xs font-medium text-[#5e6c84]">Sprint</label>
      <div className="w-full min-w-0 sm:w-72"><ConnectedEntityPicker id="report-sprint" kind="sprints" state="STARTED" projectId={projectId} label="Sprint" value={requestedSprintId??String(sprint?.sprintId??'')} onValueChange={id=>replaceSelection('sprintId',id)}/></div></div>
      {sprint&&<ReportMetadata userId={userId} projectId={projectId} sprint={sprint}/>}
    </div>
    {!sprint?(requestedSprintId===null?<EmptyState title="Chưa có sprint đã bắt đầu"/>:<InlineAlert tone="warning">Sprint trên URL không khả dụng cho dự án này. Vui lòng chọn sprint.</InlineAlert>)
      :tab==='summary'?<SprintSummary userId={userId} projectId={projectId} sprint={sprint}/>:<SprintBurndown userId={userId} projectId={projectId} sprint={sprint}/>}
    </div>;
  }}</QueryContent>;
}

/** Dùng chung cache detail với báo cáo bên dưới; metadata chỉ đọc sprint đã được bộ chọn kiểm đúng project. */
function ReportMetadata({userId,projectId,sprint}:SprintSelection){
  const detail=useReportSprintDetail(userId,projectId,sprint.sprintId);
  return <QueryContent query={detail}>{actual=><SprintMetadata sprint={actual}/>}</QueryContent>;
}

function SprintSummary({ userId, projectId, sprint }: SprintSelection) {
  const query=useSprintSummary(userId,projectId,sprint.sprintId),detail=useReportSprintDetail(userId,projectId,sprint.sprintId);
  return <QueryContent query={detail}>{actual=><QueryContent query={query}>{data=><SummaryPanel sprint={actual} data={data}/>}</QueryContent>}</QueryContent>;
}

function SprintBurndown({ userId, projectId, sprint }: SprintSelection) {
  // Summary của chính sprint cung cấp cam kết; khi lỗi chỉ bỏ đường tham chiếu, giữ lịch sử thật.
  const query=useSprintBurndown(userId,projectId,sprint.sprintId),summary=useSprintSummary(userId,projectId,sprint.sprintId);
  return <QueryContent query={query}>{data=><><BurndownPanel data={data} committed={!summary.isError&&summary.data?.baselineAvailable?summary.data.committedPoints:null}/>{summary.isError&&<InlineAlert tone="error">Chưa đọc được cam kết để vẽ đường lý tưởng. <Btn onClick={()=>void summary.refetch()}>Thử lại</Btn></InlineAlert>}</>}</QueryContent>;
}

function ProjectVelocity({ userId, projectId }: ProjectSelection) {
  const query = useProjectVelocity(userId, projectId);
  return <QueryContent query={query}>{(data) => <VelocityPanel rows={data} />}</QueryContent>;
}
