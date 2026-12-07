import { redirect } from 'next/navigation';

/** Link đăng nhập cũ dùng form /app với cookie hiện tại; returnTo chỉ là query, đích cuối được safeReturnTo kiểm tra. */
export default function SignInPage({ searchParams }: { searchParams: { returnTo?: string | string[] } }) {
  // Chỉ giữ một returnTo để tiếp tục lời mời; bỏ tham số trùng và các query khác, không mang credential cũ sang.
  const value = searchParams.returnTo;
  const query = typeof value === 'string' ? '?returnTo=' + encodeURIComponent(value) : '';
  redirect('/app/sign-in' + query);
}
