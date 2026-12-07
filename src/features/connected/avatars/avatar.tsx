'use client';
import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Avatar} from '@/components/project-ui/kit';
import {useSession} from '../session';
import {connectedReadForActor,connectedRequest} from '../client';
import {useConnectedProject} from '../projects/queries';
import {avatarFrom,type UserAvatar} from './contract';

export const avatarKey=(actor:number|undefined,userId:number|undefined,projectId?:number)=>['connected','avatars',actor,projectId??null,userId] as const;
/** Chỉ đọc ảnh của actor/admin hoặc người trong project đang mở; BE quyết định quyền cuối cùng. */
export function useUserAvatar(userId:number|undefined,projectId?:number,visible=true){
  const session=useSession(),actor=session.data?.user.userId,project=useConnectedProject(projectId??null);
  const permitted=!!actor&&!!userId&&!session.switching&&(actor===userId||!!session.data?.systemAdmin||!!project.data&&!project.isError&&project.data.context.projectPermissions.includes('VIEW_PROJECT'));
  const query=useQuery({queryKey:avatarKey(actor,userId,projectId),enabled:visible&&permitted,retry:false,staleTime:60000,
    queryFn:({signal}):Promise<UserAvatar>=>connectedReadForActor(actor!,signal,async()=>avatarFrom(await connectedRequest('users/'+userId+'/avatar'+(projectId?'?projectId='+projectId:''),{signal},false),userId!))});
  return {...query,permitted};
}
/** Avatar theo ID users, không theo tên để tránh hai người trùng tên dùng chung ảnh.
 * Chỉ tải khi gần viewport; lỗi/không có ảnh vẫn dùng chữ, không giữ ảnh cache khi query mất quyền.
 */
export function ConnectedAvatar({userId,projectId,name,size=24,title}:{userId?:number|null;projectId?:number;name:string|null;size?:number;title?:string}){
  const frame=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false),session=useSession();
  useEffect(()=>{const node=frame.current;if(!node)return;const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)setVisible(true);},{rootMargin:'120px'});observer.observe(node);return()=>observer.disconnect();},[]);
  const query=useUserAvatar(userId??undefined,projectId,visible);
  return <span ref={frame} className="inline-flex shrink-0"><Avatar name={name} size={size} title={title} src={!session.switching&&query.permitted&&!query.isError?query.data?.avatarBase64:null}/></span>;
}
