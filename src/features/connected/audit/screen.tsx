'use client';
import {AuditActivity,auditEntityLabels,auditDisplayTime} from './activity';
import {AuditActorPicker} from './actor-picker';
import {ConnectedEntityPicker} from '../lookups/picker';
import {IssuePanel} from '../issues/panel';
import {actionLabel,knownAuditActions} from '../display-labels';
import {SelectField} from '@/components/project-ui/select-field';
import {ProjectPageHeader as PageHeading} from '../projects/page-header';
import {useState} from 'react';
import {useParams} from 'next/navigation';
import {Btn,Field,InlineAlert,Modal,TextInput,StateView} from '@/components/project-ui/kit';
import {useSession} from '../session';
import {ConnectedError} from '../client';
import {useAudit} from './queries';
import {auditQuery,emptyFilter,entityTypes,type AuditEntry,type AuditFilter} from './contract';

/** Đổi actor hoặc project phải tạo lại màn hình và bỏ detail/filter của phạm vi trước. */
export function ConnectedAudit({project}:{project?:number}){
  const session=useSession();
  return <AuditScreen key={`${session.data?.user.userId}:${project}`} project={project}/>;
}
/** ID project chỉ lấy từ URL, không lấy từ ô lọc của người dùng. */
export function ConnectedProjectAudit(){
  const params=useParams<{projectId:string}>();
  const id=/^[1-9]\d*$/.test(params.projectId)?Number(params.projectId):0;
  return id>0&&id<=2147483647?<ConnectedAudit project={id}/>:<StateView kind="not-found" title="Không tìm thấy dự án"/>;
}

/** Nhật ký chỉ đọc; draft chỉ áp dụng khi submit, table/modal không tồn tại khi phiên hoặc quyền bị từ chối. */
function AuditScreen({project}:{project?:number}){
  const [draft,setDraft]=useState<AuditFilter>({...emptyFilter}),[filter,setFilter]=useState<AuditFilter>({...emptyFilter});
  const [page,setPage]=useState(0),[size,setSize]=useState(20),[error,setError]=useState(''),[detail,setDetail]=useState<AuditEntry|null>(null);
  const [filtersOpen,setFiltersOpen]=useState(false),[actorLabel,setActorLabel]=useState(''),[selectedIssue,setSelectedIssue]=useState<{projectId:number;issueId:number}|null>(null);
  const {gate,logs,permitted,actor,switching}=useAudit(filter,page,size,project);
  const retry=async()=>{
    const result=await gate.refetch();
    const context=result.data;
    if(!result.isError&&context&&(context.systemAdmin||project!==undefined&&context.projectPermissions.includes('UPDATE_PROJECT')))await logs.refetch();
  };
  const failures=[gate.error,logs.error];
  const denied=failures.some(e=>e instanceof ConnectedError&&[401,403,404,409].includes(e.status));
  const failed=failures.find(Boolean);
  // Bỏ hẳn snapshot đã mở khi mất quyền; retry thành công không tự mở lại modal cũ.
  if(detail&&(denied||switching||gate.data&&!permitted))setDetail(null);
  if(selectedIssue&&(denied||switching||gate.data&&!permitted))setSelectedIssue(null);
  if(switching||gate.isPending)return <p role="status">Đang kiểm tra quyền xem nhật ký…</p>;
  if(denied||gate.data&&!permitted)return <div className="space-y-3"><StateView kind="forbidden" title="Bạn không có quyền xem nhật ký này"/><Btn onClick={retry}>Kiểm tra lại quyền</Btn></div>;
  if(!gate.data)return <InlineAlert tone="error">{gate.error?.message||'Chưa tải được quyền.'} <Btn onClick={retry}>Thử lại</Btn></InlineAlert>;
  function field<K extends keyof AuditFilter>(key:K,value:AuditFilter[K]){setDraft(old=>({...old,[key]:value}));}
  function apply(){
    try{auditQuery(draft,0,size,project);setFilter({...draft,action:draft.action.trim().toUpperCase()});setPage(0);setDetail(null);setError('');}
    catch(e){setError((e as Error).message);}
  }
  return <div className="min-w-0 space-y-5">
    <PageHeading title={project===undefined?'Nhật ký hoạt động toàn hệ thống':'Nhật ký hoạt động dự án'} description="Theo dõi ai đã thực hiện thay đổi, vào thời điểm nào."/>
    {/* Bộ lọc giữ ID/code thật của API; phần giao diện chỉ trình bày nhãn người dùng đọc được. */}
    <form aria-label="Lọc nhật ký" className="space-y-3 rounded-md border border-[#dcdfe4] bg-white p-4" onSubmit={e=>{e.preventDefault();apply();}}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Người thao tác">{()=> <AuditActorPicker project={project} value={draft.actorId} label={actorLabel||logs.data?.items.find(row=>String(row.actorId)===draft.actorId)?.actorName||undefined} disabled={draft.systemOnly} onChange={id=>{field('actorId',id);setActorLabel('');}}/>}</Field>
        <Field label="Loại thao tác">{props=><SelectField {...props} aria-label="Loại thao tác" value={draft.action} onValueChange={value=>field('action',value)}><option value="">Mọi thao tác</option>{knownAuditActions.map(code=><option key={code} value={code}>{actionLabel(code)}</option>)}{draft.action&&!knownAuditActions.includes(draft.action)&&<option value={draft.action}>Thao tác khác đã chọn</option>}</SelectField>}</Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2"><Btn type="submit" variant="primary">Áp dụng</Btn><Btn type="button" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(open=>!open)}>Bộ lọc thêm</Btn><Btn type="button" onClick={()=>{setDraft({...emptyFilter});setFilter({...emptyFilter});setPage(0);setDetail(null);setActorLabel('');setError('');}}>Xóa bộ lọc</Btn><Btn type="button" onClick={()=>{setDetail(null);retry();}}>Tải lại</Btn></div>
      </div>
      {filtersOpen&&<div className="grid gap-3 border-t pt-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Loại đối tượng">{props=><SelectField {...props} aria-label="Loại đối tượng" value={draft.entityType} onValueChange={value=>setDraft(old=>({...old,entityType:value,entityId:''}))}><option value="">Tất cả</option>{entityTypes.map(type=><option key={type} value={type}>{auditEntityLabels[type]}</option>)}</SelectField>}</Field>
        {/* Giữ bộ lọc mã và ID nâng cao để tra cứu cả đối tượng đã xóa, không cần thêm API. */}
        <Field label="Mã thao tác khác">{props=><TextInput {...props} aria-label="Mã thao tác khác" value={draft.action} maxLength={50} onChange={e=>field('action',e.target.value)} placeholder="Mã gốc (tùy chọn)"/>}</Field>
        <Field label="Từ ngày">{props=><TextInput {...props} aria-label="Từ ngày" type="date" value={draft.from} onChange={e=>field('from',e.target.value)}/>}</Field>
        <Field label="Đến ngày">{props=><TextInput {...props} aria-label="Đến ngày" type="date" value={draft.to} onChange={e=>field('to',e.target.value)}/>}</Field>
        {project===undefined&&<Field label="Dự án">{()=> <ConnectedEntityPicker kind="projects" label="Dự án" value={draft.projectId} onValueChange={id=>setDraft(old=>({...old,projectId:id,entityId:''}))} special={[{value:'',label:'Mọi dự án'}]}/>}</Field>}
        {draft.entityType==='ISSUE'&&(project||draft.projectId)&&<Field label="Công việc">{()=> <ConnectedEntityPicker kind="parents" projectId={project??Number(draft.projectId)} label="Công việc cần lọc" value={draft.entityId} onValueChange={id=>field('entityId',id)} special={[{value:'',label:'Mọi công việc'}]}/>}</Field>}
        <Field label="ID đối tượng (tùy chọn)">{props=><TextInput {...props} aria-label="ID đối tượng" inputMode="numeric" disabled={!draft.entityType} value={draft.entityId} onChange={e=>field('entityId',e.target.value)} placeholder="ID từ chi tiết hoạt động"/>}</Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.systemOnly} onChange={e=>setDraft(old=>({...old,systemOnly:e.target.checked,actorId:''}))}/>Chỉ thao tác hệ thống</label>
      </div>}
    </form>
    {error&&<InlineAlert tone="error">{error}</InlineAlert>}
    {failed&&<InlineAlert tone="error">{failed.message} <Btn onClick={retry}>Thử lại</Btn></InlineAlert>}
    {logs.isFetching&&<p role="status">Đang tải nhật ký…</p>}
    {logs.data&&<>
      <p className="text-sm text-[#44546f]">{logs.data.totalItems} hoạt động · Nhóm theo ngày trong trang đang xem{failed?' · Dữ liệu đã tải trước đó':''}</p>
      <AuditActivity rows={logs.data.items} actor={actor!} openDetail={row=>{setSelectedIssue(null);setDetail(row);}} openIssue={(projectId,issueId)=>{setDetail(null);setSelectedIssue({projectId,issueId});}}/>
      {!logs.data.items.length&&<p className="rounded border border-dashed p-6 text-center text-sm">Không có hoạt động khớp bộ lọc.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><label className="flex items-center gap-2">Số dòng <SelectField aria-label="Số dòng" className="w-24" value={size} onValueChange={value=>{setSize(Number(value));setPage(0);setDetail(null);}}>{[20,50,100].map(n=><option key={n} value={n}>{n}</option>)}</SelectField></label><span>Trang {page+1}/{Math.max(1,logs.data.totalPages)}</span><div className="flex gap-2"><Btn disabled={!page||logs.isFetching} onClick={()=>{setPage(p=>p-1);setDetail(null);}}>Trước</Btn><Btn disabled={page+1>=logs.data.totalPages||logs.isFetching} onClick={()=>{setPage(p=>p+1);setDetail(null);}}>Sau</Btn></div></div>
    </>}
    {detail&&<Modal open title="Chi tiết hoạt động" onOpenChange={open=>{if(!open)setDetail(null);}} footer={<><Btn onClick={()=>setDetail(null)}>Đóng</Btn>{detail.actorId!==null&&<Btn onClick={()=>{const next={...filter,actorId:String(detail.actorId),systemOnly:false};setActorLabel(detail.actorName||'Người dùng');setDraft(next);setFilter(next);setPage(0);setDetail(null);}}>Lọc theo người này</Btn>}</>}>
      <dl className="grid min-w-0 grid-cols-[110px_minmax(0,1fr)] gap-3 break-words text-sm">{[['Thời gian',auditDisplayTime(detail.createdAt)],['Người thao tác',detail.actorId===null?'Hệ thống':detail.actorName||'Người dùng'],['Thao tác',actionLabel(detail.action)],['Đối tượng',auditEntityLabels[detail.entityType]],['Mô tả',detail.description||'Không có mô tả.']].map(([label,value])=><div key={label} className="contents"><dt className="text-[#44546f]">{label}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</dd></div>)}</dl>
      <details className="mt-4 text-xs text-[#44546f]"><summary>Thông tin gốc</summary><p>Mã thao tác: {detail.action}</p><p>ID bản ghi: {detail.auditId} · ID đối tượng: {detail.entityId??'—'} · ID dự án: {detail.projectId??'—'}</p></details>
    </Modal>}
    {selectedIssue&&<IssuePanel projectId={selectedIssue.projectId} issueId={selectedIssue.issueId} readOnly onClose={()=>setSelectedIssue(null)}/>}
  </div>;
}
