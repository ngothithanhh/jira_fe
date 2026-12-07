'use client';
import {useRef,useState,useSyncExternalStore} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Avatar,Btn,InlineAlert,Modal} from '@/components/project-ui/kit';
import {completeConnectedMutation,connectedMutation,connectedReadForActor,connectedRequest,ConnectedError,hasPendingLogout} from '../client';
import {useProjectMutationScope} from '../projects/queries';
import type {AccountContext} from '../session';
import {avatarFrom,type UserAvatar} from './contract';
import {avatarKey,useUserAvatar} from './avatar';
import {avatarPreview} from './image';

import {avatarMutationState as mutationState} from './mutation-state';

/** Chọn ảnh chỉ tạo preview; lưu/gỡ dùng ID của phiên và version ảnh đang xem, không sửa hồ sơ tên/email. */
export function AccountAvatarEditor({userId,name,subtitle,email}:{userId:number;name:string;subtitle:string;email?:string}){
  const query=useUserAvatar(userId),client=useQueryClient(),capture=useProjectMutationScope(),input=useRef<HTMLInputElement>(null),selection=useRef(0);
  const [draft,setDraft]=useState<{image:string;version:number}|null>(null),[removing,setRemoving]=useState<number|null>(null),[busy,setBusy]=useState(false),[processing,setProcessing]=useState(false),[error,setError]=useState('');
  // Editor remount phải nhận cả lỗi của request từ lần mở trước, không giữ snapshot khóa cũ.
  useSyncExternalStore(mutationState.subscribe,mutationState.snapshot,mutationState.serverSnapshot);
  const uncertain=mutationState.uncertain(userId);
  const locked=busy||processing||uncertain||mutationState.pending(userId),stale=!!draft&&query.data?.version!==draft.version;
  /** Mỗi lần chọn có số thứ tự; ảnh đọc chậm của lần trước không được ghi đè preview mới hoặc phiên đã đổi. */
  async function choose(file:File|undefined){
    if(!file||locked||!query.data||query.isError)return;
    const revision=++selection.current,current=capture(),version=query.data.version;setProcessing(true);setError('');
    try{const image=await avatarPreview(file);if(current()&&revision===selection.current)setDraft({image,version});}
    catch(failure){if(current()&&revision===selection.current)setError(failure instanceof Error?failure.message:'Chưa đọc được ảnh.');}
    finally{if(current()&&revision===selection.current)setProcessing(false);if(input.current)input.current.value='';}
  }
  /** Một mutation duy nhất dưới khóa actor; kiểm snapshot cả sau khi chờ auth rồi mới dispatch.
   * PUT trả snapshot mới. DELETE204 được đọc lại bằng GET để lấy version, không tự suy ra counter.
   */
  async function submit(clear=false){
    const expected=clear?removing:draft?.version;
    if(expected==null||locked||mutationState.uncertain(userId)||mutationState.pending(userId)||query.isError||!query.data||query.data.version!==expected)return;
    mutationState.begin(userId);setBusy(true);setError('');const current=capture();let dispatched=false,confirmed=false;
    try{
      const result=await connectedMutation<unknown>('account/avatar'+(clear?'?expectedVersion='+expected:''),userId,{method:clear?'DELETE':'PUT',...(!clear?{body:JSON.stringify({imageBase64:draft!.image,expectedVersion:expected})}:{})},()=>current()&&client.getQueryState(avatarKey(userId,userId))?.status!=='error'&&client.getQueryData<UserAvatar>(avatarKey(userId,userId))?.version===expected,()=>{dispatched=true;});
      confirmed=true;
      const snapshot=clear?await connectedReadForActor(userId,new AbortController().signal,async()=>avatarFrom(await connectedRequest('users/'+userId+'/avatar',{},false),userId)):avatarFrom(result,userId);
      const sameTarget=({queryKey}:{queryKey:readonly unknown[]})=>queryKey[0]==='connected'&&queryKey[1]==='avatars'&&queryKey[2]===userId&&queryKey[4]===userId;
      await client.cancelQueries({predicate:sameTarget});
      const cacheCurrent=()=>!hasPendingLogout()&&client.getQueryData<AccountContext|null>(['connected','session'])?.user.userId===userId;
      const accepted=await completeConnectedMutation(userId,cacheCurrent,()=>{
        client.setQueriesData<UserAvatar>({predicate:sameTarget},old=>old&&old.version>snapshot.version?old:snapshot);
        if(current()){setDraft(null);setRemoving(null);}
        void client.invalidateQueries({queryKey:['connected','audit',userId]});
      });
      if(!accepted)throw Error('Chưa xác nhận lại được phiên sau khi lưu ảnh.');
    }catch(failure){
      const unknown=dispatched&&(confirmed||!(failure instanceof ConnectedError)||failure.status===0||failure.status>=500);
      if(unknown)mutationState.markUncertain(userId);
      if(current()){
        const accepted=await completeConnectedMutation(userId,current,()=>{setError(unknown?'Chưa xác nhận được kết quả. Hãy tải lại trang trước khi lưu ảnh tiếp.':failure instanceof Error?failure.message:'Chưa lưu được ảnh.');});
        if(!accepted){mutationState.markUncertain(userId);setError('Chưa xác nhận được phiên. Hãy tải lại trang.');}
        if(!unknown&&failure instanceof ConnectedError&&failure.status===409)void query.refetch();
      }
    }finally{mutationState.finish(userId);if(current())setBusy(false);}
  }
  // Avatar, danh tính và nút cùng một hàng trên desktop; hộp gỡ và các kiểm tra version giữ nguyên.
  const src=draft?.image??(!query.isError?query.data?.avatarBase64:null);
  return <div className="flex flex-wrap items-center gap-4"><Avatar name={name} size={64} src={src}/><div className="min-w-0 flex-1 basis-40"><h2 className="break-words text-base font-semibold">{name}</h2><p className="mt-1 break-words text-sm text-[#5e6c84]">{email}</p><span className="mt-2 inline-block rounded bg-[#f1f2f4] px-2 py-0.5 text-xs text-[#44546f]">{subtitle}</span></div>
    <input ref={input} type="file" accept="image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-label="Chọn ảnh đại diện" onChange={event=>void choose(event.target.files?.[0])}/>
    <div className="flex flex-wrap items-center gap-2 sm:max-w-[240px] sm:justify-end"><Btn disabled={locked||!query.data||query.isError} onClick={()=>input.current?.click()}>Đổi ảnh</Btn>{draft&&<><Btn variant="primary" disabled={locked||stale||query.isError} onClick={()=>void submit()}>Lưu ảnh</Btn><Btn disabled={locked} onClick={()=>{selection.current++;setDraft(null);setError('');}}>Hủy ảnh</Btn></>}{query.data?.avatarBase64&&!draft&&<Btn variant="subtle" disabled={locked||query.isError} onClick={()=>{setError('');setRemoving(query.data!.version);}}>Gỡ ảnh</Btn>}<p className="w-full text-xs text-[#5e6c84] sm:text-right">JPG/PNG tối đa 2 MB.</p></div>
    {(busy||processing)&&<p role="status" className="text-sm">{processing?'Đang xử lý ảnh…':'Đang lưu ảnh…'}</p>}
    {stale&&<InlineAlert tone="error">Ảnh đã được thay đổi ở nơi khác. Hủy bản nháp để chọn lại với phiên bản mới.</InlineAlert>}
    {(error||query.error)&&removing===null&&<InlineAlert tone="error">{error||query.error?.message}</InlineAlert>}
    {uncertain?<Btn onClick={()=>window.location.reload()}>Tải lại trang</Btn>:query.isError&&<Btn onClick={()=>void query.refetch()}>Tải lại ảnh</Btn>}
    {removing!==null&&<Modal open compactBody={!error&&!uncertain} title="Gỡ ảnh đại diện?" onOpenChange={open=>{if(!open&&!busy&&!uncertain)setRemoving(null);}} footer={<><Btn disabled={busy||uncertain} onClick={()=>setRemoving(null)}>Hủy</Btn><Btn variant="danger" disabled={locked||query.isError||query.data?.version!==removing} onClick={()=>void submit(true)}>Xác nhận gỡ</Btn></>}>{error&&<InlineAlert tone="error">{error}</InlineAlert>}{uncertain&&<Btn onClick={()=>window.location.reload()}>Tải lại trang</Btn>}</Modal>}
  </div>;
}
