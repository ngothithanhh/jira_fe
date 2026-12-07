'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {priorityLabel} from '../display-labels';
import {PriorityBadge} from '../display-badges';
import {SelectField} from '@/components/project-ui/select-field';
import {STATUS_STYLES} from '@/components/project-ui/theme';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Btn, Field, InlineAlert, Modal, TextArea, TextInput } from '@/components/project-ui/kit';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { connectedRequest, ConnectedError } from '../client';
import { priorities } from './contract';
import type { IssueDto, References, StatusDto } from './model';
import { useIssueContext, useIssueDetail, useIssueReferences, useIssueWrite } from './queries';
import { IssueCollaboration } from '../collaboration/section';
import { ConnectedEntityPicker } from '../lookups/picker';

type Draft = { summary: string; description: string; priority: string; storyPoints: number };
const draftOf = (i: IssueDto): Draft => ({
  summary: i.summary, description: i.description ?? '', priority: i.priority ?? 'MEDIUM', storyPoints: i.storyPoints,
});

/** Các trường thông tin issue dùng chung cho tạo/sửa; không cho nhập reporter hay project từ form. */
function IssueFields({ draft, change, disabled, points = false }: { draft: Draft; change: (draft: Draft) => void; disabled: boolean; points?: boolean }) {
  return <>
    <Field label="Tên công việc" required>{(p) => <TextInput {...p} required maxLength={255} value={draft.summary} disabled={disabled} onChange={(e) => change({ ...draft, summary: e.target.value })} />}</Field>
    <Field label="Mô tả" hint="Tối đa 255 ký tự theo API hiện tại.">{(p) => <TextArea {...p} rows={4} maxLength={255} value={draft.description} disabled={disabled} onChange={(e) => change({ ...draft, description: e.target.value })} />}</Field>
    <div className="grid grid-cols-2 gap-3"><Field label="Ưu tiên">{(p) => <SelectField {...p} value={draft.priority} disabled={disabled} onValueChange={nextValue=>change({ ...draft, priority: nextValue })}>{priorities.map((v) => <option key={v} value={v}>{priorityLabel(v)}</option>)}{!priorities.includes(draft.priority as typeof priorities[number]) && <option>{draft.priority}</option>}</SelectField>}</Field>
    {points && <Field label="Story points">{(p) => <TextInput {...p} type="number" min={0} max={2147483647} step={1} required value={draft.storyPoints} disabled={disabled} onChange={(e) => change({ ...draft, storyPoints: e.target.value === '' ? NaN : Number(e.target.value) })} />}</Field>}</div>
  </>;
}

/** Chọn công việc cha trong cùng dự án. */
function ParentPicker({ projectId, value, onChange, disabled }: { projectId: number; value: string; onChange: (id: string) => void; disabled: boolean }) {
  // Chỉ đọc trang issue phù hợp từ khóa; nhãn cha đã chọn được giữ riêng khi tìm tiếp hoặc tải trang khác.
  return <Field label="Công việc cha">{p=><ConnectedEntityPicker {...p} kind="parents" projectId={projectId} label="Công việc cha" value={value}
    onValueChange={onChange} disabled={disabled} special={[{value:'',label:'Không có'}]}/>}</Field>;
}

/** Tạo issue từ danh mục chung trong project đã qua gate; chọn sẵn Task, giữ loại người dùng chọn khi refetch. Reporter/status/mã do BE cấp. */
export function CreateIssue({ projectId, onClose, blocked = false, sprintId = null, sprintName }: { projectId: number; onClose: () => void; blocked?: boolean; sprintId?: number|null; sprintName?: string }) {
  const refs = useIssueReferences(projectId);
  const { permitted } = useIssueContext(projectId);
  const write = useIssueWrite(projectId);
  const [draft,setDraft] = useState<Draft>({ summary: '',description: '',priority: 'MEDIUM',storyPoints: 0 });
  const [type,setType] = useState('');
  const [parent,setParent] = useState('');
  const [assignee,setAssignee] = useState('');
  const [uncertain,setUncertain] = useState(false);
  const submitting = useRef(false),committed = useRef(false);
  const typeId = type || String(refs.data?.types.find((t) => t.isDefault)?.issueTypeId || refs.data?.types[0]?.issueTypeId || '');
  // Form ở mọi màn dùng cùng quyền; không chọn người nhận thì chỉ cần quyền tạo. Tạo dưới sprint cần quyền sprint riêng.
  const canAssign = permitted('EDIT_ISSUE');
  const canCreate = !blocked && !uncertain && permitted('CREATE_ISSUE') && (sprintId === null || permitted('MANAGE_SPRINT')) && !!typeId && !!refs.data && !refs.isError;
  const rights = useRef(false);rights.current = canCreate && (!assignee || canAssign);
  /** Chỉ gửi một POST chứa assignee/sprint; mất phản hồi hoặc refresh sau commit lỗi thì khóa lưu, không tự tạo lại. */
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!rights.current || write.busy || submitting.current) return;
    submitting.current = true;committed.current = false;
    const { summary, description, priority } = draft;
    try { await write.run<IssueDto>('issues',{method:'POST',body:JSON.stringify({projectId,issueTypeId:Number(typeId),summary,description,priority,...(parent ? {parentIssueId:Number(parent)} : {}),...(assignee ? {assigneeId:Number(assignee)} : {}),...(sprintId !== null ? {sprintId} : {})})},'Đã tạo công việc',onClose,()=>rights.current,()=>{committed.current = true;},{requireFreshQueries:true,validateResult:value=>{
      const row=value as IssueDto|undefined;
      return !!row&&Number.isInteger(row.issueId)&&row.issueId>0&&row.projectId===projectId&&row.issueTypeId===Number(typeId)&&typeof row.issueKey==='string'&&!!row.issueKey&&(row.assigneeId??null)===(assignee?Number(assignee):null);
    }}); }
    catch (error) {
      // Lỗi xác định400/403/409 giữ draft cho người dùng sửa; kết quả chưa rõ không cho gửi lại cùng form.
      if (committed.current || !(error instanceof ConnectedError) || error.status === 0 || error.status >= 500) setUncertain(true);
    } finally {submitting.current = false;}
  }
  return <Modal open title="Tạo công việc" description={sprintId === null?'Công việc được lưu vào dự án và xuất hiện trong backlog.':`Công việc được tạo trong ${sprintName || 'sprint đã chọn'}.`} onOpenChange={(v) => { if (!v && !write.busy) onClose(); }}
    footer={<><Btn disabled={write.busy} onClick={onClose}>Hủy</Btn><Btn variant="primary" type="submit" form="connected-create-issue" disabled={!rights.current || write.busy}>Tạo công việc</Btn></>}>
    <form id="connected-create-issue" className="space-y-4" onSubmit={submit}>
      {blocked && <InlineAlert tone="warning">Chưa thể tạo công việc từ Backlog. Kiểm tra lại dữ liệu Backlog.</InlineAlert>}
      {uncertain?<InlineAlert tone="error">{committed.current?'Công việc đã được tạo nhưng chưa tải lại được dữ liệu.':'Chưa xác nhận được kết quả tạo công việc.'} <Btn onClick={()=>window.location.reload()}>Tải lại trang</Btn></InlineAlert>:write.error && <InlineAlert tone="error">{write.error}</InlineAlert>}
      {refs.isError && <InlineAlert tone="error">{refs.error.message}<Btn onClick={() => void refs.refetch()}>Thử lại</Btn></InlineAlert>}
      {refs.data && !refs.data.types.length && <InlineAlert tone="warning">Danh mục chưa có loại công việc. Liên hệ quản trị viên hệ thống.</InlineAlert>}
      <Field label="Loại công việc" required>{(p) => <SelectField {...p} required value={typeId} disabled={write.busy || !canCreate} onValueChange={nextValue=>setType(nextValue)}>{refs.data?.types.map((t) => <option key={t.issueTypeId} value={t.issueTypeId}>{t.issueTypeName}</option>)}</SelectField>}</Field>
      <IssueFields draft={draft} change={setDraft} disabled={write.busy || !canCreate} />
      <Field label="Người phụ trách" hint="Không bắt buộc.">{p=><ConnectedEntityPicker {...p} kind="members" projectId={projectId} label="Người phụ trách" value={assignee} onValueChange={setAssignee} disabled={write.busy || !canCreate || !canAssign} special={[{value:'',label:'Chưa phân công'}]}/>}</Field>
      {!canAssign&&assignee&&<InlineAlert tone="warning">Bạn không còn quyền phân công. <Btn disabled={write.busy||uncertain} onClick={()=>setAssignee('')}>Bỏ người phụ trách</Btn> để tiếp tục tạo công việc chưa phân công.</InlineAlert>}
      <ParentPicker projectId={projectId} value={parent} onChange={setParent} disabled={write.busy || !canCreate} />
    </form>
  </Modal>;
}

/** Panel chỉ hiện dữ liệu thật khi detail/reference đều đọc thành công; 403/404 không dựng form trống giả. */
export function IssuePanel({ projectId, issueId, onClose, readOnly = false }: { projectId: number; issueId: number; onClose: () => void; readOnly?: boolean }) {
  const detail = useIssueDetail(projectId,issueId);
  const refs = useIssueReferences(projectId);
  const {project:gate} = useIssueContext(projectId);
  const [editorBusy,setBusy] = useState(false);
  const [collaborationBusy,setCollaborationBusy] = useState(false);
  const busy=editorBusy||collaborationBusy;
  const error = detail.error || refs.error || gate.error;
  return <Sheet open onOpenChange={(v) => { if (!v && !busy) onClose(); }}><SheetContent className="w-full overflow-y-auto sm:max-w-[680px]" onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }} onPointerDownOutside={(e) => { if (busy) e.preventDefault(); }}>
    <SheetHeader><SheetTitle>{detail.data?.issueKey || 'Chi tiết công việc'}</SheetTitle><SheetDescription>Thông tin công việc trong dự án.</SheetDescription></SheetHeader>
    {error && <div className="mt-5 space-y-3"><InlineAlert tone="error">{error.message} Bản nháp được giữ lại; tải lại dữ liệu trước khi lưu tiếp.</InlineAlert><Btn disabled={busy} onClick={() => { void gate.refetch(); void detail.refetch(); void refs.refetch(); }}>Tải lại dữ liệu</Btn></div>}
    {/* Lỗi refetch không unmount editor: giữ draft và scope completion của DELETE đã được BE xác nhận. */}
    {detail.data && refs.data ? <>
      <IssueEditor key={issueId} projectId={projectId} issue={detail.data} refs={refs.data} onClose={onClose} onBusy={setBusy} readFailed={!!error || readOnly || collaborationBusy} reload={() => { void detail.refetch(); void refs.refetch(); }} />
      {/* Cùng issue đã qua gate; hai vùng ghi khóa lẫn nhau nhưng lỗi refetch vẫn giữ bản nháp. */}
      <IssueCollaboration key={'collaboration-'+issueId} projectId={projectId} issueId={issueId} readFailed={!!error||editorBusy} readOnly={readOnly} onBusy={setCollaborationBusy}/>
    </> : !error && <p role="status" className="py-8 text-sm">Đang tải công việc…</p>}
  </SheetContent></Sheet>;
}

/** Một lần bấm lưu gọi lần lượt API thông tin, phân công rồi trạng thái; mỗi API kiểm quyền ở BE. */
function IssueEditor({ projectId, issue, refs, onClose, reload, onBusy, readFailed }: { projectId: number; issue: IssueDto; refs: References; onClose: () => void; reload: () => void; onBusy: (busy:boolean) => void; readFailed: boolean }) {
  const { actor,permitted } = useIssueContext(projectId);
  const write = useIssueWrite(projectId);
  const [draft,setDraft] = useState(() => draftOf(issue));
  const [baseline,setBaseline] = useState(() => draftOf(issue));
  const [assignee,setAssignee] = useState(String(issue.assigneeId ?? ''));
  const [assigneeBase,setAssigneeBase] = useState(String(issue.assigneeId ?? ''));
  const received = useRef(issue);
  const [target,setTarget] = useState('');
  const [deleting,setDeleting] = useState<{version:number; key:string} | null>(null);
  const [confirmation,setConfirmation] = useState('');
  const saving = useRef(false);
  const [savingBatch,setSavingBatch] = useState(false);
  const busy = write.busy || savingBatch;
  const canEdit = permitted('EDIT_ISSUE') && !readFailed;
  const metadataDirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const dirty = metadataDirty || assignee !== assigneeBase || !!target;
  // Form sạch nhận bản mới; form đang sửa giữ draft và baseline cũ, không tự biến thay đổi của người khác thành draft để ghi đè.
  useEffect(() => {
    // Chỉ đồng bộ khi nhận snapshot khác, không chép snapshot cũ trở lại sau completion vừa làm form sạch.
    if (received.current === issue) return;
    received.current = issue;
    if (!metadataDirty) { const fresh = draftOf(issue); setDraft(fresh); setBaseline(fresh); }
    if (assignee === assigneeBase) { const fresh = String(issue.assigneeId ?? ''); setAssignee(fresh); setAssigneeBase(fresh); }
    if (target === String(issue.statusId)) setTarget('');
  },[issue,metadataDirty,assignee,assigneeBase,target]);
  useEffect(() => { onBusy(busy); },[busy,onBusy]);
  const transitions = useQuery({ queryKey:['connected','transitions',actor,projectId,issue.statusId], enabled:canEdit, retry:false,
    queryFn:({signal}) => connectedRequest<StatusDto[]>(`projects/${projectId}/workflows/allowed-transitions?currentStatusId=${issue.statusId}`,{signal}) });
  const destination = target && transitions.data?.some((s) => String(s.statusId) === target) ? target : '';
  const invalidTransition = !!target && (!destination || transitions.isError);
  // Màu của nút dùng nhóm trạng thái theo ID; lựa chọn không còn hợp lệ trở về màu trung tính, không đổi workflow.
  const selectedCategory=target?transitions.data?.find(s=>String(s.statusId)===target)?.statusCategory:refs.statuses.find(s=>s.statusId===issue.statusId)?.statusCategory;
  function resetDraft(snapshot: IssueDto) {
    const fresh = draftOf(snapshot);
    const currentAssignee = String(snapshot.assigneeId ?? '');
    setDraft(fresh);
    setBaseline(fresh);
    setAssignee(currentAssignee);
    setAssigneeBase(currentAssignee);
    setTarget('');
  }
  // API thông tin không nhận assigneeId/statusId. Chỉ xác nhận phần đã lưu, dừng ngay ở bước lỗi.
  // Không tự chạy lại các bước đã thành công; phần chưa lưu vẫn ở trong form để người dùng kiểm tra.
  async function save(e: FormEvent) {
    e.preventDefault(); if (!canEdit || !dirty || busy || saving.current || invalidTransition) return;
    saving.current = true; setSavingBatch(true);
    const { summary, description, priority, storyPoints } = draft;
    const body = {
      ...(summary !== baseline.summary && { summary }),
      ...(description !== baseline.description && { description }),
      ...(priority !== baseline.priority && { priority }),
      ...(storyPoints !== baseline.storyPoints && { storyPoints }),
    };
    try {
      // Issue ID thuộc project đã qua gate; chỉ gửi bốn trường mà UpdateIssueRequest hỗ trợ.
      if (Object.keys(body).length) await write.run<IssueDto>(`issues/${issue.issueId}`,{method:'PUT',body:JSON.stringify(body)},'Đã lưu thông tin công việc',(snapshot) => {
        const fresh = draftOf(snapshot); setDraft(fresh); setBaseline(fresh);
      });
      // Bỏ query assigneeId nghĩa là gỡ phân công theo API hiện có, không gửi null vào API thông tin.
      if (assignee !== assigneeBase) await write.run<IssueDto>(`issues/${issue.issueId}/assign${assignee ? `?assigneeId=${assignee}` : ''}`,{method:'PUT'},'Đã cập nhật người phụ trách',(snapshot) => {
        const fresh = String(snapshot.assigneeId ?? ''); setAssignee(fresh); setAssigneeBase(fresh);
      });
      // Chỉ chuyển sau khi các bước trước đã xác nhận; BE kiểm workflow và giới hạn WIP hiện tại.
      if (destination) await write.run(`issues/${issue.issueId}/status?statusId=${destination}`,{method:'PUT'},'Đã đổi trạng thái',() => setTarget(''));
    } catch { /* Lỗi từ useIssueWrite; giữ phần chưa lưu, không báo thành công cho cả form. */ }
    finally { saving.current = false; setSavingBatch(false); }
  }
  async function remove() {
    if (!deleting || confirmation !== deleting.key || readFailed || busy || !permitted('DELETE_ISSUE')) return;
    try { await write.run(`issues/${issue.issueId}?expectedVersion=${deleting.version}`,{method:'DELETE'},'Đã xóa công việc',onClose); } catch { /* Không thay version đang xác nhận sau409 rồi tự xóa lại. */ }
  }
  return <div className="mt-5 space-y-5">
    <div className="flex justify-end"><Btn disabled={busy} onClick={reload}>Tải lại công việc</Btn></div>
    {write.error && <InlineAlert tone="error">{write.error}<Btn disabled={busy} onClick={() => { reload(); setDeleting(null); }}>Tải lại</Btn></InlineAlert>}
    {!canEdit && <InlineAlert>Chỉ xem. Bạn không có quyền sửa công việc trong dự án này.</InlineAlert>}
    <form className="space-y-4" onSubmit={save}>
      <IssueFields draft={draft} change={setDraft} points disabled={!canEdit || busy} />
      <Field label="Người phụ trách">{p=><ConnectedEntityPicker {...p} kind="members" projectId={projectId} label="Người phụ trách" value={assignee}
        selectedLabel={issue.assigneeName||undefined} onValueChange={setAssignee} disabled={!canEdit||busy} special={[{value:'',label:'Chưa phân công'}]}/>}</Field>
      {canEdit && <div className="space-y-2">
        <Field label="Chuyển trạng thái">{(p) => <SelectField {...p} className={selectedCategory&&!invalidTransition?STATUS_STYLES[selectedCategory]:undefined} value={target} disabled={busy || transitions.isFetching || transitions.isError}
          onValueChange={nextValue=>setTarget(nextValue)}>
          <option value="">Giữ trạng thái hiện tại</option>
          {target && !destination && <option value={target} disabled>Trạng thái đã chọn không còn khả dụng</option>}
          {transitions.data?.map((s) => <option key={s.statusId} value={s.statusId}>{s.statusName}</option>)}
        </SelectField>}</Field>
        {transitions.isError && <InlineAlert tone="error">Không đọc được workflow. <Btn onClick={() => void transitions.refetch()}>Thử lại</Btn></InlineAlert>}
        {transitions.data?.length === 0 && <p className="text-xs text-[#6b778c]">Chưa có bước chuyển tiếp trong workflow.</p>}
      </div>}
      {canEdit && <div className="flex gap-2">
        <Btn type="submit" variant="primary" disabled={busy || !dirty || invalidTransition}>Lưu thay đổi</Btn>
        <Btn disabled={busy || !dirty} onClick={() => resetDraft(issue)}>Hủy thay đổi</Btn>
      </div>}
    </form>
    <div className="border-t pt-4 text-sm text-[#6b778c]"><p>Loại: {issue.issueTypeName} · Trạng thái: <strong>{issue.statusName}</strong></p><p className="flex items-center gap-2"><ConnectedAvatar userId={issue.reporterId} projectId={projectId} name={issue.reporterName}/>Người báo cáo: {issue.reporterName || 'Không còn tài khoản'}</p><p className="flex items-center gap-2"><ConnectedAvatar userId={issue.assigneeId} projectId={projectId} name={issue.assigneeName}/>Người phụ trách hiện tại: {issue.assigneeName || 'Chưa phân công'}</p>{issue.parentIssueId && <p>Công việc cha: ID {issue.parentIssueId}</p>}</div>
    {permitted('DELETE_ISSUE') && <div className="border-t pt-4"><Btn variant="danger" disabled={busy || readFailed || issue.version === null} onClick={() => { setConfirmation(''); setDeleting({version:issue.version!,key:issue.issueKey}); }}>Xóa công việc</Btn></div>}
    {deleting && <Modal open title={`Xóa ${deleting.key}?`} description="Không thể hoàn tác. Công việc có quan hệ cản xóa sẽ được giữ lại." onOpenChange={(v) => { if (!v && !busy) setDeleting(null); }}
      footer={<><Btn disabled={busy} onClick={() => setDeleting(null)}>Hủy</Btn><Btn variant="danger" disabled={busy || readFailed || !permitted('DELETE_ISSUE') || confirmation !== deleting.key} onClick={() => void remove()}>Xác nhận xóa</Btn></>}>
      {write.error && <InlineAlert tone="error">{write.error}</InlineAlert>}<Field label={`Nhập ${deleting.key} để xác nhận`} required>{(p) => <TextInput {...p} value={confirmation} disabled={busy} onChange={(e) => setConfirmation(e.target.value)} />}</Field>
    </Modal>}
  </div>;
}
