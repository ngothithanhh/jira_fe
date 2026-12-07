'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {BoardLanes} from './lanes';
import {PriorityBadge} from '../display-badges';
import {STATUS_STYLES} from '@/components/project-ui/theme';
import {SelectField} from '@/components/project-ui/select-field';
import {ProjectPageHeader as PageHeading} from '../projects/page-header';
import {useRef,useState} from 'react';
import {useParams,usePathname,useRouter,useSearchParams} from 'next/navigation';
import {useQueryClient} from '@tanstack/react-query';
import {DragDropContext,Draggable,Droppable,type DropResult} from '@hello-pangea/dnd';
import {AlertTriangle,ChevronDown,MoreHorizontal,Plus,RefreshCw,Settings2} from 'lucide-react';
import {Avatar,Btn,EmptyState,Field,InlineAlert,LinkBtn,Modal,PointsBadge,TypeIcon,TextInput} from '@/components/project-ui/kit';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {completeConnectedMutation,connectedRequest} from '../client';
import {projectIdFromRoute} from '../projects/model';
import {useProjectMutationScope} from '../projects/queries';
import {useIssueContext,useIssueReferences,useIssueWrite} from '../issues/queries';
import {IssuePanel} from '../issues/panel';
import type {IssueDto,StatusDto} from '../issues/model';
import {boardDataKey,useConnectedBoardData,useConnectedBoards} from './queries';
import {allowedBoardTargets,boardSprintIssueIds,buildBoardView,emptyFilter,isEpicType,placeBoardCard,toGlobalBoardPosition,type BoardDto,type CardDto,type BoardData} from './model';
import {BoardConfiguration,CreateBoard} from './configuration';
import {ConnectedEntityPicker} from '../lookups/picker';

/** Remount toàn bộ board khi đổi project để draft/ID cột của project trước không đi theo URL mới. */
export function ConnectedBoardScreen(){
  const params=useParams<{projectId:string}>();const id=projectIdFromRoute(params.projectId);
  return id===null?<InlineAlert tone="error">ID dự án không hợp lệ.</InlineAlert>:<ProjectBoard key={id} projectId={id}/>;
}

/** Selector chỉ nhận ID thật trong catalog; query ID lạ báo lỗi, không tự mở một board/sprint khác. */
function ProjectBoard({projectId}:{projectId:number}){
  const params=useSearchParams();const catalog=useConnectedBoards(projectId,params.has('boardId')?projectIdFromRoute(params.get('boardId')||''):undefined,params.has('sprintId')?projectIdFromRoute(params.get('sprintId')||''):undefined);const context=useIssueContext(projectId);const router=useRouter();const pathname=usePathname();
  const [creating,setCreating]=useState(false);const [config,setConfig]=useState<BoardDto|null>(null);
  const change=(key:string,value:string|null)=>{const next=new URLSearchParams(params.toString());if(value===null)next.delete(key);else next.set(key,value);router.replace(pathname+(next.size?'?'+next.toString():''),{scroll:false});};
  const boards=catalog.data?.boards||[];const sprints=catalog.data?.sprints.filter((s)=>s.state!=='FUTURE')||[];
  const boardId=params.has('boardId')?projectIdFromRoute(params.get('boardId')||''):boards[0]?.boardId??null;
  const sprintId=params.has('sprintId')?projectIdFromRoute(params.get('sprintId')||''):sprints.find((s)=>s.state==='ACTIVE')?.sprintId??null;
  const board=boards.find((b)=>b.boardId===boardId);
  const invalidBoard=params.has('boardId')&&!board;const invalidSprint=params.has('sprintId')&&!sprints.some((s)=>s.sprintId===sprintId);
  if(!catalog.data)return catalog.error?<InlineAlert tone="error">{catalog.error.message}<Btn onClick={()=>void catalog.refetch()}>Thử lại</Btn></InlineAlert>:<p role="status">Đang tải board…</p>;
  return <>
    <PageHeading title="Bảng Scrum" description={context.project.data?.project.projectName} actions={<>{(!board||invalidBoard||invalidSprint)&&<Btn disabled={catalog.isFetching} onClick={()=>void catalog.refetch()}><RefreshCw/>Tải lại</Btn>}{context.permitted('MANAGE_BOARD')&&<><Btn onClick={()=>setCreating(true)}><Plus/>Tạo board</Btn>{board&&<Btn onClick={()=>setConfig(board)}><Settings2/>Cấu hình board</Btn>}</>}</>}/>
    {catalog.error&&<InlineAlert tone="error">{catalog.error.message} Dữ liệu đang hiển thị là lần tải trước.</InlineAlert>}
    <div className="mb-4 flex flex-wrap gap-2">
      <ConnectedEntityPicker className="w-full sm:w-72" kind="boards" projectId={projectId} label="Chọn board" value={String(boardId??'')} selectedLabel={board?.boardName} onValueChange={id=>change('boardId',id)}/>
      <ConnectedEntityPicker className="w-full sm:w-80" kind="sprints" state="STARTED" projectId={projectId} label="Chọn sprint" value={String(sprintId??'')} selectedLabel={sprints.find(s=>s.sprintId===sprintId)?.sprintName} onValueChange={id=>change('sprintId',id)}/>
    </div>
    {invalidBoard||invalidSprint?<InlineAlert tone="error">Board/sprint không tồn tại trong dự án hoặc chưa được bắt đầu. <LinkBtn href={pathname}>Mở board mặc định</LinkBtn></InlineAlert>
      :board?<SelectedBoard key={`${board.boardId}:${sprintId}`} projectId={projectId} boardId={board.boardId} sprintId={sprintId} catalogFailed={!!catalog.error} reloadCatalog={()=>void catalog.refetch()}/>
      :<EmptyState title="Dự án chưa có Scrum board" description="Tạo board rồi ánh xạ trạng thái vào các cột để theo dõi sprint."/>}
    {creating&&<CreateBoard projectId={projectId} blocked={!!catalog.error} onClose={()=>setCreating(false)} onCreated={(b)=>{setCreating(false);change('boardId',String(b.boardId));setConfig(b);}}/>}
    {config&&<ConfigurationLoader key={config.boardId} projectId={projectId} snapshot={config} selected={config.boardId===boardId} onClose={()=>setConfig(null)} onDeleted={()=>{setConfig(null);change('boardId',null);}}/>}
  </>;
}

/** Modal giữ snapshot khi tải lại sau lưu. Đang đọc dữ liệu/quyền chỉ khóa ghi, không được coi là đọc lỗi. */
function ConfigurationLoader({projectId,snapshot,selected,onClose,onDeleted}:{projectId:number;snapshot:BoardDto;selected:boolean;onClose:()=>void;onDeleted:()=>void}){
  const data=useConnectedBoardData(projectId,snapshot.boardId,null);
  const {permitted,project}=useIssueContext(projectId);
  // projectId là dự án trên URL; snapshot.boardId là board đang mở. Refetch sau PATCH không đổi hai ID này.
  const readPending=data.isPending||data.isFetching||project.isPending||project.isFetching;
  const readFailed=!!data.error||project.isError||(!project.isPending&&!permitted('MANAGE_BOARD'));
  // Thử lại chỉ đọc board và quyền của cùng dự án; không gửi lại PATCH đã lưu thành công.
  const retryRead=()=>{void Promise.allSettled([data.refetch(),project.refetch()]);};
  return <BoardConfiguration projectId={projectId} board={data.data?.board||snapshot} cards={data.data?.cards||[]} readFailed={readFailed} readPending={readPending} onRetryRead={retryRead} selected={selected} onClose={onClose} onDeleted={onDeleted}/>;
}

type Pending={card:CardDto;columnId?:number;index?:number;allowed:StatusDto[]};

function EpicBadge({ epic, onOpen }: { epic: IssueDto | undefined; onOpen: (issueId: number) => void }) {
  if (!epic) return null;
  const label = epic.issueKey + ' ' + epic.summary;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" title={label} aria-label={'Epic ' + label}
        className="inline-flex h-5 max-w-full items-center gap-1 rounded border border-[#9bdaf5] bg-white px-1 text-xs text-[#172b4d] hover:bg-[#e7f6fc] focus-visible:outline focus-visible:outline-[#227c9d]">
        <span aria-hidden className="size-3 shrink-0 rounded-[2px] bg-[#227c90]" />
        <span className="truncate">{label}</span>
        <ChevronDown size={12} className="shrink-0" aria-hidden />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start">
      <DropdownMenuItem onSelect={() => onOpen(epic.issueId)}>Xem Epic</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

/** Board giữ toàn project để tính rank/WIP; chỉ card thuộc sprint đang chọn mới xuất hiện trong các cột. */
function SelectedBoard({projectId,boardId,sprintId,catalogFailed,reloadCatalog}:{projectId:number;boardId:number;sprintId:number|null;catalogFailed:boolean;reloadCatalog:()=>void}){
  const query=useConnectedBoardData(projectId,boardId,sprintId);const refs=useIssueReferences(projectId);const context=useIssueContext(projectId);
  const write=useIssueWrite(projectId);const client=useQueryClient();const capture=useProjectMutationScope();
  const [filter,setFilter]=useState(emptyFilter);const [pending,setPending]=useState<Pending|null>(null);const [selected,setSelected]=useState<number|null>(null);const [localError,setLocalError]=useState('');const [checking,setChecking]=useState(false);const checkingRef=useRef(false);
  const [preview,setPreview]=useState<{actor:number;card:CardDto}|null>(null);
  const data=query.data;const failed=!!query.error||!!refs.error||catalogFailed;
  const editable=context.permitted('EDIT_ISSUE')&&data?.sprint?.state==='ACTIVE'&&!failed;
  const busy=write.busy||checking;
  const latest=useRef({data,editable,writing:write.busy});
  latest.current={data,editable,writing:write.busy};

  /** Gửi đúng snapshot version đã quyết định; kiểm lại mapping của cột, không tự thay version rồi replay. */
  async function commit(card:CardDto,columnId:number,statusId:number,index:number){
    // Workflow có thể chờ lâu; kiểm render mới nhất thay vì editable/data của closure lúc bắt đầu kéo.
    const state=latest.current;
    const actor=context.actor;
    const current=capture();
    try{
      if(!state.data||!sprintId||!state.editable||state.writing||actor===undefined)return;
      const column=state.data.board.columns.find((c)=>c.columnId===columnId);
      if(!column?.mappedStatusIds.includes(statusId)){setLocalError('Mapping đã thay đổi. Tải lại board trước khi chuyển.');return;}
      const issueId=card.issue.issueId;
      const position=toGlobalBoardPosition(state.data,issueId,columnId,index);
      const key=boardDataKey(actor,projectId,boardId,sprintId);
      setPreview({actor,card:{...card,columnId,position}});
      await write.run<CardDto>(`boards/${boardId}/issues/${issueId}/move`,{method:'PUT',body:JSON.stringify({columnId,statusId,position,expectedVersion:card.version,sprintId})},`Đã chuyển ${card.issue.issueKey}`,()=>setPending(null),()=>{
        // Lượt đọc mới có thể đang chờ khóa phiên của chính mutation; không dùng snapshot cũ để gửi card.
        const cached = client.getQueryState<BoardData>(key);
        return latest.current.editable && cached?.status==='success' && cached.fetchStatus==='idle' && cached.data===state.data;
      },(saved)=>{
        if(saved?.issue?.issueId!==issueId||saved.issue.projectId!==projectId||saved.columnId!==columnId)return;
        // Giữ vị trí đã lưu nếu GET sau PUT lỗi, đồng thời giữ snapshot mới hơn nếu đã có.
        client.setQueryData<BoardData>(key,(cached)=>{
          const previous=cached?.cards.find((item)=>item.issue.issueId===issueId);
          return cached&&previous&&previous.version===card.version&&cached.board.columns.some((item)=>item.columnId===columnId)
            ?placeBoardCard(cached,saved):cached;
        });
      });
    }catch(error){
      // Lỗi tính vị trí xảy ra trước request cũng cần được hiện; không nuốt lỗi khi scope card đích vừa thay đổi.
      if(actor!==undefined&&current())await completeConnectedMutation(actor,current,()=>setLocalError(error instanceof Error?error.message:'Không thể chuyển card.'));
    }finally{
      setPreview(null);
    }
  }

  /** Chờ workflow rồi kiểm lại actor dưới khóa trước mở dialog/gửi PUT; kết quả của board/sprint cũ bị bỏ. */
  async function requestMove(card:CardDto,columnId?:number,index?:number){
    const actor=context.actor;
    if(!editable||busy||checkingRef.current||!actor||!data)return;
    const current=capture();checkingRef.current=true;setChecking(true);setLocalError('');
    let openedDialog=false;
    try{
      if(columnId!==undefined&&index!==undefined){
        const position=toGlobalBoardPosition(data,card.issue.issueId,columnId,index);
        setPreview({actor,card:{...card,columnId,position}});
      }
      const allowed=await client.fetchQuery({queryKey:['connected','transitions',actor,projectId,card.issue.statusId],staleTime:0,queryFn:()=>connectedRequest<StatusDto[]>(`projects/${projectId}/workflows/allowed-transitions?currentStatusId=${card.issue.statusId}`)});
      let single:number|undefined;
      const col=data.board.columns.find((c)=>c.columnId===columnId);
      const targets=col?(card.columnId===col.columnId?[card.issue.statusId]:allowedBoardTargets(card,col,allowed)):[];
      if(col&&targets.length===0)throw new Error('Workflow không cho phép chuyển sang cột này.');
      await completeConnectedMutation(actor,current,()=>{
        if(!latest.current.editable)return;
        if(col&&targets.length===1)single=targets[0];
        else{openedDialog=true;setPending({card,columnId,index,allowed});}
      });
      if(single!==undefined&&current())await commit(card,columnId!,single,index!);
    }catch(e){if(current())await completeConnectedMutation(actor,current,()=>setLocalError(e instanceof Error?e.message:'Không đọc được workflow.'));}
    finally{if(!openedDialog)setPreview(null);checkingRef.current=false;if(current())setChecking(false);}
  }

  if(!data)return query.error?<InlineAlert tone="error">{query.error.message}<Btn onClick={()=>void query.refetch()}>Thử lại</Btn></InlineAlert>:<p role="status">Đang tải card…</p>;
  // Bản xem trước chỉ dùng để render. Guard và payload vẫn đọc snapshot máy chủ.
  const previewCard=editable&&preview?.actor===context.actor?preview?.card:undefined;
  const showPreview=previewCard&&data.cards.some((card)=>card.issue.issueId===previewCard.issue.issueId&&card.version===previewCard.version)
    &&data.board.columns.some((column)=>column.columnId===previewCard.columnId);
  const view=buildBoardView(showPreview?placeBoardCard(data,previewCard):data,filter);const dragDisabled=!editable||busy||view.filtered;
  function dragEnd(result:DropResult){
    if(!result.destination||dragDisabled||!data)return;
    if(result.source.droppableId===result.destination.droppableId&&result.source.index===result.destination.index)return;
    const card=data.cards.find((c)=>String(c.issue.issueId)===result.draggableId);if(card)void requestMove(card,Number(result.destination.droppableId),result.destination.index);
  }
  return <>
    <div className="mb-4 flex flex-wrap gap-2"><TextInput className="w-full sm:w-60" aria-label="Tìm trên board" placeholder="Tìm mã hoặc tên công việc" value={filter.keyword} maxLength={200} onChange={(e)=>setFilter({...filter,keyword:e.target.value})}/>
      <ConnectedEntityPicker className="w-full sm:w-64" kind="members" projectId={projectId} label="Lọc người phụ trách trên board" value={filter.assignee} onValueChange={id=>setFilter({...filter,assignee:id})} special={[{value:'',label:'Mọi người phụ trách'},{value:'none',label:'Chưa phân công'}]}/>
      <SelectField className="w-auto" aria-label="Lọc loại trên board" value={filter.typeId} onValueChange={nextValue=>setFilter({...filter,typeId:nextValue})}><option value="">Mọi loại</option>{refs.data?.types.filter((t)=>!isEpicType(t.issueTypeName)).map((t)=><option key={t.issueTypeId} value={t.issueTypeId}>{t.issueTypeName}</option>)}</SelectField>
      {view.filtered&&<Btn variant="link" onClick={()=>setFilter(emptyFilter)}>Xóa bộ lọc</Btn>}<Btn className="ml-auto" disabled={busy||query.isFetching} onClick={()=>{void query.refetch();void refs.refetch();reloadCatalog();}}><RefreshCw/>Tải lại</Btn>
    </div>
    {(query.error||refs.error)&&<InlineAlert tone="error">{query.error?.message||refs.error?.message} Bản đã tải được giữ lại; tải lại thành công trước khi ghi tiếp.</InlineAlert>}
    {(write.error||localError)&&<div className="mb-3"><InlineAlert tone="error">{write.error||localError}</InlineAlert></div>}
    {!data.sprint?<EmptyState title="Chưa có sprint đang diễn ra" description="Bắt đầu sprint từ Backlog để theo dõi trên board." action={<LinkBtn variant="primary" href={`/app/projects/${projectId}/backlog`}>Mở Backlog</LinkBtn>}/>:<>
      {data.sprint.state==='CLOSED'&&<div className="mb-3"><InlineAlert>Đang xem sprint đã đóng. Board chỉ đọc; trạng thái là trạng thái hiện tại của công việc, không phải snapshot lúc đóng.</InlineAlert></div>}
      {view.filtered&&<div className="mb-3"><InlineAlert>Đang lọc: kéo thả bị tắt. Dùng menu Chuyển tới hoặc xóa bộ lọc.</InlineAlert></div>}
      {!data.board.columns.length&&<EmptyState title="Board chưa có cột" description="Thêm cột trong Cấu hình board."/>}
      {/* Chỉ đổi vùng cuộn; droppable/issue ID, vị trí và kiểm workflow vẫn dùng luồng cũ. */}
      <DragDropContext onDragEnd={dragEnd}><BoardLanes count={view.columns.length}>
        {view.columns.map((col)=><section key={col.column.columnId} aria-label={`Cột ${col.column.columnName}`} className="board-lane flex min-w-0 flex-col rounded-md border border-[#dcdfe4] bg-[#f1f2f4]">
          <header className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-2 rounded-t-md border-b border-[#dcdfe4] bg-[#f1f2f4] px-3 py-3 text-xs"><h2 className="min-w-0 flex-1 font-semibold text-[#44546f]" title={col.column.mappedStatusIds.map(id=>refs.data?.statuses.find(status=>status.statusId===id)?.statusName).filter(Boolean).join(' · ')}>{col.column.columnName}</h2><span aria-label={`${col.shown.length} công việc`}>{view.filtered?`${col.shown.length}/${col.cards.length}`:col.cards.length}</span>{col.column.wipLimit>0?<span title="Giới hạn công việc đang xử lý tính trên toàn dự án" className={`rounded px-1.5 py-0.5 ${col.full?'bg-red-100 text-red-800':'bg-white text-[#44546f]'}`}>{col.full&&<AlertTriangle className="mr-1 inline size-3"/>}WIP {col.load}/{col.column.wipLimit}</span>:<span className="text-[#44546f]">Không giới hạn</span>}</header>

          <Droppable droppableId={String(col.column.columnId)} isDropDisabled={dragDisabled}>{(drop)=><div ref={drop.innerRef} {...drop.droppableProps} className="flex min-h-[150px] flex-col gap-2 p-2 [flex:1_0_auto]">
            {col.shown.map((card,index)=><Draggable key={card.issue.issueId} draggableId={String(card.issue.issueId)} index={index} isDragDisabled={dragDisabled||card.version===null}>{(drag,snapshot)=><article ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps} aria-label={`Card ${card.issue.issueKey}`} className={`rounded-md border border-[#dcdfe4] bg-white p-3 text-sm shadow-sm focus-visible:outline-blue-500 ${snapshot.isDragging?'ring-2 ring-blue-300':''}`}>
              <div className="flex items-start gap-1"><button className="min-w-0 flex-1 break-words text-left leading-5 hover:text-[#0052cc]" onClick={()=>setSelected(card.issue.issueId)}>{card.issue.summary}</button>
                {editable&&<DropdownMenu><DropdownMenuTrigger asChild><Btn size="icon" variant="subtle" disabled={busy} className="size-6" aria-label={`Thao tác ${card.issue.issueKey}`}><MoreHorizontal/></Btn></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onSelect={()=>setSelected(card.issue.issueId)}>Xem chi tiết</DropdownMenuItem><DropdownMenuItem onSelect={()=>void requestMove(card)}>Chuyển tới…</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
              </div>
              {view.epics.has(card.issue.issueId) && <div className="mt-2"><EpicBadge epic={view.epics.get(card.issue.issueId)} onOpen={setSelected} /></div>}
              <div className="mt-3 flex items-center gap-2"><TypeIcon icon={card.issue.issueTypeName.toLowerCase()} name={card.issue.issueTypeName}/><button className="text-xs font-medium text-[#44546f] hover:underline" onClick={()=>setSelected(card.issue.issueId)}>{card.issue.issueKey}</button><span className="ml-auto"/><PointsBadge points={card.issue.storyPoints}/><ConnectedAvatar userId={card.issue.assigneeId} projectId={projectId} name={card.issue.assigneeName} size={28}/></div>
              <div className="mt-2"><PriorityBadge value={card.issue.priority}/></div>
            </article>}</Draggable>)}{drop.placeholder}{!col.shown.length&&<p className="py-6 text-center text-xs text-[#6b778c]">{view.filtered?'Không có card khớp bộ lọc':'Chưa có card trong sprint'}</p>}
          </div>}</Droppable>
        </section>)}
      </BoardLanes></DragDropContext>
      {!!view.unmapped.length&&<section aria-label="Chưa phân cột" className="space-y-2 rounded border border-dashed border-amber-400 p-3"><h2 className="text-sm font-semibold">Chưa phân cột ({view.unmapped.length})</h2><p className="text-xs text-[#6b778c]">Ánh xạ trạng thái trong Cấu hình board hoặc chuyển issue sang trạng thái đã có cột.</p>{view.unmapped.map((c)=><div key={c.issue.issueId} className="flex flex-wrap items-center gap-3 text-sm"><button className="text-blue-700" onClick={()=>setSelected(c.issue.issueId)}>{c.issue.issueKey} · {c.issue.summary}</button><EpicBadge epic={view.epics.get(c.issue.issueId)} onOpen={setSelected} />{editable&&<Btn disabled={busy} onClick={()=>void requestMove(c)}>Chuyển tới…</Btn>}</div>)}</section>}
    </>}
    {pending&&<MoveDialog key={`${pending.card.issue.issueId}:${pending.columnId}`} data={data} pending={pending} error={write.error||localError} busy={write.busy} blocked={!editable} statuses={refs.data?.statuses||[]} onClose={()=>{setPending(null);setPreview(null);}} onChoose={(columnId,statusId,index)=>void commit(pending.card,columnId,statusId,index)}/>}
    {selected!==null&&<IssuePanel projectId={projectId} issueId={selected} readOnly={data.sprint?.state!=='ACTIVE'||failed} onClose={()=>setSelected(null)}/>}
  </>;
}

/** Người dùng chọn status khi cột có nhiều mapping; Hủy vẫn dùng được nếu chỉ lỗi đọc, chỉ khóa khi request ghi đang chạy. */
function MoveDialog({data,pending,busy,blocked,error,statuses,onClose,onChoose}:{data:BoardData;pending:Pending;busy:boolean;blocked:boolean;error:string;statuses:StatusDto[];onClose:()=>void;onChoose:(columnId:number,statusId:number,index:number)=>void}){
  const ids=boardSprintIssueIds(data);
  return <Modal open title={`Chuyển ${pending.card.issue.issueKey}`} description={blocked?'Dữ liệu/quyền đã thay đổi. Đóng hộp thoại và tải lại.':'Chọn trạng thái đích hợp lệ. Thao tác chỉ được lưu khi máy chủ xác nhận.'} onOpenChange={(v)=>{if(!v&&!busy)onClose();}} footer={<Btn disabled={busy} onClick={onClose}>Hủy</Btn>}>
    <div className="space-y-4">{error&&<InlineAlert tone="error">{error}</InlineAlert>}{data.board.columns.filter((c)=>pending.columnId===undefined||pending.columnId===c.columnId).map((column)=>{
      const allowed=allowedBoardTargets(pending.card,column,pending.allowed);
      const end=data.cards.filter((c)=>c.columnId===column.columnId&&ids.has(c.issue.issueId)&&c.issue.issueId!==pending.card.issue.issueId).length;
      return <div key={column.columnId}><h3 className="mb-2 text-xs font-semibold uppercase">{column.columnName}</h3><div className="flex flex-wrap gap-2">{column.mappedStatusIds.map((id)=><Btn key={id} className={STATUS_STYLES[statuses.find(s=>s.statusId===id)?.statusCategory||'TO_DO']} disabled={busy||blocked||!allowed.includes(id)} title={!allowed.includes(id)?'Workflow không cho phép':undefined} onClick={()=>onChoose(column.columnId,id,pending.index??end)}>{statuses.find((s)=>s.statusId===id)?.statusName||`Status ${id}`}</Btn>)}{!column.mappedStatusIds.length&&<p className="text-xs text-[#6b778c]">Cột chưa ánh xạ trạng thái</p>}</div></div>;
    })}</div>
  </Modal>;
}
