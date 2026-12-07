'use client';

export type FeedbackNotice={id:number;message:string;tone:'success'|'warning'|'error'};
let current:FeedbackNotice|null=null,sequence=0;
const listeners=new Set<()=>void>();
export const feedbackSnapshot=()=>current;
export function subscribeFeedback(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Chỉ hiển thị kết quả đã được caller xác nhận đúng phiên; thông báo nằm trong nội dung trang, không tạo popup. */
function show(message:string,tone:FeedbackNotice['tone']) {
  if(typeof window==='undefined')return;
  current={id:++sequence,message,tone};listeners.forEach(notify=>notify());
}
export const feedback={success:(message:string)=>show(message,'success'),warning:(message:string)=>show(message,'warning')};
/** Timer của thông báo cũ không được xóa thông báo vừa tạo; đổi phiên không truyền ID để xóa toàn bộ. */
export function clearFeedback(id?:number){if(id!==undefined&&current?.id!==id)return;current=null;listeners.forEach(notify=>notify());}

const AUTH_NOTICE='jira-auth-notice';
export const authNotices={
  registered:{tone:'success',message:'Đăng ký thành công. Bạn có thể đăng nhập.'},
  passwordChanged:{tone:'success',message:'Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.'},
  passwordUncertain:{tone:'warning',message:'Chưa xác nhận được kết quả đổi mật khẩu. Hãy thử đăng nhập bằng mật khẩu mới.'},
  sessionExpired:{tone:'warning',message:'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'},
  logoutUnconfirmed:{tone:'warning',message:'Đã thoát trên máy này nhưng chưa xác nhận thu hồi phiên trên máy chủ.'},
  accountDisabled:{tone:'success',message:'Đã khóa tài khoản của bạn.'},
  accountUncertain:{tone:'warning',message:'Chưa xác nhận được kết quả tự khóa tài khoản. Hãy thử đăng nhập lại.'},
} as const;
export type AuthNoticeCode=keyof typeof authNotices;
let authFallback:{code:AuthNoticeCode;at:number}|null=null;
/** Chỉ giữ mã thông báo cố định của chính tab qua điều hướng đăng nhập; không lưu credential hoặc lỗi chứa dữ liệu người dùng. */
export function setAuthNotice(code:AuthNoticeCode) {
  authFallback={code,at:Date.now()};
  try{sessionStorage.setItem(AUTH_NOTICE,JSON.stringify(authFallback));}catch{/* Trình duyệt chặn storage vẫn có bản trong bộ nhớ của tab. */}
}
/** Đọc một lần, giới hạn10phút và chỉ chấp nhận mã whitelist để không trình bày nội dung tùy ý từ storage. */
export function consumeAuthNotice():AuthNoticeCode|null {
  const fallback=authFallback;authFallback=null;
  let code:AuthNoticeCode|null=fallback&&Date.now()-fallback.at>=0&&Date.now()-fallback.at<600000?fallback.code:null;
  try{const raw=sessionStorage.getItem(AUTH_NOTICE);sessionStorage.removeItem(AUTH_NOTICE);
    if(raw){const value=JSON.parse(raw);if(Object.hasOwn(authNotices,value?.code)&&Number.isFinite(value.at)&&Date.now()-value.at>=0&&Date.now()-value.at<600000)code=value.code;}
  }catch{/* Dữ liệu storage hỏng không được chặn màn đăng nhập. */}
  return code;
}
