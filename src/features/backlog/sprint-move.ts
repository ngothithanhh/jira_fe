import type {PlanningData} from './types';
export type SprintMoveDraft={issueId:number;issueKey:string;from:number|null;to:number|null;fromName:string;toName:string};
// Latch chỉ nằm trong bộ nhớ tab: rời Backlog rồi quay lại vẫn khóa; full reload mới xác minh state rồi cho thao tác tiếp.
const uncertainScopes=new Set<string>();
export const isSprintMoveUncertain=(scope:string)=>uncertainScopes.has(scope);
export function markSprintMoveUncertain(scope:string){uncertainScopes.add(scope);}
/** Giữ nguyên task/nguồn/đích người dùng vừa chọn; tên chỉ để hiển thị, API luôn nhận ID thật. Không ghi dữ liệu. */
export function sprintMoveDraft(data:PlanningData,issueId:number,from:number|null,to:number|null):SprintMoveDraft {
  if(from===to)throw Error('Nơi đến phải khác nơi đi.');
  const source=from===null?data.backlog:data.sprints.find(s=>s.id===from)?.issues;
  const issue=source?.find(i=>i.id===issueId),target=to===null?null:data.sprints.find(s=>s.id===to);
  if(!issue||to!==null&&!target)throw Error('Danh sách đã thay đổi. Hãy tải lại backlog.');
  return {issueId,issueKey:issue.key,from,to,fromName:from===null?'Backlog':data.sprints.find(s=>s.id===from)!.name,toName:target?.name||'Backlog'};
}
/** Chỉ so lại ID hiện tại; refetch không được âm thầm đổi task/sprint hoặc câu xác nhận đã mở. */
export function sprintMoveAvailable(data:PlanningData,draft:SprintMoveDraft) {
  try{const latest=sprintMoveDraft(data,draft.issueId,draft.from,draft.to);
    return latest.issueKey===draft.issueKey&&latest.fromName===draft.fromName&&latest.toName===draft.toName;
  }catch{return false;}
}
