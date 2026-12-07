export type IssueSnapshot={issueId:number;projectId:number;version:number|null;issueKey:string};
// Bộ nhớ tab giữ khóa khi rời trang rồi quay lại; chỉ reload mới tạo lại module và đọc lại toàn bộ dữ liệu.
const pendingScopes=new Set<string>(),uncertainScopes=new Set<string>();
export const isBulkLocked=(scope:string)=>pendingScopes.has(scope)||uncertainScopes.has(scope);
export function beginBulk(scope:string){if(isBulkLocked(scope))return false;pendingScopes.add(scope);return true;}
export function finishBulk(scope:string,uncertain=false){pendingScopes.delete(scope);if(uncertain)uncertainScopes.add(scope);}
/** Cập nhật tuần tự bằng API hiện có. Mỗi issue được đọc lại để phát hiện snapshot cũ trước ghi.
 * API hiện tại không nhận expectedVersion cho sửa/phân công: kiểm tra này không khóa được khoảng giữa GET và PUT.
 * Gặp lỗi dừng ngay, giữ các ghi đã được xác nhận và không tự thử lại mutation.
 */
export async function sequentialIssueChanges(items:IssueSnapshot[],projectId:number,guard:()=>boolean,read:(id:number)=>Promise<IssueSnapshot>,write:(item:IssueSnapshot)=>Promise<void>,progress:(count:number)=>void){
  if(!items.length||items.length>100||new Set(items.map(i=>i.issueId)).size!==items.length)throw Error('Danh sách chọn không hợp lệ.');
  for(const item of items)if(item.projectId!==projectId||item.version===null||!Number.isInteger(item.version)||item.version<0)throw Error('Cần tải lại công việc trước khi cập nhật hàng loạt.');
  let done=0;
  for(const item of items){
    if(!guard())throw Error('Phiên hoặc quyền đã thay đổi.');
    const fresh=await read(item.issueId);
    if(!guard())throw Error('Phiên hoặc quyền đã thay đổi.');
    if(fresh.issueId!==item.issueId||fresh.projectId!==projectId||fresh.version!==item.version)throw Error(item.issueKey+' đã thay đổi. Tải lại danh sách trước khi tiếp tục.');
    await write(fresh);done++;progress(done);
  }
  return done;
}
