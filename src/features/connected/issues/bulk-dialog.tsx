'use client';
import {useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Btn,Field,InlineAlert,Modal} from '@/components/project-ui/kit';
import {SelectField} from '@/components/project-ui/select-field';
import {ConnectedEntityPicker} from '../lookups/picker';
import {useProjectMutationScope} from '../projects/queries';
import {connectedMutation,connectedReadForActor,connectedRequest,ConnectedError,completeConnectedMutation} from '../client';
import type {AccountContext} from '../session';
import {priorityLabel} from '../display-labels';
import {priorities} from './contract';
import type {IssueDto} from './model';
import {sequentialIssueChanges,beginBulk,finishBulk,type IssueSnapshot} from './bulk-model';

/** Người dùng xác nhận một loại thay đổi cho các dòng đã chọn; không gọi API trước xác nhận.
 * actor là user_id của phiên, projectId từ route, items giữ version khi chọn để không dùng nhầm snapshot sau refetch.
 */
export function BulkIssueDialog({projectId,actor,items,canEdit,onClose,onSaved}:{projectId:number;actor:number;items:IssueSnapshot[];canEdit:boolean;onClose:()=>void;onSaved:()=>void}){
  const [kind,setKind]=useState<'priority'|'assignee'>('priority'),[priority,setPriority]=useState('MEDIUM'),[assignee,setAssignee]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(0),[uncertain,setUncertain]=useState(false),[attempted,setAttempted]=useState(false);
  const lock=useRef(false),capture=useProjectMutationScope(),client=useQueryClient(),rights=useRef(canEdit);rights.current=canEdit;
  /** Đọc lại quyền và version trước từng PUT; khóa form đến khi làm mới cache, dừng ở lỗi đầu tiên.
   * Chỉ cập nhật ưu tiên hoặc người phụ trách; backend vẫn kiểm quyền, membership và ghi audit theo luồng cũ.
   */
  async function submit(){
    const scope=actor+':'+projectId;
    if(lock.current||!canEdit||uncertain||attempted||!beginBulk(scope))return;
    const current=capture();lock.current=true;setBusy(true);setError('');setDone(0);setAttempted(true);let confirmed=0,dispatched=false;
    try{
      await sequentialIssueChanges(items,projectId,()=>current()&&rights.current,async id=>{
        dispatched=false;
        return connectedReadForActor(actor,new AbortController().signal,async()=>{
          const context=await connectedRequest<AccountContext>('account/context?projectId='+projectId,{},false);
          if(context.user.userId!==actor||context.projectId!==projectId||!context.systemAdmin&&!context.projectPermissions.includes('EDIT_ISSUE'))throw new ConnectedError(403,'Bạn không còn quyền chỉnh sửa công việc.');
          return connectedRequest<IssueDto>('issues/'+id,{},false);
        });
      },async item=>{
        const path=kind==='priority'?'issues/'+item.issueId:'issues/'+item.issueId+'/assign'+(assignee?'?assigneeId='+assignee:'');
        const result=await connectedMutation<IssueDto>(path,actor,{method:'PUT',...(kind==='priority'?{body:JSON.stringify({priority})}:{})},()=>current()&&rights.current,()=>{dispatched=true;});
        if(result.issueId!==item.issueId||result.projectId!==projectId)throw Error('Chưa xác nhận được dữ liệu công việc vừa lưu.');
      },count=>{dispatched=false;confirmed=count;if(current())setDone(count);});
      await refresh(current);
      await completeConnectedMutation(actor,current,onSaved);
    }catch(failure){
      // Latch không gắn vòng đời modal: lỗi PUT chưa rõ kết quả vẫn khóa khi người dùng đã điều hướng đi.
      const unclear=dispatched&&(!(failure instanceof ConnectedError)||failure.status===0||failure.status>=500);
      if(unclear)finishBulk(scope,true);
      if(current()){
        setUncertain(unclear);setError(`Đã xác nhận lưu ${confirmed}/${items.length} công việc. ${failure instanceof Error?failure.message:'Không thể tiếp tục.'}${unclear?' Kết quả lần gửi cuối chưa rõ. Hãy tải lại trang.':' Các công việc đã lưu được giữ nguyên. Hãy đóng và tải lại danh sách.'}`);
      }
      await refresh(current);
    }finally{finishBulk(scope);lock.current=false;if(current())setBusy(false);}
  }
  /** Một lần cuối làm mới các cache cùng actor, thay vì refetch toàn bộ board sau mỗi dòng. */
  async function refresh(current:()=>boolean){
    if(!current())return;
    await client.invalidateQueries({predicate:q=>q.queryKey[0]==='connected'&&q.queryKey[2]===actor&&['issues','issue','planning','project','projects','board','reports','audit','lookups','issue-sprints'].includes(String(q.queryKey[1]))});
  }
  return <Modal open title="Cập nhật công việc đã chọn" onOpenChange={open=>{if(!open&&!busy&&!uncertain)onClose();}} footer={<><Btn disabled={busy||uncertain} onClick={onClose}>Đóng</Btn>{uncertain?<Btn variant="primary" onClick={()=>window.location.reload()}>Tải lại trang</Btn>:<Btn variant="primary" disabled={busy||!canEdit||attempted} onClick={()=>void submit()}>{busy?'Đang lưu…':'Xác nhận'}</Btn>}</>}>
    <div className="space-y-4"><p className="text-sm">{items.length} công việc được chọn. Cập nhật lần lượt; dừng khi gặp lỗi.</p>
      <Field label="Thay đổi">{p=><SelectField {...p} value={kind} disabled={busy||attempted} onValueChange={value=>setKind(value as typeof kind)}><option value="priority">Ưu tiên</option><option value="assignee">Người phụ trách</option></SelectField>}</Field>
      {kind==='priority'?<Field label="Ưu tiên mới">{p=><SelectField {...p} value={priority} disabled={busy||attempted} onValueChange={setPriority}>{priorities.map(code=><option value={code} key={code}>{priorityLabel(code)}</option>)}</SelectField>}</Field>:<ConnectedEntityPicker kind="members" projectId={projectId} label="Người phụ trách mới" value={assignee} onValueChange={setAssignee} disabled={busy||attempted} special={[{value:'',label:'Chưa phân công'}]}/>}
      {busy&&<p role="status" className="text-sm">Đang lưu {done}/{items.length} công việc…</p>}{error&&<InlineAlert tone="error">{error}</InlineAlert>}{!canEdit&&<InlineAlert tone="error">Bạn không còn quyền chỉnh sửa.</InlineAlert>}
    </div>
  </Modal>;
}
