import {MAX_AVATAR_BYTES,validAvatar} from './contract';

/** File do người dùng chọn, không tải URL bên ngoài; trả JPEG thumbnail để preview và gửi API. */
export async function avatarPreview(file:File){
  if(!['image/jpeg','image/png'].includes(file.type)||file.size<1||file.size>2*1024*1024)throw Error('Chọn ảnh JPG/PNG tối đa2MB.');
  const bitmap=await createImageBitmap(file);
  try{
    if(bitmap.width>4096||bitmap.height>4096||!bitmap.width||!bitmap.height)throw Error('Ảnh nguồn không quá4096px mỗi chiều.');
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
    const context=canvas.getContext('2d');if(!context)throw Error('Trình duyệt chưa xử lý được ảnh.');
    context.fillStyle='#ffffff';context.fillRect(0,0,256,256);
    const side=Math.min(bitmap.width,bitmap.height);context.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);
    const data=canvas.toDataURL('image/jpeg',.85);if(!validAvatar(data))throw Error('Ảnh sau nén vượt '+MAX_AVATAR_BYTES/1024+'KiB.');return data;
  }finally{bitmap.close();}
}
