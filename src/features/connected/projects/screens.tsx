'use client';
import {MetricCard} from '@/components/project-ui/metric-card';
import {OverviewPanels} from './overview-panels';
import {ProjectPageHeader as PageHeading} from './page-header';

import Link from 'next/link';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Home, MoreHorizontal, Settings2, History, ListChecks, ListTodo, Columns3, Users, ChartNoAxesCombined, CalendarDays, Timer, Info, AlertTriangle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Btn, Card, Field, TextInput, TabBar, FONT, InlineAlert, StateView } from '@/components/project-ui/kit';
import { ProjectFields, ProjectsListView, type ProjectDraft, type ProjectListItem } from '@/components/project-ui/project-views';
import { completeConnectedMutation, connectedMutation, ConnectedError } from '../client';
import { useSession } from '../session';
import {ProjectTypeSettings,WorkflowScreen} from '../configuration/screens';
import { CreateConnectedProject, DeleteConnectedProject } from './dialogs';
import { projectErrors, projectIdFromRoute, projectItem, projectPayload, type ProjectDto } from './model';
import { useConnectedProject, useProjectMutationScope, useProjects, useRefreshProjects } from './queries';

/** Query lỗi giữ nguyên phân biệt 403/404/kết nối; không render dữ liệu dự án mẫu để lấp lỗi. */
function ProjectError({ error, retry }: { error: Error; retry: () => void }) {
  if (error instanceof ConnectedError && error.status === 403) return <StateView kind="forbidden" title="Bạn không có quyền xem dự án này" />;
  if (error instanceof ConnectedError && error.status === 404) return <StateView kind="not-found" title="Không tìm thấy dự án" />;
  return <div className="space-y-3"><InlineAlert tone="error">{error.message}</InlineAlert><Btn onClick={retry}>Thử lại</Btn></div>;
}

/** List dùng đúng component bảng/thẻ của bản đã duyệt; các thao tác ghi do adapter API thực hiện. */
export function ConnectedProjectsList() {
  const session = useSession();
  const projects = useProjects();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<ProjectListItem | null>(null);
  const router = useRouter();
  const canCreate = session.data?.globalPermissions.includes('CREATE_PROJECT');
  const canDelete = session.data?.globalPermissions.includes('DELETE_PROJECT');
  if (projects.isPending) return <p role="status" className="text-sm text-[#6b778c]">Đang tải dự án…</p>;
  if (projects.isError) return <ProjectError error={projects.error} retry={() => void projects.refetch()} />;
  return <>
    <ProjectsListView projects={projects.data.map(projectItem)} onCreate={canCreate ? () => setCreating(true) : undefined} projectHref={(id) => `/app/projects/${id}/overview`}
      renderMenu={(p) => <DropdownMenu modal={false}><DropdownMenuTrigger asChild><Btn size="icon" variant="subtle" aria-label={`Thao tác dự án ${p.key}`}><MoreHorizontal /></Btn></DropdownMenuTrigger>
        <DropdownMenuContent align="end" style={FONT}><DropdownMenuItem onSelect={() => router.push(`/app/projects/${p.id}/overview`)}>Mở dự án</DropdownMenuItem>
          {canDelete && <><DropdownMenuSeparator /><DropdownMenuItem className="text-[#de350b]" onSelect={() => setDeleting(p)}>Xóa dự án…</DropdownMenuItem></>}
        </DropdownMenuContent></DropdownMenu>} />
    {creating && <CreateConnectedProject open onOpenChange={setCreating} />}
    {deleting && <DeleteConnectedProject project={deleting} onClose={() => setDeleting(null)} />}
  </>;
}

/** Parent của mọi trang project: context và detail lấy đúng URL; dữ liệu thiếu/quyền sai dừng trước children. */
export function ConnectedProjectGate({ children }: { children: ReactNode }) {
  const params = useParams<{ projectId: string }>();
  const id = projectIdFromRoute(params.projectId);
  const project = useConnectedProject(id);
  if (id === null) return <StateView kind="not-found" title="Không tìm thấy dự án" />;
  if (project.isPending) return <p role="status" className="text-sm text-[#6b778c]">Đang tải dự án…</p>;
  // Lỗi quyền/không tồn tại phải dừng. Lỗi mạng khi đã có dữ liệu giữ cây form để không làm mất draft issue.
  const denied = project.error instanceof ConnectedError && [401,403,404].includes(project.error.status);
  if (project.isError && (!project.data || denied)) return <ProjectError error={project.error} retry={() => void project.refetch()} />;
  return <div key={id}>{project.isError && <div className="mb-4"><ProjectError error={project.error} retry={() => void project.refetch()} /></div>}{children}</div>;
}

/** Sidebar chỉ có link đã nối; dùng cùng cache project/context với page, không đọc fixture hoặc gọi API dư. */
export function ProjectNavigation({ id }: { id: number }) {
  const query = useConnectedProject(id);
  const path = usePathname();
  if (!query.data) return null;
  return <>
    <p className="mt-3 w-full truncate px-3 pb-1 text-xs font-semibold text-[#6b778c]" title={query.data.project.projectName}>{query.data.project.projectName}</p>
    {[{ section: 'overview', label: 'Tổng quan', Icon: Home }, { section: 'issues', label: 'Công việc', Icon: ListChecks }, { section: 'backlog', label: 'Backlog', Icon: ListTodo }, { section: 'board', label: 'Bảng Scrum', Icon: Columns3 }, { section: 'members', label: 'Thành viên', Icon: Users }, { section: 'reports', label: 'Báo cáo Scrum', Icon: ChartNoAxesCombined }, { section: 'settings', label: 'Cài đặt', Icon: Settings2 }, ...(query.data.context.systemAdmin||query.data.context.projectPermissions.includes('UPDATE_PROJECT')?[{section:'audit',label:'Nhật ký',Icon:History}]:[])].map(({ section, label, Icon }) => {
      const href = `/app/projects/${id}/${section}`;
      return <Link key={section} href={href} aria-current={path === href ? 'page' : undefined} className={`flex items-center gap-2 rounded-[3px] px-3 py-2 text-sm ${path === href ? 'bg-[#e9f2ff] font-medium text-[#0052cc]' : 'hover:bg-[#ebecf0]'}`}><Icon size={18} />{label}</Link>;
    })}
  </>;
}

/** Tổng quan đọc counts và tên thật từ ProjectSummary; không tự tính số hoàn thành hoặc lịch sử chưa được API cấp. */
export function ConnectedProjectOverview() {
  const params = useParams<{ projectId: string }>();
  const { data } = useConnectedProject(projectIdFromRoute(params.projectId));
  if (!data) return null;
  const p = data.project;
  // Số liệu/link giữ ID project đang mở; mô tả dài nằm trong khối thông tin thay vì lặp ở tiêu đề.
  return <div className="max-w-7xl space-y-6"><PageHeading title="Tổng quan dự án" description="Tiến độ và những công việc nhóm đang tập trung." />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[{label:'Công việc',value:p.issueCount,href:'issues',icon:<ListChecks/>},{label:'Thành viên',value:p.memberCount,href:'members',icon:<Users/>},{label:'Sprint',value:p.sprintCount,href:'backlog',icon:<CalendarDays/>},{label:'Sprint đang chạy',value:p.activeSprintName||'Chưa có',href:'board',icon:<Timer/>}].map(({label,value,href,icon})=><MetricCard key={label} label={label} value={value} icon={icon} href={'/app/projects/'+p.projectId+'/'+href} className={href==='board'?'[&_dd]:text-lg [&_dd]:leading-7':undefined}/>)}</div>
    <OverviewPanels project={p}/>
  </div>;
}

/** Settings nhận project từ query; key gắn form để đổi project không đem bản nháp project trước sang trang mới. */
export function ConnectedProjectSettings() {
  const params = useParams<{ projectId: string }>();
  const { data } = useConnectedProject(projectIdFromRoute(params.projectId));
  const [tab,setTab]=useState<'info'|'types'|'workflow'>('info');
  return data ? <div className="max-w-6xl space-y-5"><PageHeading title="Cài đặt dự án" description="Thông tin, loại công việc và quy tắc của dự án."/><TabBar label="Cài đặt dự án" tabs={[{value:'info',label:'Thông tin'},{value:'types',label:'Loại công việc'},{value:'workflow',label:'Quy tắc trạng thái'}]} value={tab} onChange={setTab}/><div hidden={tab!=='info'}><ProjectSettingsForm key={data.project.projectId} project={data.project} canEdit={data.context.projectPermissions.includes('UPDATE_PROJECT')} canDelete={data.context.projectPermissions.includes('DELETE_PROJECT')} /></div>{tab==='types'&&<ProjectTypeSettings projectId={data.project.projectId}/ >}{tab==='workflow'&&<WorkflowScreen key={data.project.projectId} projectId={data.project.projectId}/>}</div> : null;
}

/** Form thông tin dùng fields đã duyệt; chỉ tên/mô tả được ghi, lead/key giữ read-only theo API thật. */
function ProjectSettingsForm({ project, canEdit, canDelete }: { project: ProjectDto; canEdit: boolean; canDelete: boolean }) {
  const initial = () => ({ name: project.projectName, key: project.projectKey, description: project.description ?? '' });
  const [draft, setDraft] = useState<ProjectDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const refresh = useRefreshProjects();
  const router = useRouter();
  const { data: session } = useSession();
  const captureScope = useProjectMutationScope();
  const save = useMutation({ mutationFn: (current: () => boolean) => connectedMutation<ProjectDto>(`projects/${project.projectId}`, session!.user.userId, { method: 'PATCH', body: JSON.stringify(projectPayload(draft, false)) }, current), retry: false });
  const dirty = draft.name !== project.projectName || draft.description !== (project.description ?? '');

  /** Chờ server lưu xong mới làm mới tên/list; lỗi giữ draft, không tự gửi lại khi timeout hoặc đổi quyền. */
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || submitting.current || !dirty) return;
    const invalid = projectErrors(draft, false); setErrors(invalid);
    if (Object.keys(invalid).length) return;
    submitting.current = true; setBusy(true);
    const current = captureScope();
    try { const response = await save.mutateAsync(current); if (!current()) return; await refresh(project.projectId);
      await completeConnectedMutation(session!.user.userId, current, () => setDraft({ name: response.projectName, key: response.projectKey, description: response.description ?? '' })); }
    catch { /* Giữ bản nháp và lỗi mutation để người dùng quyết định thử lại. */ }
    finally { submitting.current = false; setBusy(false); }
  }
  // Form giữ bản nháp/lưu cũ; thông tin chỉ đọc nằm ở aside, thao tác xóa tách dưới cùng với quyền hiện tại.
  return <div className="space-y-5">
    {!canEdit && <InlineAlert tone="info">Bạn chỉ được xem thông tin dự án.</InlineAlert>}
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.8fr)_minmax(220px,1fr)] lg:gap-10">
      <Card title="Thông tin chung" icon={<Info/>}>
        <form className="space-y-5" onSubmit={submit}>
          {save.isError && <InlineAlert tone="error">{save.error.message}</InlineAlert>}
          <ProjectFields draft={draft} errors={errors} keyReadOnly showKey={false} disabled={!canEdit || busy} onChange={(field, value) => setDraft((f) => ({ ...f, [field]: value }))} />
          {canEdit && <div className="flex flex-wrap justify-end gap-2 pt-3"><Btn variant="subtle" disabled={!dirty || busy} onClick={() => { setDraft(initial()); setErrors({}); save.reset(); }}>Hủy</Btn><Btn type="submit" variant="primary" disabled={!dirty || busy}>{busy ? 'Đang lưu…' : 'Lưu'}</Btn></div>}
        </form>
      </Card>
      <aside aria-label="Thông tin dự án" className="min-w-0 space-y-6 p-1 lg:pt-3">
        <div className="flex items-center gap-3"><span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded bg-[#e9f2ff] text-[#0052cc]"><Columns3 size={20}/></span><div className="min-w-0"><h2 className="break-words text-sm font-semibold">{project.projectName}</h2><p className="mt-1 text-xs text-[#5e6c84]">Dự án Scrum</p></div></div>
        <Field label="Mã dự án" hint="Không đổi được sau khi tạo.">{props=><TextInput {...props} value={project.projectKey} disabled readOnly/>}</Field>
        <dl className="text-sm"><dt className="text-xs font-semibold text-[#6b778c]">Trưởng dự án</dt><dd className="mt-2 break-words text-[#172b4d]">{project.leader?.userName || 'Chưa có người phụ trách'}</dd></dl>
      </aside>
    </div>
    {canDelete && <section className="flex flex-col items-start gap-4 border-t border-[#e0e4ea] pt-6 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="flex items-center gap-2 text-sm font-semibold text-[#bf2600]"><AlertTriangle size={16} aria-hidden="true"/>Xóa dự án</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-[#5e6c84]">Chỉ xóa được khi dự án không còn công việc, sprint, board hoặc thành viên khác chủ dự án.</p></div><Btn variant="danger" onClick={() => setDeleting(true)}>Xóa dự án</Btn></section>}
    {deleting && <DeleteConnectedProject project={projectItem(project)} onClose={() => setDeleting(false)} onDeleted={() => router.replace('/app/projects')} />}
  </div>;
}
