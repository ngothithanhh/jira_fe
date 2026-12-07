import { redirect } from 'next/navigation';

/** Người dùng mở URL gốc sẽ vào danh sách dự án; /app tự kiểm phiên, không tải workspace hoặc token legacy. */
export default function HomePage() {
  redirect('/app/projects');
}
