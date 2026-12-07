'use client';
import {useEffect,useState} from 'react';
import {EntityPicker,type PickerOption} from '@/components/project-ui/entity-picker';
import {ConnectedEntityPicker} from '../lookups/picker';
import {useAdminUsers} from '../admin-users/queries';
import type {AdminUser} from '../admin-users/contract';

/** Project chỉ chọn thành viên trong scope đó; nhãn actor cũ vẫn giữ khi lọc từ lịch sử đã được cấp quyền đọc. */
export function AuditActorPicker({project,value,onChange,label,disabled}:{project?:number;value:string;onChange:(id:string)=>void;label?:string;disabled?:boolean}){
  return project!==undefined?<ConnectedEntityPicker kind="members" projectId={project} label="Người thao tác" value={value} selectedLabel={label} onValueChange={onChange} special={[{value:'',label:'Mọi người thao tác'}]} disabled={disabled}/>:<GlobalActorPicker value={value} onChange={onChange} label={label} disabled={disabled}/>;
}
/** Quản trị toàn hệ thống tìm users theo keyword và page20 bằng API sẵn có, không tải toàn bộ users. */
function GlobalActorPicker({value,onChange,label,disabled}:{value:string;onChange:(id:string)=>void;label?:string;disabled?:boolean}){
  const [search,setSearch]=useState(''),[keyword,setKeyword]=useState(''),[page,setPage]=useState(0),[open,setOpen]=useState(false),[items,setItems]=useState<AdminUser[]>([]),[selected,setSelected]=useState<PickerOption>();
  useEffect(()=>{const next=search.trim();if(next===keyword)return;const timer=setTimeout(()=>{setKeyword(next);setPage(0);setItems([]);},300);return()=>clearTimeout(timer);},[search,keyword]);
  const query=useAdminUsers({keyword,enabled:'',page,size:20});
  useEffect(()=>{if(query.data)setItems(previous=>page===0?query.data.items:[...new Map([...previous,...query.data.items].map(item=>[item.userId,item])).values()]);},[query.data,page]);
  const options=[{value:'',label:'Mọi người thao tác'},...items.map(item=>({value:String(item.userId),label:item.fullName||item.userName,description:item.email}))];
  return <EntityPicker label="Người thao tác" value={value} selected={selected?.value===value?selected:label?{value,label}:undefined} options={options} search={search} onSearch={setSearch} open={open} onOpenChange={setOpen} onValueChange={(id,option)=>{setSelected(option);onChange(id);}} disabled={disabled} loading={search.trim()!==keyword||query.isFetching&&page===0} loadingMore={query.isFetching&&page>0} hasMore={!!query.data&&page+1<query.data.totalPages} onMore={()=>setPage(p=>p+1)} error={query.error?.message} onRetry={()=>void query.refetch()}/>;
}
