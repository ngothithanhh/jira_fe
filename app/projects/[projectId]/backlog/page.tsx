import {notFound,redirect} from 'next/navigation';

/** Bookmark backlog cũ đi vào form/cookie hiện tại; projectId là ID projects, không phải workspace legacy. */
export default function Page({params}:{params:{projectId:string}}){
  // Chỉ ID DB hợp lệ được ghép đường dẫn; /app tự kiểm phiên và quyền của đúng project trước khi hiển thị.
  if(!/^[1-9]\d*$/.test(params.projectId)||Number(params.projectId)>2147483647)notFound();
  redirect(`/app/projects/${params.projectId}/backlog`);
}
