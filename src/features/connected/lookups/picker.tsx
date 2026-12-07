'use client';
import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { EntityPicker,type PickerOption } from '@/components/project-ui/entity-picker';
import { connectedReadForActor,connectedRequest } from '../client';
import { useSession } from '../session';
import { useConnectedProject } from '../projects/queries';
import { assertProject,type IssuePage,type IssueDto } from '../issues/model';
import type { LookupKind,LookupOption,LookupPage,LookupState } from './contract';

type Props={kind:LookupKind;projectId?:number;label:string;value:string;onValueChange:(value:string)=>void;
  state?:LookupState;special?:PickerOption[];selectedLabel?:string;disabled?:boolean;id?:string;className?:string;
  'aria-invalid'?:boolean;'aria-describedby'?:string;name?:string};
const option=(o:LookupOption):PickerOption=>({value:String(o.id),label:o.label,description:o.description||undefined});

/** Thay actor/project/type thì remount bản tìm kiếm: từ khóa, trang và nhãn cũ không đi theo scope mới. */
export function ConnectedEntityPicker(props:Props) {
  const session=useSession();return <Picker key={`${session.data?.user.userId}:${props.projectId}:${props.kind}:${props.state}`} {...props}/>;
}

/**
 * Mở/tìm trong picker chỉ GET sau gate quyền của project. ID đã chọn được đọc riêng trong cùng scope.
 * Debounce300ms, page20; query key chứa actor/project/keyword/selected/state và AbortSignal hủy lượt cũ.
 * Chọn trả đúng ID cho form; mutation tiếp tục do controller cũ xác thực và kiểm quyền khi lưu.
 */
function Picker({kind,projectId,label,value,onValueChange,state='ALL',special=[],selectedLabel,...props}:Props) {
  const session=useSession(),actor=session.data?.user.userId,project=useConnectedProject(projectId??null);
  const [search,setSearch]=useState(''),[keyword,setKeyword]=useState(''),[open,setOpen]=useState(false),[chosen,setChosen]=useState<PickerOption>();
  useEffect(()=>{const timer=setTimeout(()=>setKeyword(search.trim()),300);return()=>clearTimeout(timer);},[search]);
  const enabled=!!actor&&!session.switching&&(kind==='projects'||!!project.data&&!project.isError);
  const selectedId=/^[1-9]\d*$/.test(value)?Number(value):undefined;
  const query=useInfiniteQuery({queryKey:['connected','lookups',actor,projectId,kind,state,keyword,value],enabled:enabled&&(open||!!selectedId),retry:false,initialPageParam:0,
    queryFn:({pageParam,signal}):Promise<LookupPage>=>connectedReadForActor(actor!,signal,async()=>{
      const q=new URLSearchParams({keyword,page:String(pageParam),size:'20'});
      if(kind==='parents'){
        q.set('sort','issueNumber');q.set('direction','DESC');
        const result=await connectedRequest<IssuePage>(`projects/${projectId}/issues/search?${q}`,{signal},false);
        result.items.forEach(i=>assertProject(i,projectId!));
        const selected=selectedId?await connectedRequest<IssueDto>('issues/'+selectedId,{signal},false):null;
        if(selected)assertProject(selected,projectId!);
        const map=(i:IssueDto):LookupOption=>({id:i.issueId,label:i.issueKey+' · '+i.summary,description:i.issueTypeName,state:null});
        return {...result,items:result.items.map(map),selected:selected?map(selected):null};
      }
      if(selectedId)q.set('selectedId',String(selectedId));if(kind==='sprints')q.set('state',state);
      return connectedRequest<LookupPage>((kind==='projects'?'lookups/projects':`projects/${projectId}/lookups/${kind}`)+'?'+q,{signal},false);
    }),getNextPageParam:last=>last.page+1<last.totalPages?last.page+1:undefined});
  const pages=query.data?.pages,items=[...new Map(pages?.flatMap(p=>p.items).map(o=>[o.id,option(o)])).values()];
  const selected=pages?.map(p=>p.selected).find(Boolean),pinned=special.find(o=>o.value===value)||(selected?option(selected):undefined)||(chosen?.value===value?chosen:undefined)||(selectedLabel?{value,label:selectedLabel}:undefined);
  // Option được BE xác nhận vẫn ở đầu danh sách dù ngoài trang/từ khóa hiện tại, có dấu chọn rõ ràng.
  const visible=[...special,...(selected&&!special.some(o=>o.value===String(selected.id))&&!items.some(o=>o.value===String(selected.id))?[option(selected)]:[]),...items];
  // Trong300ms chờ từ khóa mới không cho chọn kết quả của chữ cũ; selected vẫn giữ nhãn, không tự chọn thay.
  const pending=search.trim()!==keyword||query.isFetching&&!query.isFetchingNextPage;
  return <EntityPicker {...props} label={label} value={value} selected={pinned} options={visible} search={search} onSearch={setSearch} open={open}
    onOpenChange={next=>{setOpen(next);if(!next)setSearch('');}} onValueChange={(id,selected)=>{setChosen(selected);onValueChange(id);}}
    disabled={props.disabled||!enabled} loading={pending||query.isPending&&open} loadingMore={query.isFetchingNextPage} hasMore={query.hasNextPage}
    onMore={()=>void query.fetchNextPage()} error={project.error?.message||query.error?.message} onRetry={()=>{if(kind!=='projects')void project.refetch();void query.refetch();}}/>;
}
