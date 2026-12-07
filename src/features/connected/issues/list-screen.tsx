'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {ArrowDown,ArrowUp,CornerDownRight,ListChecks,Plus,RefreshCw} from 'lucide-react';
import {Btn,EmptyState,InlineAlert,Pagination,TextInput,Avatar,StatusLozenge} from '@/components/project-ui/kit';
import {SelectField} from '@/components/project-ui/select-field';
import {ProjectPageHeader} from '../projects/page-header';
import {ConnectedEntityPicker} from '../lookups/picker';
import {priorityLabel} from '../display-labels';
import {PriorityBadge} from '../display-badges';
import {IssueChildrenToggle} from '@/features/backlog/components/issue-children-toggle';
import {issueHierarchy,visibleIssueRows} from '@/features/backlog/model';
import {IssueType} from '@/features/backlog/components/planning-parts';
import {CreateIssue,IssuePanel} from './panel';
import {initialFilters,filtersFromUrl,type Filters,type IssueDto} from './model';
import {useIssueContext,useIssueReferences,useIssueSearch} from './queries';
import {useOpenSprintMembership} from './sprint-membership';
import {BulkIssueDialog} from './bulk-dialog';
import {isBulkLocked} from './bulk-model';
import {priorities} from './contract';

/** Giữ component header ổn định qua lần sort để focus bàn phím không bị mất khi query đổi. */
function SortHeader({label,field,filters,onSort}:{label:string;field:string;filters:Filters;onSort:(field:string)=>void}){
 return <th scope="col" aria-sort={filters.sort===field?filters.direction==='ASC'?'ascending':'descending':'none'} className="px-3 py-3"><button data-sort-field={field} className="inline-flex items-center gap-1 hover:text-[#0052cc]" onClick={()=>onSort(field)}>{label}{filters.sort===field&&(filters.direction==='ASC'?<ArrowUp size={14}/>:<ArrowDown size={14}/>)}</button></th>;
}

/** Danh sách chỉ gửi sort/filter mà API hỗ trợ; selection giữ snapshot của dòng khi chọn, xóa khi đổi phạm vi. */
export function IssueListScreen({projectId}:{projectId:number}){
  const params=useSearchParams(),{permitted,actor,project}=useIssueContext(projectId),refs=useIssueReferences(projectId),sprints=useOpenSprintMembership(projectId);
  const [filters,setFilters]=useState<Filters>(()=>filtersFromUrl(params)),[keyword,setKeyword]=useState(''),[filtersOpen,setFiltersOpen]=useState(false);
  const [create,setCreate]=useState(false),[selected,setSelected]=useState<number|null>(null),[expanded,setExpanded]=useState<Set<number>>(new Set()),[checked,setChecked]=useState<Map<number,IssueDto>>(new Map()),[bulk,setBulk]=useState(false);
  const issues=useIssueSearch(projectId,filters),canEdit=permitted('EDIT_ISSUE'),error=refs.error||issues.error,sortFocus=useRef<string|null>(null);
  // Query sort mới có thể thay table bằng loading. Chỉ trả focus về header nếu người dùng chưa chọn ô khác trong lúc đợi.
  useEffect(()=>{if(!issues.isSuccess||!sortFocus.current)return;const field=sortFocus.current;sortFocus.current=null;if(document.activeElement===document.body)document.querySelector<HTMLButtonElement>('button[data-sort-field="'+field+'"]')?.focus({preventScroll:true});},[issues.isSuccess,issues.data]);
  useEffect(()=>{const timer=setTimeout(()=>setFilters(old=>old.keyword===keyword?old:{...old,keyword,page:0}),300);return()=>clearTimeout(timer);},[keyword]);
  useEffect(()=>{setChecked(new Map());},[filters]);
  useEffect(()=>{if(issues.data&&filters.page>0&&filters.page>=issues.data.totalPages)setFilters(f=>({...f,page:Math.max(0,issues.data!.totalPages-1)}));},[issues.data,filters.page]);
  const filtered=!!(filters.keyword.trim()||filters.statusId||filters.typeId||filters.assignee||filters.priority||filters.sprintId),hierarchy=issueHierarchy(issues.data?.items??[],i=>i.issueId),rows=filtered?hierarchy:visibleIssueRows(hierarchy,expanded,i=>i.issueId);
  const keys=new Map(issues.data?.items.map(i=>[i.issueId,i.issueKey])),allChecked=rows.length>0&&rows.every(({issue})=>checked.has(issue.issueId));
  const visibleIds=rows.map(({issue})=>issue.issueId).join(','),bulkLocked=isBulkLocked(actor+':'+projectId);
  // Refetch hoặc thu gọn cây có thể đẩy dòng đã chọn ra ngoài màn; bỏ các ID đó, giữ nguyên version của dòng còn lại.
  useEffect(()=>{const ids=new Set(visibleIds.split(',').filter(Boolean).map(Number));setChecked(old=>[...old.keys()].every(id=>ids.has(id))?old:new Map([...old].filter(([id])=>ids.has(id))));},[visibleIds]);
  /** Đổi filter/sort về trang đầu; không sắp xếp cục bộ một trang rồi giả là toàn bộ kết quả BE. */
  function change(field:keyof Filters,value:string|number){setFilters(f=>({...f,[field]:value,page:0}));}
  function sort(field:string){if(document.activeElement?.getAttribute('data-sort-field')===field)sortFocus.current=field;setFilters(f=>({...f,sort:field,direction:f.sort===field&&f.direction==='ASC'?'DESC':'ASC',page:0}));}
  function toggleRow(issue:IssueDto){setChecked(old=>{const next=new Map(old);next.has(issue.issueId)?next.delete(issue.issueId):next.set(issue.issueId,issue);return next;});}
  function toggleChildren(id:number){setExpanded(old=>{const next=new Set(old);next.has(id)?next.delete(id):next.add(id);return next;});}
  const refresh=()=>{void issues.refetch();void refs.refetch();void sprints.refetch();};

  return <div className="min-w-0 space-y-4"><ProjectPageHeader title="Công việc" description="Theo dõi và tìm công việc trong dự án." actions={<><Btn disabled={issues.isFetching} onClick={refresh}><RefreshCw/>Tải lại</Btn>{permitted('CREATE_ISSUE')&&<Btn variant="primary" onClick={()=>setCreate(true)}><Plus/>Tạo công việc</Btn>}</>}/>
    <div className="space-y-3 rounded-md border border-[#dcdfe4] bg-white p-3"><div className="flex flex-wrap gap-2"><TextInput aria-label="Tìm công việc" placeholder="Tìm mã hoặc tên công việc" className="min-w-48 flex-1" maxLength={200} value={keyword} onChange={e=>setKeyword(e.target.value)}/><Btn aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}>Bộ lọc{filtered?' · Đang áp dụng':''}</Btn><Btn onClick={()=>{setKeyword('');setFilters({...initialFilters});}}>Xóa bộ lọc</Btn></div>
      {filtersOpen&&<div className="grid gap-2 border-t pt-3 sm:grid-cols-2 xl:grid-cols-3">
        <SelectField aria-label="Lọc trạng thái" value={filters.statusId} onValueChange={v=>change('statusId',v)}><option value="">Mọi trạng thái</option>{refs.data?.statuses.map(s=><option key={s.statusId} value={s.statusId}>{s.statusName}</option>)}</SelectField>
        <SelectField aria-label="Lọc loại công việc" value={filters.typeId} onValueChange={v=>change('typeId',v)}><option value="">Mọi loại công việc</option>{refs.data?.types.map(t=><option key={t.issueTypeId} value={t.issueTypeId}>{t.issueTypeName}</option>)}</SelectField>
        <ConnectedEntityPicker kind="members" projectId={projectId} label="Lọc người phụ trách" value={filters.assignee} onValueChange={id=>change('assignee',id)} special={[{value:'',label:'Mọi người phụ trách'},{value:'unassigned',label:'Chưa phân công'}]}/>
        <SelectField aria-label="Lọc ưu tiên" value={filters.priority} onValueChange={v=>change('priority',v)}><option value="">Mọi ưu tiên</option>{priorities.map(code=><option key={code} value={code}>{priorityLabel(code)}</option>)}</SelectField>
        <ConnectedEntityPicker kind="sprints" projectId={projectId} label="Lọc sprint" value={filters.sprintId||''} onValueChange={id=>change('sprintId',id)} special={[{value:'',label:'Mọi sprint'}]}/>
        <SelectField aria-label="Sắp xếp công việc" value={`${filters.sort}:${filters.direction}`} onValueChange={v=>{const [sort,direction]=v.split(':');setFilters(f=>({...f,sort,direction,page:0}));}}><option value="createdAt:DESC">Mới tạo trước</option><option value="updatedAt:DESC">Mới cập nhật trước</option><option value="issueNumber:ASC">Mã tăng dần</option><option value="summary:ASC">Tên A–Z</option></SelectField>
      </div>}
    </div>
    {bulkLocked&&!bulk&&<InlineAlert tone="error">Có cập nhật đang xử lý hoặc chưa xác nhận kết quả. <Btn onClick={()=>window.location.reload()}>Tải lại trang</Btn></InlineAlert>}
    {checked.size>0&&canEdit&&<div className="flex flex-wrap items-center gap-3 rounded border border-[#85b8ff] bg-[#e9f2ff] p-3 text-sm"><span>Đã chọn {checked.size} công việc trong trang này</span><Btn variant="primary" disabled={bulkLocked||!!error||project.isError||[...checked.values()].some(i=>i.version===null)} onClick={()=>setBulk(true)}>Cập nhật đã chọn</Btn><Btn onClick={()=>setChecked(new Map())}>Bỏ chọn</Btn></div>}
    {sprints.isError&&<InlineAlert tone="error">Chưa tải được sprint của công việc. <Btn onClick={()=>void sprints.refetch()}>Thử lại</Btn></InlineAlert>}
    {error?<InlineAlert tone="error">{error.message} <Btn onClick={refresh}>Thử lại</Btn></InlineAlert>:issues.isPending||!refs.data?<p role="status">Đang tải công việc…</p>:<>
      {!issues.data.items.length?<EmptyState icon={<ListChecks/>} title="Không có công việc" description="Thử đổi bộ lọc hoặc tạo công việc đầu tiên."/>:<div className="overflow-x-auto rounded-md border border-[#dcdfe4] bg-white"><table aria-label="Danh sách công việc" className="w-full min-w-[1000px] text-left text-sm"><thead className="border-b bg-[#f6f8fa] text-xs text-[#44546f]"><tr>
        {canEdit&&<th scope="col" className="w-10 px-3"><input type="checkbox" aria-label="Chọn các dòng đang hiển thị" checked={allChecked} onChange={()=>setChecked(allChecked?new Map():new Map(rows.map(({issue})=>[issue.issueId,issue])))}/></th>}
        <SortHeader filters={filters} onSort={sort} label="Mã" field="issueNumber"/><SortHeader filters={filters} onSort={sort} label="Tên công việc" field="summary"/>{['Loại','Trạng thái','Người phụ trách','Sprint'].map(h=><th scope="col" className="px-3 py-3" key={h}>{h}</th>)}<SortHeader filters={filters} onSort={sort} label="Ưu tiên" field="priority"/><th scope="col" className="px-3 py-3 text-right">Điểm</th>
      </tr></thead><tbody>{rows.map(({issue:i,depth,hasChildren})=><tr key={i.issueId} className="border-b last:border-0 hover:bg-[#f6f8fa]">
        {canEdit&&<td className="px-3 py-3"><input type="checkbox" aria-label={'Chọn '+i.issueKey} checked={checked.has(i.issueId)} onChange={()=>toggleRow(i)}/></td>}
        <td className="w-28 whitespace-nowrap py-3 pl-3 pr-1"><button className="font-medium text-[#0052cc] hover:underline" onClick={()=>setSelected(i.issueId)}>{i.issueKey}</button></td>
        <td className="min-w-[250px] max-w-[380px] py-3 pl-1 pr-3"><div className="flex items-center gap-1" style={{marginInlineStart:Math.min(depth,4)*12}}><span className="grid size-6 shrink-0 place-items-center text-[#626f86]" title={i.parentIssueId?'Công việc con của '+(keys.get(i.parentIssueId)||'công việc ngoài trang này'):undefined}>{hasChildren&&!filtered?<IssueChildrenToggle issueKey={i.issueKey} expanded={expanded.has(i.issueId)} toggle={()=>toggleChildren(i.issueId)}/>:i.parentIssueId!==null&&<CornerDownRight size={14}/>}</span><button className="text-left hover:text-[#0052cc]" onClick={()=>setSelected(i.issueId)}>{i.summary}</button></div></td>
        <td className="px-3 py-3"><span className="inline-flex items-center gap-1"><IssueType type={i.issueTypeName}/>{i.issueTypeName}</span></td><td className="px-3 py-3">{refs.data!.statuses.some(s=>s.statusId===i.statusId)?<StatusLozenge name={i.statusName} category={refs.data!.statuses.find(s=>s.statusId===i.statusId)!.statusCategory}/>:i.statusName}</td>
        <td className="px-3 py-3"><span className="flex items-center gap-2"><ConnectedAvatar userId={i.assigneeId} projectId={projectId} name={i.assigneeName}/>{i.assigneeName||'Chưa phân công'}</span></td>
        <td className="max-w-48 px-3 py-3">{sprints.isPending?'Đang tải…':sprints.isError?'Chưa đọc được':sprints.data?.has(i.issueId)?<Link href={`/app/projects/${projectId}/backlog`} className="text-[#0052cc] hover:underline">{sprints.data.get(i.issueId)!.name}</Link>:<span title="Không thuộc sprint đang mở; lịch sử sprint ở Báo cáo">—</span>}</td>
        <td className="px-3 py-3"><PriorityBadge value={i.priority}/></td><td className="px-3 py-3 text-right tabular-nums">{i.storyPoints||'—'}</td>
      </tr>)}</tbody></table></div>}
      <Pagination page={filters.page+1} totalPages={Math.max(1,issues.data.totalPages)} totalItems={issues.data.totalItems} size={filters.size} onPage={page=>setFilters(f=>({...f,page:page-1}))} onSize={size=>change('size',size)}/>
    </>}
    {create&&<CreateIssue projectId={projectId} onClose={()=>setCreate(false)}/ >}{selected!==null&&<IssuePanel key={selected} projectId={projectId} issueId={selected} onClose={()=>setSelected(null)}/>}
    {bulk&&actor&&<BulkIssueDialog projectId={projectId} actor={actor} items={[...checked.values()]} canEdit={canEdit&&!error&&!project.isError} onClose={()=>{setBulk(false);setChecked(new Map());}} onSaved={()=>{setBulk(false);setChecked(new Map());}}/>}
  </div>;
}
