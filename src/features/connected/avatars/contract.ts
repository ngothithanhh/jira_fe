export const AVATAR_PREFIX='data:image/jpeg;base64,',MAX_AVATAR_BYTES=128*1024,MAX_AVATAR_BODY=192*1024;
export type UserAvatar={userId:number;avatarBase64:string|null;version:number};
const id=(value:string)=>/^[1-9]\d*$/.test(value)&&Number(value)<=2147483647;
export const avatarVersion=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
export type AvatarRoute={kind:'read'|'save'|'clear';write:boolean;suffix:string};

/** ID là users.user_id; projectId chỉ dùng xác nhận scope xem người khác, không định danh actor lưu ảnh. */
export function avatarRoute(path:string,method:string,query:URLSearchParams):AvatarRoute|null{
  const target=/^users\/(\d+)\/avatar$/.exec(path),own=path==='account/avatar';
  const kind=method==='GET'&&target?'read':own&&method==='PUT'?'save':own&&method==='DELETE'?'clear':null;
  if(!kind)return null;if(target&&!id(target[1]))throw Error('ID người dùng không hợp lệ.');
  const allowed=kind==='read'?['projectId']:kind==='clear'?['expectedVersion']:[];
  for(const [key,value] of query){if(!allowed.includes(key)||query.getAll(key).length!==1||key==='projectId'&&!id(value)||key==='expectedVersion'&&(!/^\d+$/.test(value)||!avatarVersion(Number(value))))throw Error('Bộ lọc ảnh không hợp lệ.');}
  if(kind==='clear'&&!query.has('expectedVersion'))throw Error('Cần phiên bản ảnh để gỡ.');
  return {kind,write:kind!=='read',suffix:query.size?'?'+query.toString():''};
}
/** Bảo vệ cả dữ liệu API trả về; null là avatar chữ, Base64 chỉ dùng với JPEG đã chuẩn hóa của BE. */
export function avatarFrom(value:unknown,target:number):UserAvatar{
  const data=value as UserAvatar;
  if(!data||!Number.isInteger(data.userId)||data.userId<1||data.userId>2147483647||data.userId!==target||!avatarVersion(data.version)||data.avatarBase64!==null&&!validAvatar(data.avatarBase64))throw Error('Dữ liệu ảnh đại diện không hợp lệ.');
  return {userId:data.userId,avatarBase64:data.avatarBase64,version:data.version};
}
export function validAvatar(value:unknown):value is string{
  if(typeof value!=='string'||!value.startsWith(AVATAR_PREFIX))return false;
  const raw=value.slice(AVATAR_PREFIX.length),size=raw.length/4*3-(raw.endsWith('==')?2:raw.endsWith('=')?1:0);
  return raw.length>0&&raw.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(raw)&&size>0&&size<=MAX_AVATAR_BYTES;
}
export class AvatarInputError extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status;}}
/** Dùng cho cả request/response, chặn byte thực trước cấp bộ nhớ parse JSON. */
async function avatarText(request:Request|Response,status:number){
  const reader=request.body?.getReader();if(!reader)throw new AvatarInputError(400,'Chưa chọn ảnh.');
  let length=0;const chunks:Uint8Array[]=[];
  try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_AVATAR_BODY){await reader.cancel();throw new AvatarInputError(status,'Dữ liệu ảnh quá lớn.');}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
/** Giữ raw cho BE phát hiện duplicate JSON keys thay vì lặng lẽ gộp chúng. */
export async function readAvatarBody(request:Request){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw new AvatarInputError(415,'Cần gửi JSON cho ảnh đại diện.');
  let input,text;try{text=await avatarText(request,413);input=JSON.parse(text);}catch(error){if(error instanceof AvatarInputError)throw error;throw new AvatarInputError(400,'Dữ liệu ảnh không hợp lệ.');}
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||Object.keys(input).some(key=>!['imageBase64','expectedVersion'].includes(key))||!avatarVersion(input.expectedVersion)||!validAvatar(input.imageBase64))throw new AvatarInputError(400,'Chỉ nhận ảnh JPEG và phiên bản ảnh hợp lệ.');
  return text;
}
/** Không chuyển field lạ/hash từ upstream và không nhận JSON ảnh quá giới hạn. */
export async function readAvatarResponse(response:Response,target?:number){
  const data=JSON.parse(await avatarText(response,502));return avatarFrom(data,target??data?.userId);
}
