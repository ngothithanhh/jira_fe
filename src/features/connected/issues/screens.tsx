'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {IssueListScreen as IssuesScreen} from './list-screen';
import {useSession} from '../session';
import {ProjectPageHeader as PageHeading} from '../projects/page-header';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Plus, RefreshCw } from 'lucide-react';
import { Btn, InlineAlert } from '@/components/project-ui/kit';
import { BacklogView } from '@/features/backlog/components/backlog-view';
import { orderedPlanning } from '@/features/backlog/model';
import type { PlanningActions } from '@/features/backlog/types';
import { projectIdFromRoute } from '../projects/model';
import { useProjectMutationScope } from '../projects/queries';
import { completeConnectedMutation } from '../client';
import { useIssueContext, useIssueReferences, useIssueWrite, usePlanning } from './queries';
import { CreateIssue, IssuePanel } from './panel';
import { SprintDialog, type SprintDialogSelection } from './sprint-dialog';
import { ConnectedEntityPicker } from '../lookups/picker';
import { useSprintWrite } from './sprint-write';

/** Route ID lấy từ projects.project_id; key remount form khi đổi project để không giữ draft/mutation của dự án trước. */
export function ConnectedIssueScreen({ backlog = false }: { backlog?: boolean }) {
  const params = useParams<{projectId:string}>(),session=useSession();
  const id = projectIdFromRoute(params.projectId);
  if (id === null) return <InlineAlert tone="error">ID dự án không hợp lệ.</InlineAlert>;
  return backlog ? <PlanningScreen key={id} projectId={id} /> : <IssuesScreen key={session.data?.user.userId+':'+id} projectId={id} />;
}

/** Adapter BacklogView giữ giao diện hiện có; tất cả hành động nhận ID thật, không cập nhật fixture hay giả thành công. */
function PlanningScreen({projectId}:{projectId:number}) {
  const {permitted,actor,project} = useIssueContext(projectId);
  const refs = useIssueReferences(projectId);
  const planning = usePlanning(projectId);
  const write = useIssueWrite(projectId);
  const sprintWrite = useSprintWrite(actor, projectId);
  const [create, setCreate] = useState<{sprintId:number|null;sprintName?:string}|null>(null);
  const [sprintDialog, setSprintDialog] = useState<SprintDialogSelection | null>(null);
  const [selected,setSelected] = useState<number | null>(null);
  const [localError,setLocalError] = useState('');
  const capture = useProjectMutationScope();
  const canSprint = permitted('MANAGE_SPRINT');
  const canEdit = permitted('EDIT_ISSUE');
  const requireRight = (allow:boolean) => { if (!allow) throw new Error('Bạn không có quyền thực hiện.'); };
  const actions: PlanningActions = {
    createSprint: async (d) => { requireRight(canSprint); await write.run('sprints',{method:'POST',body:JSON.stringify({projectId,sprintName:d.name,goal:d.goal,startDate:d.startDate ? `${d.startDate}T00:00:00` : null,endDate:d.endDate ? `${d.endDate}T00:00:00` : null})},'Đã tạo sprint'); },
    moveIssue: async (issueId,from,to) => {
      requireRight(canSprint); if (from === to) return;
      const source = from === null ? planning.data!.backlog : planning.data!.sprints.find((s) => s.id === from)?.issues;
      if (!source?.some((i) => i.id === issueId)) throw new Error('Danh sách đã thay đổi. Hãy tải lại backlog.');
      // Một API có nguồn kỳ vọng; không ghép gỡ/thêm khiến task rơi về backlog nếu request sau lỗi.
      await write.run(`projects/${projectId}/issues/${issueId}/sprint-move`,{method:'POST',body:JSON.stringify({sourceSprintId:from,targetSprintId:to})},'Đã chuyển công việc');
    },
    reorder: async (group,ids) => { requireRight(group === null ? canEdit || canSprint : canSprint); orderedPlanning(planning.data!,group,ids);
      await write.run(group === null ? `projects/${projectId}/backlog/order` : `sprints/${group}/issues/order`,{method:'PUT',body:JSON.stringify({issueIds:ids})},'Đã lưu thứ tự'); },
    startSprint: async (id) => { requireRight(canSprint); await write.run(`sprints/${id}/start`,{method:'PUT'},'Đã bắt đầu sprint'); },
    completeSprint: async (id,target) => { requireRight(canSprint); await write.run(`sprints/${id}/complete${target ? `?moveToSprintId=${target}` : ''}`,{method:'PUT'},'Đã hoàn tất sprint'); },
    editIssue: async () => { throw new Error('Mở chi tiết công việc để chỉnh sửa.'); },
  };
  const error = refs.error || planning.error;
  if (error && (!planning.data || !refs.data)) return <InlineAlert tone="error">{error.message}<Btn onClick={() => { void refs.refetch(); void planning.refetch(); }}>Thử lại</Btn></InlineAlert>;
  if (!planning.data) return <p role="status" className="py-10 text-sm text-[#6b778c]">Đang tải backlog…</p>;
  // Lỗi cục bộ trước request cũng được hiện; lỗi API đã được useIssueWrite kiểm phiên trước khi báo.
  const safeActions = Object.fromEntries(Object.entries(actions).map(([name,action]) => [name,async (...args: unknown[]) => {
    const current = capture(); setLocalError('');
    try { await (action as (...args: unknown[]) => Promise<void>)(...args); }
    catch (e) {
      // Lỗi kiểm scope trước API cũng phải hiện; kiểm cookie actor để lỗi của phiên cũ không xuất hiện sau đổi tài khoản.
      if (actor && current()) await completeConnectedMutation(actor,current,() => setLocalError(e instanceof Error ? e.message : 'Không thể thực hiện thao tác.'));
      throw e;
    }
  }])) as PlanningActions;
  const busy = write.busy || sprintWrite.busy;
  const readFailed = !!error || project.isError;
  const currentSprint = sprintDialog && planning.data.sprints.find((sprint) => sprint.id === sprintDialog.sprint.id);
  function openSprintDialog(id: number, operation: SprintDialogSelection['operation']) {
    if (busy || readFailed || sprintWrite.uncertain) return;
    try {
      const sprint = sprintWrite.latestSprint(id);
      if (operation === 'delete' && sprint.state !== 'FUTURE') return;
      sprintWrite.clearError();
      setLocalError('');
      setSprintDialog({ sprint, operation });
    } catch (failure) {
      setLocalError(failure instanceof Error ? failure.message : 'Không thể mở sprint.');
    }
  }
  return <>
    {error && <div className="mb-4"><InlineAlert tone="error">{error.message} Dữ liệu đang hiển thị là lần tải trước. <Btn onClick={() => { void refs.refetch(); void planning.refetch(); }}>Thử lại</Btn></InlineAlert></div>}
    {(write.error || localError || sprintWrite.uncertain && !sprintDialog) && <div className="mb-4"><InlineAlert tone="error">{write.error || localError || sprintWrite.error || 'Chưa xác nhận được kết quả sửa hoặc xóa sprint. Hãy tải lại trang.'}</InlineAlert></div>}
    <BacklogView data={planning.data} actions={safeActions} busy={busy} writeDisabled={!!error} showLocalErrors={false} onOpenIssue={setSelected}
      header={createSprint=><PageHeading title="Backlog" description="Lập kế hoạch sprint và sắp xếp công việc." actions={<><Btn disabled={planning.isFetching||busy} onClick={()=>{void refs.refetch();void planning.refetch();}}><RefreshCw/>Tải lại</Btn>{canSprint&&<Btn variant="primary" disabled={busy||!!error} onClick={createSprint}><Plus/>Tạo sprint</Btn>}</>}/>}
      moveScope={actor+':'+projectId}
      renderAssigneeAvatar={issue=><ConnectedAvatar userId={issue.assigneeId} projectId={projectId} name={issue.assignee} size={24}/>}
      renderAssigneeFilter={(value,onChange)=><ConnectedEntityPicker className="w-full sm:w-64" kind="members" projectId={projectId} label="Lọc người phụ trách" value={value} onValueChange={onChange}
        special={[{value:'',label:'Mọi người phụ trách'},{value:'__none',label:'Chưa phân công'}]}/>}
      onCreateIssue={sprintId => setCreate({sprintId,sprintName:planning.data?.sprints.find(s=>s.id===sprintId)?.name})}
      onManageSprint={sprintWrite.uncertain ? undefined : openSprintDialog}
      permissions={{create:!error && permitted('CREATE_ISSUE'),edit:!error && canEdit,sprint:!error && canSprint,rank:!error && (canEdit || canSprint)}} />
    {create && <CreateIssue projectId={projectId} sprintId={create.sprintId} sprintName={create.sprintName} onClose={() => setCreate(null)} blocked={readFailed || busy || (create.sprintId!==null&&!planning.data.sprints.some(s=>s.id===create.sprintId))} />}
    {sprintDialog && <SprintDialog selection={sprintDialog} busy={busy} uncertain={sprintWrite.uncertain}
      blocked={readFailed || !canSprint || currentSprint?.state !== sprintDialog.sprint.state}
      error={sprintWrite.error} close={() => setSprintDialog(null)} retry={() => void sprintWrite.retry()}
      save={(patch) => void sprintWrite.submit(sprintDialog.sprint.id, patch, () => setSprintDialog(null))} />}
    {selected !== null && <IssuePanel key={selected} projectId={projectId} issueId={selected} onClose={() => setSelected(null)} />}
  </>;
}
