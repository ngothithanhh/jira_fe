'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ChevronRight,History} from 'lucide-react';
import {Avatar} from '@/components/project-ui/kit';
import {connectedReadForActor,connectedRequest} from '../client';
import {useConnectedProject} from '../projects/queries';
import {assertProject,type IssueDto} from '../issues/model';
import {actionLabel} from '../display-labels';
import type {AuditEntry} from './contract';

export const auditEntityLabels:Record<AuditEntry['entityType'],string>={USER:'Người dùng',PROJECT:'Dự án',ISSUE:'Công việc',SPRINT:'Sprint',BOARD:'Bảng Scrum',COMMENT:'Bình luận',ATTACHMENT:'Tệp đính kèm',WORKLOG:'Thời gian làm việc',ROLE:'Vai trò'};
/** Timestamp là giờ lịch BE; chỉ đổi cách viết ngày/giờ, không tự dịch sang múi giờ khác. */
export function auditDisplayTime(value:string,dateOnly=false){
  const [date,time]=value.split('T');return date.split('-').reverse().join('/')+(dateOnly?'':time?' '+time.slice(0,5):'');
}
/** Gom theo ngày trong chính trang API đã trả, giữ thứ tự mới nhất trước và tổng phân trang của BE. */
export function auditDayGroups(rows:AuditEntry[]){
  const groups=new Map<string,AuditEntry[]>();for(const row of rows){const day=row.createdAt.slice(0,10);groups.set(day,[...(groups.get(day)||[]),row]);}return [...groups];
}

/** entityId là issues.issue_id, không phải số sau SHOP-. Chỉ đọc nhãn khi hàng gần viewport, có quyền và đúng project.
 * Cache tách actor/project/issue, dùng lại giữa các bản ghi cùng issue; 403/404 giữ lịch sử và bỏ liên kết không còn khả dụng.
 */
function IssueTarget({row,actor,onOpen}:{row:AuditEntry;actor:number;onOpen:(projectId:number,issueId:number)=>void}){
  const element=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false),project=useConnectedProject(row.projectId);
  useEffect(()=>{const node=element.current;if(!node)return;const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)setVisible(true);},{rootMargin:'160px'});observer.observe(node);return()=>observer.disconnect();},[]);
  const context=project.data?.context,allowed=!!context&&!project.isError&&(context.systemAdmin||context.projectPermissions.includes('VIEW_PROJECT'));
  const issue=useQuery({queryKey:['connected','audit-target',actor,row.projectId,row.entityId],enabled:visible&&allowed,retry:false,staleTime:60000,
    queryFn:({signal})=>connectedReadForActor(actor,signal,async()=>{const dto=await connectedRequest<IssueDto>('issues/'+row.entityId,{signal},false);assertProject(dto,row.projectId!);if(dto.issueId!==row.entityId)throw Error('Công việc không khớp nhật ký.');return {key:dto.issueKey,id:dto.issueId,projectId:dto.projectId};})});
  return <span ref={element}>{issue.data&&allowed&&!issue.isError?<button type="button" className="rounded px-1 font-semibold text-[#0052cc] hover:underline" onClick={()=>onOpen(issue.data.projectId,issue.data.id)}>{issue.data.key}</button>:<span className="text-xs text-[#44546f]">{issue.isFetching?'Đang đọc mã công việc…':'Chi tiết công việc không khả dụng'}</span>}</span>;
}

/** Danh sách chỉ đọc từ audit DTO; nhấn câu mở chi tiết, nhấn mã công việc thật mở panel riêng. */
export function AuditActivity({rows,actor,openDetail,openIssue}:{rows:AuditEntry[];actor:number;openDetail:(row:AuditEntry)=>void;openIssue:(projectId:number,issueId:number)=>void}){
  return <div aria-label="Dòng thời gian hoạt động" className="space-y-6">{auditDayGroups(rows).map(([day,entries])=><section key={day} aria-label={'Hoạt động ngày '+auditDisplayTime(day,true)}>
    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#44546f]"><History size={16} aria-hidden/>{auditDisplayTime(day,true)}</h2>
    <ol className="divide-y rounded-md border border-[#dcdfe4] bg-white">{entries.map(row=><li key={row.auditId} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 hover:bg-[#f6f8fa]">
      <ConnectedAvatar userId={row.actorId} projectId={row.projectId??undefined} name={row.actorId===null?'Hệ thống':row.actorName||'Người dùng'} size={30}/>
      <button type="button" className="min-w-0 flex-1 text-left text-sm leading-6" aria-label={'Mở hoạt động '+row.auditId} onClick={()=>openDetail(row)}><strong>{row.actorId===null?'Hệ thống':row.actorName||'Người dùng'}</strong> đã {actionLabel(row.action)} <ChevronRight size={14} className="inline text-[#626f86]" aria-hidden/></button>
      {row.entityType==='ISSUE'&&row.entityId!==null&&row.entityId>0&&row.projectId!==null?<IssueTarget row={row} actor={actor} onOpen={openIssue}/>:<span className="rounded bg-[#f1f2f4] px-2 py-1 text-xs text-[#44546f]">{auditEntityLabels[row.entityType]}</span>}
      <time dateTime={row.createdAt} className="text-xs tabular-nums text-[#44546f]">{row.createdAt.split('T')[1].slice(0,5)}</time>
    </li>)}</ol>
  </section>)}</div>;
}
