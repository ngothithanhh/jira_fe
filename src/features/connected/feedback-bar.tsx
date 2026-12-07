'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {CheckCircle2,AlertTriangle,X} from 'lucide-react';
import {authNotices,clearFeedback,consumeAuthNotice,feedbackSnapshot,subscribeFeedback,type AuthNoticeCode} from './feedback';

/** Một dòng phản hồi trong document flow; không phủ nội dung hoặc neo vào góc màn hình. */
function Message({message,tone,close}:{message:string;tone:'success'|'warning'|'error';close:()=>void}) {
  return <div role={tone==='error'?'alert':'status'} className={'mb-4 flex items-start gap-2 rounded-[3px] border px-3 py-2 text-sm '+(tone==='success'?'border-[#abf5d1] bg-[#e3fcef] text-[#006644]':'border-[#ffe380] bg-[#fffae6] text-[#974f0c]')}>
    {tone==='success'?<CheckCircle2 size={16} className="mt-0.5 shrink-0"/>:<AlertTriangle size={16} className="mt-0.5 shrink-0"/>}
    <span className="min-w-0 flex-1">{message}</span><button type="button" aria-label="Đóng thông báo" onClick={close} className="rounded p-0.5 hover:bg-black/5"><X size={15}/></button>
  </div>;
}
/** Thành công tự ẩn sau4giây; timer gắn đúng ID để thao tác mới không bị timer cũ xóa. */
export function FeedbackBar() {
  const notice=useSyncExternalStore(subscribeFeedback,feedbackSnapshot,()=>null);
  useEffect(()=>{if(notice?.tone==='success'){const timer=setTimeout(()=>clearFeedback(notice.id),4000);return()=>clearTimeout(timer);}},[notice]);
  return notice?<Message {...notice} close={()=>clearFeedback(notice.id)}/>:null;
}
/** Đổi phiên ở tab này hoặc tab khác xóa phản hồi nghiệp vụ của người trước. Auth notice có mã riêng, không mang tên task/user. */
export function FeedbackLifecycle() {
  useEffect(()=>{const clear=()=>clearFeedback();window.addEventListener('jira-session',clear);
    const channel='BroadcastChannel'in window?new BroadcastChannel('jira-connected-session'):null;if(channel)channel.onmessage=clear;
    return()=>{window.removeEventListener('jira-session',clear);channel?.close();clearFeedback();};
  },[]);
  return null;
}
/** Cảnh báo kết thúc phiên/đăng ký hiện ngay trong form đăng nhập và tồn tại đến khi người dùng đóng hoặc rời trang. */
export function AuthFeedback() {
  const [code,setCode]=useState<AuthNoticeCode|null>(null);
  useEffect(()=>{const pending=consumeAuthNotice();if(pending)setCode(pending);},[]);
  return code?<Message {...authNotices[code]} close={()=>setCode(null)}/>:null;
}
