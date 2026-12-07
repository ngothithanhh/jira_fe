'use client';

import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Equal,
  GripVertical,
  ListFilter,
  MoreHorizontal,
  Plus,
  Search,
  SquareCheck,
  X,
} from 'lucide-react';
import {priorityLabel} from '../../connected/display-labels';
import {ConnectedError} from '../../connected/client';
import {InlineAlert} from '@/components/project-ui/kit';
import {sprintMoveDraft,sprintMoveAvailable,isSprintMoveUncertain,markSprintMoveUncertain,type SprintMoveDraft} from '../sprint-move';
import {SelectField} from '@/components/project-ui/select-field';
import { LocalEntityPicker } from '@/components/project-ui/entity-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { Person, Status, IssueType, IssueDetails, primaryAction, secondaryAction, done } from './planning-parts';
import { issueHierarchy, visibleIssueRows } from '../model';
import { IssueChildrenToggle } from './issue-children-toggle';
import type { PlanningActions, PlanningData, PlanningIssue, PlanningSprint } from '../types';

const fieldClass =
  'h-9 w-full rounded-[3px] border border-[#dfe1e6] bg-[#fafbfc] px-3 text-sm text-[#172b4d] outline-none transition focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500';
// Nút chỉ đổi cách hiển thị ở màn lập kế hoạch; giữ trạng thái disabled/focus và callback sẵn có.
const normalized = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const points = (issues: PlanningIssue[]) => issues.reduce((total, issue) => total + issue.points, 0);
const groupKey = (id: number | null) => (id === null ? 'backlog' : `sprint-${id}`);
const groupId = (value: string) => (value === 'backlog' ? null : Number(value.replace('sprint-', '')));

/** Các thao tác gọi controller thật hoặc controller preview được truyền vào; view không tự gọi API hay fallback mock. */
export function BacklogView({
  data,
  actions,
  busy = false,
  permissions = { create: true, edit: true, sprint: true, rank: true },
  onOpenIssue,
  onCreateIssue,
  showLocalErrors = true,
  writeDisabled = false,
  onManageSprint,
  renderAssigneeFilter,
  renderAssigneeAvatar,
  moveScope,
  header,
}: {
  data: PlanningData;
  actions: PlanningActions;
  busy?: boolean;
  permissions?: { create: boolean; edit: boolean; sprint: boolean; rank: boolean };
  onOpenIssue?: (id: number) => void;
  onCreateIssue?: (sprintId:number|null) => void;
  showLocalErrors?: boolean;
  writeDisabled?: boolean;
  onManageSprint?: (sprintId: number, operation: 'edit' | 'delete') => void;
  renderAssigneeFilter?: (value:string,onChange:(value:string)=>void) => ReactNode;
  renderAssigneeAvatar?: (issue:PlanningIssue)=>ReactNode;
  moveScope?:string;
  header?:ReactNode|((createSprint:()=>void)=>ReactNode);
}) {
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState('');
  const [unfinishedOnly, setUnfinishedOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [expandedIssues, setExpandedIssues] = useState<Set<number>>(new Set());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'issue' | 'sprint' | null>(null);
  const [createTarget,setCreateTarget] = useState<number|null>(null);
  const [complete, setComplete] = useState<PlanningSprint | null>(null);
  const [completeTarget,setCompleteTarget]=useState('');
  const [sprintSearch,setSprintSearch]=useState('');
  const scope=moveScope||'preview:'+data.projectId;
  const [move,setMove]=useState<SprintMoveDraft|null>(null),[moveError,setMoveError]=useState(''),[moveUncertain,setMoveUncertain]=useState(()=>isSprintMoveUncertain(scope)),[moving,setMoving]=useState(false);
  const moveLock=useRef(false);
  // Chỉ mở câu xác nhận từ snapshot hiện tại, không gọi API hoặc cập nhật vị trí task trước khi người dùng đồng ý.
  function queueMove(issueId:number,from:number|null,to:number|null) {
    if(busy||moving||moveLock.current||isSprintMoveUncertain(scope)||writeDisabled||!permissions.sprint)return;
    try{setMoveError('');setMove(sprintMoveDraft(data,issueId,from,to));}catch(e){setLocalError(e instanceof Error?e.message:'Không thể chuyển công việc.');}
  }
  // Khóa đồng bộ chống double-click; lỗi không rõ kết quả giữ latch tới reload, không tự phát lại mutation.
  async function confirmMove() {
    if(!move||moveLock.current||busy||isSprintMoveUncertain(scope)||writeDisabled||!permissions.sprint||!sprintMoveAvailable(data,move))return;
    moveLock.current=true;setMoving(true);setMoveError('');
    // Thành công chỉ đóng xác nhận và dùng dữ liệu controller đã tải lại; lỗi vẫn giữ ngay trong hộp.
    try{await actions.moveIssue(move.issueId,move.from,move.to);setMove(null);}
    catch(error){const unclear=!(error instanceof ConnectedError)||error.status===0||error.status>=500;
      if(unclear)markSprintMoveUncertain(scope);setMoveUncertain(unclear);setMoveError(unclear?'Chưa xác nhận được kết quả. Hãy tải lại backlog trước khi chuyển tiếp.':error.message);}
    finally{moveLock.current=false;setMoving(false);}
  }
  const [localError,setLocalError]=useState('');
  const allIssues = [...data.sprints.flatMap((sprint) => sprint.issues), ...data.backlog];
  const issueKeys = new Map(allIssues.map((issue) => [issue.id, issue.key]));
  const selected = allIssues.find((issue) => issue.id === selectedId);
  const people = useMemo(
    () =>
      [
        ...new Set(allIssues.map((issue) => issue.assignee).filter((value): value is string => !!value)),
      ].sort(),
    [data],
  );
  const filtered = !!search.trim() || !!person || unfinishedOnly;
  const visible = (issue: PlanningIssue) =>
    (!search.trim() || normalized(`${issue.key} ${issue.title}`).includes(normalized(search.trim()))) &&
    // Connected lọc theo users.user_id để hai người trùng tên không bị gộp; preview cũ vẫn lọc theo tên.
    (!person || (person === '__none' ? !issue.assigneeId&&!issue.assignee : renderAssigneeFilter?String(issue.assigneeId)===person:issue.assignee === person)) &&
    (!unfinishedOnly || !done(issue));
  const groups = [
    ...data.sprints.map((sprint) => ({
      id: sprint.id as number | null,
      name: sprint.name,
      issues: sprint.issues,
      sprint,
    })),
    { id: null, name: 'Backlog', issues: data.backlog, sprint: null },
  ].map((group) => {
    const rows = issueHierarchy(group.issues, (issue) => issue.id);
    const shown = filtered ? rows.filter(({ issue }) => visible(issue)) : visibleIssueRows(rows, expandedIssues, (issue) => issue.id);
    return { ...group, rows, shown };
  });
  const createIssue = actions.createIssue;
  // Hàng cuối nhóm truyền đúng sprints.sprint_id; null là product backlog, không tự gọi thêm/gỡ sau khi tạo.
  const openCreateIssue = (sprintId:number|null=null) => {
    if(onCreateIssue){onCreateIssue(sprintId);return;}
    setCreateTarget(sprintId);setDialog('issue');
  };
  // Controller chịu trách nhiệm rollback/refetch; view chỉ hiện lỗi, không phát thông báo kết quả.
  async function execute(action: () => Promise<void>) {
    if (writeDisabled) return false;
    try {
      await action();
      return true;
    } catch (error) {
      if (showLocalErrors) setLocalError(error instanceof Error ? error.message : 'Không thể thực hiện thao tác. Vui lòng thử lại.');
      return false;
    }
  }
  function toggle(key: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }
  function toggleIssue(id: number) {
    setExpandedIssues((previous) => {
      const next = new Set(previous);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  // Reorder chỉ dùng danh sách đầy đủ; khi lọc, thao tác kéo bị tắt để không vô tình gửi scope thiếu.
  async function dragEnd(result: DropResult) {
    if (!result.destination || filtered || busy) return;
    const from = groupId(result.source.droppableId),
      to = groupId(result.destination.droppableId);
    if (from !== to) {
      if (!permissions.sprint) return;
      queueMove(Number(result.draggableId),from,to);
      return;
    }
    if (result.source.index === result.destination.index) return;
    if (from === null ? !permissions.rank : !permissions.sprint) return;
    const group = groups.find((entry) => entry.id === from);
    const target = group?.shown[result.destination.index]?.issue.id;
    if (!group || target === undefined || group.shown[result.source.index]?.issue.id !== Number(result.draggableId)) return;
    const reordered = group.rows.map(({ issue }) => issue);
    const sourceIndex = reordered.findIndex((issue) => issue.id === Number(result.draggableId));
    const targetIndex = reordered.findIndex((issue) => issue.id === target);
    const [moved] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    const ids = issueHierarchy(reordered, (issue) => issue.id).map(({ issue }) => issue.id);
    if (ids.every((id, index) => id === group.rows[index].issue.id)) return;
    await execute(() => actions.reorder(from, ids));
  }
  return (
    <>
      {localError&&<InlineAlert tone="error">{localError}</InlineAlert>}
      {moveUncertain&&!move&&<InlineAlert tone="warning">Chưa xác nhận được kết quả chuyển công việc. <button type="button" className="underline" onClick={()=>window.location.reload()}>Tải lại backlog</button></InlineAlert>}
      {/* Tạo sprint ở đầu trang; tạo issue chỉ còn hàng ngang cuối từng nhóm như Jira. */}
      {typeof header==='function'?header(()=>setDialog('sprint')):header ?? <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-medium leading-8 text-[#172b4d]">Backlog</h1>
        <div className="flex items-center gap-2">
          <Button
            className={primaryAction}
            size="sm"
            onClick={() => setDialog('sprint')}
            disabled={busy || writeDisabled || !permissions.sprint}
          >
            <Plus /> Tạo sprint
          </Button>
        </div>
      </div>}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[220px]">
          <Search size={15} className="absolute left-3 top-2.5 text-[#758195]" />
          <input
            aria-label="Tìm công việc"
            placeholder="Tìm mã hoặc tên công việc"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 w-full rounded-[3px] border border-[#dfe1e6] bg-[#fafbfc] pl-9 pr-8 text-[13px] outline-none focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500"
          />
          {search && (
            <button
              aria-label="Xóa tìm kiếm"
              onClick={() => setSearch('')}
              className="absolute right-2 top-2.5 text-slate-400"
            >
              <X size={14} />
            </button>
          )}
        </div>
        {renderAssigneeFilter?renderAssigneeFilter(person,setPerson):<LocalEntityPicker label="Lọc người phụ trách" value={person} onValueChange={setPerson} className="w-full sm:w-64"
          options={[{value:'',label:'Người phụ trách'},{value:'__none',label:'Chưa phân công'},...people.map(name=>({value:name,label:name}))]}/>}

        <button
          onClick={() => setUnfinishedOnly((value) => !value)}
          aria-pressed={unfinishedOnly}
          className={cn(
            'flex h-8 items-center gap-2 rounded-[3px] px-2.5 text-[13px]',
            unfinishedOnly ? 'bg-blue-50 text-blue-700' : 'text-[#626f86] hover:bg-slate-50',
          )}
        >
          <ListFilter size={14} /> Chưa hoàn thành
        </button>
        {filtered && (
          <button
            className="text-[11px] text-blue-600 hover:underline"
            onClick={() => {
              setSearch('');
              setPerson('');
              setUnfinishedOnly(false);
            }}
          >
            Xóa bộ lọc
          </button>
        )}
      </div>
      {!data.issueTypes.length && (
        <p
          role="status"
          className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
        >
          Dự án chưa có loại công việc. Hãy cấu hình loại công việc trước khi tạo mới.
        </p>
      )}
      {filtered && (
        <p className="mb-3 text-[11px] text-slate-500">Bỏ bộ lọc để kéo và sắp xếp toàn bộ backlog.</p>
      )}
      {/* Đổi độ mở cây chỉ ảnh hưởng hiển thị; không đổi rank, sprint hoặc dữ liệu công việc. */}
      <div className="mb-3 flex flex-wrap gap-2"><Button size="xs" className={secondaryAction} onClick={()=>{setCollapsed(new Set());setExpandedIssues(new Set(allIssues.map(i=>i.id)));}}>Mở rộng tất cả</Button><Button size="xs" className={secondaryAction} onClick={()=>setExpandedIssues(new Set())}>Thu gọn công việc con</Button></div>
      {data.sprints.some(s=>s.state==='ACTIVE')&&<p className="mb-3 text-xs text-[#44546f]">Hoàn tất {data.sprints.find(s=>s.state==='ACTIVE')!.name} trước khi bắt đầu sprint khác.</p>}
      <DragDropContext onDragEnd={dragEnd}>
        <div className="space-y-6">
          {groups.map((group) => {
            const key = groupKey(group.id),
              closed = collapsed.has(key),
              shown = group.shown;
            const sprint = group.sprint,
              completed = group.issues.filter(done).length;
            return (
              <section key={key} aria-label={group.name} className="bg-[#f4f5f7]">
                <div className="flex min-h-11 flex-wrap items-center gap-2 px-2 py-2 sm:px-3">
                  <button
                    onClick={() => toggle(key)}
                    aria-expanded={!closed}
                    aria-label={`${closed ? 'Mở' : 'Thu gọn'} ${group.name}`}
                    className="flex min-w-0 items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-blue-500"
                  >
                    {closed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                    <span className="text-[14px] font-semibold">{group.name}</span>
                  </button>
                  <span className="px-1 text-[12px] text-[#6b778c]">
                    Đang hiện {closed?0:shown.length}/{group.issues.length} công việc
                  </span>
                  {sprint?.state === 'ACTIVE' && (
                    <span className="rounded bg-[#e9f2ff] px-2 py-1 text-xs font-semibold text-[#0747a6]">
                      Đang diễn ra
                    </span>
                  )}
                  {sprint?.startDate && (
                    <span className="hidden items-center gap-1.5 text-[11px] text-[#6b778c] xl:flex">
                      <CalendarDays size={12} />
                      {dateLabel(sprint.startDate)} – {dateLabel(sprint.endDate)}
                    </span>
                  )}
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                    <span
                      title="Tổng story points"
                      className="min-w-6 rounded-full bg-[#dfe1e6] px-1.5 py-0.5 text-center text-[11px] font-medium text-[#42526e]"
                    >
                      {points(group.issues)} điểm
                    </span>
                    {sprint && onManageSprint && permissions.sprint && (
                      <>
                        <Button variant="secondary" className={secondaryAction} size="xs" disabled={busy || writeDisabled}
                          onClick={() => onManageSprint(sprint.id, 'edit')}>Sửa sprint</Button>
                        {sprint.state === 'FUTURE' && (
                          <Button variant="secondary" className={cn(secondaryAction,'text-[#c9372c] hover:bg-[#ffebe6]')} size="xs" disabled={busy || writeDisabled}
                            onClick={() => onManageSprint(sprint.id, 'delete')}>Xóa sprint</Button>
                        )}
                      </>
                    )}
                    {sprint?.state === 'ACTIVE' && (
                      <Button
                        variant="secondary"
                        className={secondaryAction}
                        size="xs"
                        onClick={() => {setCompleteTarget('');setComplete(sprint);}}
                        disabled={busy || !permissions.sprint}
                      >
                        Hoàn tất sprint
                      </Button>
                    )}
                    {sprint?.state === 'FUTURE' && (
                      <Button
                        variant="secondary"
                        className={secondaryAction}
                        size="xs"
                        disabled={
                          busy || !permissions.sprint || !group.issues.length || data.sprints.some((item) => item.state === 'ACTIVE')
                        }
                        title={
                          busy?'Đang xử lý thao tác':!permissions.sprint?'Bạn không có quyền quản lý sprint':!group.issues.length?'Thêm công việc trước khi bắt đầu sprint':data.sprints.some(item=>item.state==='ACTIVE')?'Cần hoàn tất '+data.sprints.find(item=>item.state==='ACTIVE')!.name+' trước':undefined
                        }
                        onClick={() => execute(() => actions.startSprint(sprint.id))}
                      >
                        Bắt đầu sprint
                      </Button>
                    )}
                  </div>
                </div>
                {!closed && (
                  <>
                    {sprint?.goal && (
                      <p className="px-8 pb-2 text-[12px] text-[#6b778c]">
                        <span className="font-medium">Mục tiêu: </span>
                        {sprint.goal}
                      </p>
                    )}
                    <Droppable droppableId={key} isDropDisabled={filtered || busy || (group.id === null ? !permissions.rank && !permissions.sprint : !permissions.sprint)}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={cn(
                            'mx-2 min-h-[38px] pb-2 transition-colors',
                            snapshot.isDraggingOver && 'bg-blue-50/70',
                          )}
                        >
                          {/* Handle là button để dùng được bàn phím; cho phép dnd nhận sự kiện từ đúng button handle này. */}
                          {shown.map(({ issue, depth, hasChildren }, index) => (
                            <Draggable
                              key={issue.id}
                              draggableId={String(issue.id)}
                              index={index}
                              isDragDisabled={filtered || busy || (group.id === null ? !permissions.rank && !permissions.sprint : !permissions.sprint)}
                              disableInteractiveElementBlocking
                            >
                              {(drag, dragSnapshot) => (
                                <div
                                  ref={drag.innerRef}
                                  {...drag.draggableProps}
                                  style={depth ? { ...drag.draggableProps.style, paddingInlineStart: 8 + Math.min(depth, 4) * 16 } : drag.draggableProps.style}
                                  className={cn(
                                    'group flex min-h-[44px] items-center gap-2 border-b border-[#ebecf0] bg-white px-1.5 sm:min-h-[36px] sm:gap-2.5 sm:px-2',
                                    dragSnapshot.isDragging
                                      ? 'border border-blue-300 shadow-md'
                                      : 'hover:bg-[#ebf2f9]',
                                  )}
                                >
                                  <button
                                    type="button"
                                    {...drag.dragHandleProps}
                                    aria-label={`Sắp xếp ${issue.key}`}
                                    className={cn(
                                      'shrink-0 p-0.5 text-[#626f86]',
                                      filtered || busy
                                        ? 'invisible'
                                        : 'opacity-60 group-hover:opacity-100 focus:opacity-100',
                                    )}
                                  >
                                    <GripVertical size={14} />
                                  </button>
                                  <span className="grid size-6 shrink-0 place-items-center text-[#6b778c]"
                                    title={issue.parentIssueId == null ? undefined : issueKeys.has(issue.parentIssueId)
                                      ? 'Công việc con của ' + issueKeys.get(issue.parentIssueId) : 'Công việc con'}>
                                    {hasChildren && !filtered
                                      ? <IssueChildrenToggle issueKey={issue.key} expanded={expandedIssues.has(issue.id)}
                                          toggle={() => toggleIssue(issue.id)} />
                                      : issue.parentIssueId != null && <CornerDownRight size={14} aria-hidden />}
                                  </span>
                                  <IssueType type={issue.type} />
                                  <button
                                    className="min-w-0 flex-1 text-left sm:flex sm:items-center sm:gap-3"
                                    onClick={() => onOpenIssue ? onOpenIssue(issue.id) : setSelectedId(issue.id)}
                                  >
                                    <span
                                      className={cn(
                                        'mr-2 inline-block shrink-0 text-[12px] text-[#6b778c] sm:mr-0',
                                        done(issue) && 'line-through',
                                      )}
                                    >
                                      {issue.key}
                                    </span>
                                    <span
                                      className={cn(
                                        'text-[13px] leading-6 text-[#172b4d] hover:text-[#0052cc] sm:truncate',
                                        done(issue) && 'text-[#758195]',
                                      )}
                                    >
                                      {issue.title}
                                    </span>
                                    {issue.parentIssueId!=null&&!group.issues.some(parent=>parent.id===issue.parentIssueId)&&<span className="block text-xs text-[#44546f] sm:ml-1">Cha: {issueKeys.get(issue.parentIssueId)||'công việc ngoài nhóm đang tải'} (ở nhóm khác)</span>}
                                  </button>
                                  <span className="hidden shrink-0 sm:block">
                                    <Status issue={issue} />
                                  </span>
                                  <span
                                    title={`Ưu tiên: ${priorityLabel(issue.priority)}`}
                                    className={cn(
                                      'hidden shrink-0 sm:block',
                                      /high/i.test(issue.priority)
                                        ? 'text-[#d54c42]'
                                        : /low/i.test(issue.priority)
                                          ? 'text-blue-500'
                                          : 'text-[#a2aab6]',
                                    )}
                                  >
                                    {/high/i.test(issue.priority) ? (
                                      <ArrowUp size={15} />
                                    ) : /low/i.test(issue.priority) ? (
                                      <ArrowDown size={15} />
                                    ) : (
                                      <Equal size={15} />
                                    )}
                                  </span>
                                  <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-[#dfe1e6] px-2 py-0.5 text-xs font-medium text-[#44546f]">
                                    {issue.points||0} điểm
                                  </span>
                                  {renderAssigneeAvatar?renderAssigneeAvatar(issue):<Person name={issue.assignee} small />}
                                  <DropdownMenu onOpenChange={()=>setSprintSearch('')}>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        className="rounded p-1 text-[#758195] hover:bg-slate-200"
                                        aria-label={`Thao tác ${issue.key}`}
                                        disabled={busy}
                                      >
                                        <MoreHorizontal size={16} />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem onSelect={() => onOpenIssue ? onOpenIssue(issue.id) : setSelectedId(issue.id)}>
                                        Xem chi tiết
                                      </DropdownMenuItem>
                                      {group.id!==null&&<DropdownMenuItem disabled={!permissions.sprint||busy||moving||moveUncertain}
                                        onSelect={()=>queueMove(issue.id,group.id,null)}>Đưa về backlog</DropdownMenuItem>}
                                      <div><div className="p-2"><input type="search" aria-label="Tìm sprint đích" placeholder="Tìm sprint…" value={sprintSearch} onChange={e=>setSprintSearch(e.target.value)} onKeyDown={e=>e.stopPropagation()} className={fieldClass}/></div>
                                        <div className="max-h-60 overflow-y-auto">{data.sprints.filter(target=>target.id!==group.id&&normalized(target.name).includes(normalized(sprintSearch))).map(target=>
                                          <DropdownMenuItem key={target.id} disabled={!permissions.sprint||busy||moving||moveUncertain}
                                            onSelect={()=>queueMove(issue.id,group.id,target.id)}>Chuyển tới {target.name}</DropdownMenuItem>)}</div>
                                      </div>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {!shown.length && (
                            <div className="px-6 py-8 text-center">
                              <p className="text-xs text-[#626f86]">
                                {filtered
                                  ? 'Không có công việc khớp bộ lọc.'
                                  : sprint
                                    ? 'Sprint chưa có công việc. Kéo từ backlog để bắt đầu lên kế hoạch.'
                                    : 'Backlog đang trống. Tạo công việc đầu tiên cho dự án.'}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </Droppable>
                    {(
                      <button
                        disabled={busy || writeDisabled || !permissions.create || (group.id !== null && !permissions.sprint) || !data.issueTypes.length || (!onCreateIssue && !createIssue)}
                        aria-label={'Tạo công việc trong '+group.name}
                        className="flex min-h-10 w-full items-center gap-2 border border-dashed border-[#dcdfe4] bg-white px-6 py-2 text-left text-[13px] text-[#626f86] hover:bg-[#f7f8f9] hover:text-[#0052cc] disabled:opacity-40"
                        onClick={()=>openCreateIssue(group.id)}
                      >
                        <Plus size={15} /> Tạo công việc
                      </button>
                    )}
                    {sprint?.state === 'ACTIVE' && group.issues.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3 px-4 pb-3 text-[#44546f]">
                        <span className="text-xs text-[#44546f]">
                          {completed}/{group.issues.length} hoàn thành
                        </span>
                        <div role="progressbar" aria-label={'Tiến độ '+group.name} aria-valuenow={Math.round(completed/group.issues.length*100)} aria-valuemin={0} aria-valuemax={100} title={completed+' hoàn thành / '+group.issues.length+' công việc'} className="flex h-2.5 max-w-[240px] flex-1 overflow-hidden rounded-full bg-[#dcdfe4]">
                          <span aria-hidden="true" className="bg-[#22a06b]" style={{width:completed/group.issues.length*100+'%'}}/>
                          <span aria-hidden="true" className="bg-[#0c66e4]" style={{width:group.issues.filter(i=>i.statusCategory==='IN_PROGRESS').length/group.issues.length*100+'%'}}/>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </DragDropContext>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDialog(null);
        }}
      >
        <DialogContent
          className="max-w-[480px] rounded-[3px] sm:rounded-[3px]"
          style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}
        >
          <DialogHeader>
            <DialogTitle>{dialog === 'sprint' ? 'Tạo sprint mới' : 'Tạo công việc'}</DialogTitle>
            <DialogDescription>
              {writeDisabled ? 'Dữ liệu chưa tải được. Đóng hộp thoại và thử tải lại.' : dialog === 'sprint'
                ? 'Nhập tên, mục tiêu và thời gian của sprint.'
                : createTarget === null ? 'Công việc mới sẽ được thêm vào backlog của dự án.' : 'Công việc mới sẽ được tạo trong sprint đã chọn.'}
            </DialogDescription>
          </DialogHeader>
          {dialog && (
            <PlanningForm
              key={dialog}
              mode={dialog}
              data={data}
              busy={busy}
              writeDisabled={writeDisabled}
              onCancel={() => setDialog(null)}
              onSubmit={async (form) => {
                const success =
                  dialog === 'sprint'
                    ? await execute(
                        () =>
                          actions.createSprint({
                            name: String(form.get('name')),
                            goal: String(form.get('goal')),
                            startDate: String(form.get('startDate')),
                            endDate: String(form.get('endDate')),
                          }),
                      )
                    : !!createIssue && await execute(
                        () =>
                          createIssue({
                            title: String(form.get('name')),
                            typeId: Number(form.get('typeId')),
                            priority: String(form.get('priority')),
                            ...(createTarget !== null ? {sprintId:createTarget} : {}),
                          }),
                      );
                if (success) setDialog(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!move} onOpenChange={open=>{if(!open&&!moving&&!busy)setMove(null);}}>
        <DialogContent className="max-w-[440px] rounded-[6px] sm:rounded-[6px]" onEscapeKeyDown={e=>{if(moving||busy)e.preventDefault();}} onPointerDownOutside={e=>{if(moving||busy)e.preventDefault();}}>
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-lg"><AlertTriangle size={20} className="text-[#ffab00]"/>Chuyển công việc</DialogTitle>
            <DialogDescription>Phạm vi sprint sẽ thay đổi.</DialogDescription></DialogHeader>
          <p className="text-sm leading-6 text-[#42526e]"><strong>{move?.issueKey}</strong> sẽ được chuyển từ <strong>{move?.fromName}</strong> sang <strong>{move?.toName}</strong>.</p>
          {moveError?<InlineAlert tone="error">{moveError}</InlineAlert>:move&&!moving&&!busy&&!sprintMoveAvailable(data,move)&&<InlineAlert tone="warning">Danh sách đã thay đổi. Hãy tải lại backlog.</InlineAlert>}
          <DialogFooter><Button type="button" className={secondaryAction} variant="secondary" disabled={moving||busy} onClick={()=>setMove(null)}>Hủy</Button>
            {moveUncertain?<Button type="button" className={primaryAction} onClick={()=>window.location.reload()}>Tải lại backlog</Button>
              :<Button type="button" className={primaryAction} disabled={moving||busy||writeDisabled||!permissions.sprint||!move||!sprintMoveAvailable(data,move)} onClick={()=>void confirmMove()}>{moving?'Đang chuyển…':'Xác nhận'}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!complete}
        onOpenChange={(open) => {
          if (!open && !busy) setComplete(null);
        }}
      >
        <DialogContent
          className="max-w-[480px] rounded-[3px] sm:rounded-[3px]"
          style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}
        >
          <DialogHeader>
            <DialogTitle>Hoàn tất {complete?.name}</DialogTitle>
            <DialogDescription>{writeDisabled ? 'Dữ liệu chưa tải được. Đóng hộp thoại và thử tải lại.' : 'Công việc đã hoàn thành được giữ lại trong lịch sử sprint.'}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (!complete) return;
              const target = new FormData(event.currentTarget).get('target');
              if (
                await execute(
                  () => actions.completeSprint(complete.id, target ? Number(target) : null),
                )
              )
                setComplete(null);
            }}
          >
            <p className="mb-4 text-sm text-slate-600">
              Có <strong>{complete?.issues.filter((issue) => !done(issue)).length}</strong> công việc chưa
              hoàn thành. Bạn muốn chuyển chúng đến đâu?
            </p>
            <label className="text-xs font-medium">
              Chuyển công việc chưa hoàn thành
              <LocalEntityPicker name="target" label="Chuyển công việc chưa hoàn thành" value={completeTarget} onValueChange={setCompleteTarget}
                options={[{value:'',label:'Product backlog'},...data.sprints.filter(s=>s.id!==complete?.id&&s.state==='FUTURE').map(s=>({value:String(s.id),label:s.name}))]}/>

            </label>
            <DialogFooter className="mt-6">
              <Button
                className={secondaryAction}
                type="button"
                variant="secondary"
                onClick={() => setComplete(null)}
                disabled={busy}
              >
                Hủy
              </Button>
              <Button className={primaryAction} disabled={busy || writeDisabled}>
                Hoàn tất sprint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <SheetContent
          className="w-full overflow-y-auto px-6 sm:w-[540px] sm:max-w-[540px]"
          style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}
        >
          <SheetHeader className="mb-7 text-left">
            <div className="mb-4 flex items-center gap-2">
              <span className="rounded bg-blue-50 p-1 text-blue-600">
                <SquareCheck size={15} />
              </span>
              <span className="text-xs font-medium text-slate-500">{selected?.key}</span>
            </div>
            <SheetTitle className="pr-5 text-xl leading-8 text-[#172b4d]">{selected?.title}</SheetTitle>
            <SheetDescription>Chi tiết công việc</SheetDescription>
          </SheetHeader>
          {selected && (
            <IssueDetails
              key={selected.id}
              issue={selected}
              busy={busy}
              save={(edit) => execute(() => actions.editIssue(selected.id, edit))}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Form dùng ID loại được cấu hình trong project; trình duyệt kiểm trường bắt buộc/ngày trước khi gửi controller. */
function PlanningForm({
  mode,
  data,
  busy,
  writeDisabled,
  onSubmit,
  onCancel,
}: {
  mode: 'sprint' | 'issue';
  data: PlanningData;
  busy: boolean;
  writeDisabled: boolean;
  onSubmit: (form: FormData) => Promise<void>;
  onCancel: () => void;
}) {
  const defaultType = data.issueTypes.find((type) => type.isDefault)?.id ?? data.issueTypes[0]?.id;
  return (
    <form
      className="mt-2 space-y-4"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit(new FormData(event.currentTarget));
      }}
    >
      <label className="block text-xs font-medium text-[#44546f]">
        {mode === 'sprint' ? 'Tên sprint' : 'Tên công việc'} <span className="text-red-500">*</span>
        <input
          name="name"
          required
          maxLength={mode === 'sprint' ? 100 : 255}
          placeholder={
            mode === 'sprint'
              ? `Sprint ${String(data.sprints.length + 1).padStart(2, '0')}`
              : 'Nhóm cần hoàn thành điều gì?'
          }
          className={`${fieldClass} mt-2`}
          autoFocus
        />
      </label>
      {mode === 'sprint' ? (
        <>
          <label className="block text-xs font-medium text-[#44546f]">
            Mục tiêu sprint
            <textarea
              name="goal"
              placeholder="Nhập mục tiêu sprint"
              rows={3}
              className={`${fieldClass} mt-2 h-auto py-3`}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#44546f]">
              Ngày bắt đầu
              <input type="date" name="startDate" className={`${fieldClass} mt-2 px-2`} />
            </label>
            <label className="text-xs font-medium text-[#44546f]">
              Ngày kết thúc
              <input type="date" name="endDate" className={`${fieldClass} mt-2 px-2`} />
            </label>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-medium text-[#44546f]">
            Loại công việc
            <SelectField name="typeId" defaultValue={defaultType} required className={`${fieldClass} mt-2`}>
              {data.issueTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </SelectField>
          </label>
          <label className="text-xs font-medium text-[#44546f]">
            Ưu tiên
            <SelectField name="priority" defaultValue="MEDIUM" className={`${fieldClass} mt-2`}>
              <option value="HIGHEST">Cao nhất</option>
              <option value="HIGH">Cao</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="LOW">Thấp</option>
              <option value="LOWEST">Thấp nhất</option>
            </SelectField>
          </label>
        </div>
      )}
      <DialogFooter className="!mt-6 border-t pt-4">
        <Button
          className={secondaryAction}
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={busy}
        >
          Hủy
        </Button>
        <Button className={primaryAction} disabled={busy || writeDisabled || (mode === 'issue' && !data.issueTypes.length)}>
          {busy ? 'Đang lưu…' : mode === 'sprint' ? 'Tạo sprint' : 'Tạo công việc'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function dateLabel(value: string | null) {
  if (!value) return 'Chưa đặt ngày';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa đặt ngày'
    : new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(date);
}
