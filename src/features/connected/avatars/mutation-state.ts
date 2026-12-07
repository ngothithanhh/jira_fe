// Khóa theo người dùng tồn tại qua lần chuyển trang; chỉ reload mới bỏ trạng thái chưa rõ kết quả.
const pending=new Set<number>(),uncertain=new Set<number>(),listeners=new Set<()=>void>();
let revision=0;
function publish(){revision++;for(const listener of listeners)listener();}
export const avatarMutationState={
  subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
  snapshot:()=>revision,
  serverSnapshot:()=>0,
  pending:(actor:number)=>pending.has(actor),
  uncertain:(actor:number)=>uncertain.has(actor),
  /** Báo tất cả editor đang mở, kể cả editor vừa quay lại trong lúc request cũ còn chạy. */
  begin(actor:number){pending.add(actor);publish();},
  finish(actor:number){pending.delete(actor);publish();},
  markUncertain(actor:number){uncertain.add(actor);publish();},
};
