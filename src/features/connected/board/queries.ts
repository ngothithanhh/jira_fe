'use client';
import {useQuery} from '@tanstack/react-query';
import {connectedReadForActor,connectedRequest} from '../client';
import {useIssueContext} from '../issues/queries';
import {assertProject,type IssueDto,type SprintDto} from '../issues/model';
import type {BoardDto,CardDto,BoardData} from './model';
import type {LookupPage} from '../lookups/contract';

export const boardDataKey = (actor: number | undefined, projectId: number, boardId: number, sprintId: number | null) =>
  ['connected', 'board', actor, projectId, boardId, sprintId] as const;

/** Catalog lấy đúng project đã qua gate; không đoán boardId/sprintId từ số thứ tự hoặc tên. */
export function useConnectedBoards(projectId:number,requestedBoard?:number|null,requestedSprint?:number|null) {
  const {actor,enabled}=useIssueContext(projectId);
  return useQuery({queryKey:['connected','board-catalog',actor,projectId,requestedBoard,requestedSprint],enabled,retry:false,queryFn:({signal})=>connectedReadForActor(actor!,signal,async()=>{
    // Chỉ đọc một option mặc định và ID đang chọn; không tải cấu hình mọi board hoặc toàn lịch sử sprint.
    const [boardPage,sprintPage]=await Promise.all([
      connectedRequest<LookupPage>(`projects/${projectId}/lookups/boards?size=1${requestedBoard?`&selectedId=${requestedBoard}`:''}`,{signal},false),
      connectedRequest<LookupPage>(`projects/${projectId}/lookups/sprints?size=1&state=STARTED${requestedSprint?`&selectedId=${requestedSprint}`:''}`,{signal},false),
    ]);
    const selectedBoard=requestedBoard===undefined?boardPage.items[0]:boardPage.selected;
    const selectedSprint=requestedSprint===undefined?sprintPage.items.find(s=>s.state==='ACTIVE'):sprintPage.selected;
    const board=selectedBoard?await connectedRequest<BoardDto>(`boards/${selectedBoard.id}`,{signal},false):null;
    if(board)assertProject(board,projectId);
    const sprint:SprintDto|null=selectedSprint?{sprintId:selectedSprint.id,sprintName:selectedSprint.label,state:selectedSprint.state as SprintDto['state'],projectId,goal:null,startDate:null,endDate:null}:null;
    return {boards:board?[board]:[],sprints:sprint?[sprint]:[]};
  })});
}

/** Đọc board/project trước card; scope sprint là giao tập ID thật, còn toàn project vẫn giữ để đếm WIP/quy đổi vị trí. */
export function useConnectedBoardData(projectId:number,boardId:number,sprintId:number|null) {
  const {actor,enabled}=useIssueContext(projectId);
  return useQuery({queryKey:boardDataKey(actor,projectId,boardId,sprintId),enabled,retry:false,queryFn:({signal}):Promise<BoardData>=>connectedReadForActor(actor!,signal,async()=>{
    const board=await connectedRequest<BoardDto>(`boards/${boardId}`,{signal},false);assertProject(board,projectId);
    if(board.boardType!=='SCRUM')throw new Error('Bảng này không phải Scrum board.');
    const [cards,sprint,members]=await Promise.all([
      connectedRequest<CardDto[]>(`boards/${boardId}/issues`,{signal},false),
      sprintId?connectedRequest<SprintDto>(`sprints/${sprintId}`,{signal},false):null,
      sprintId?connectedRequest<IssueDto[]>(`sprints/${sprintId}/issues`,{signal},false):[],
    ]);
    if(sprint)assertProject(sprint,projectId);
    members.forEach((i)=>assertProject(i,projectId));
    cards.forEach((c)=>{assertProject(c.issue,projectId);if(c.columnId!==null&&!board.columns.some((col)=>col.columnId===c.columnId))throw new Error('Cấu hình cột vừa thay đổi. Hãy tải lại.');});
    return {board,sprint,cards,sprintIssueIds:members.map((i)=>i.issueId)};
  })});
}
