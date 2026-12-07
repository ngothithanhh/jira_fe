import { redirect } from 'next/navigation';

/** Link đăng ký cũ chuyển sang luồng OTP hiện tại; sau xác minh vẫn giữ đường quay lại hợp lệ của lời mời. */
export default function SignUpPage({ searchParams }: { searchParams: { returnTo?: string | string[] } }) {
  // Chỉ chuyển tiếp một returnTo đã mã hóa vào query; form /app xác thực đích trước khi dùng, không đọc phiên legacy.
  const value = searchParams.returnTo;
  const query = typeof value === 'string' ? '?returnTo=' + encodeURIComponent(value) : '';
  redirect('/app/sign-up' + query);
}
