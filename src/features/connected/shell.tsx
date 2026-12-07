'use client';
import {ConnectedAvatar} from './avatars/avatar';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { ClipboardList, Settings2, FolderKanban, LogOut, UserRound } from 'lucide-react';
import { Btn, FONT, InlineAlert } from '@/components/project-ui/kit';
import { announceSession, connectedRequest, markLogoutPending, withSessionLock } from './client';
import { NotificationBell } from './notifications/notification-bell';
import { useSession } from './session';
import { ProjectNavigation } from './projects/screens';
import { projectIdFromRoute } from './projects/model';

/** Trang bảo vệ chỉ dựng children sau khi có context thật; lỗi mạng có nút thử lại, không chuyển thành trang rỗng. */
export function ConnectedShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const path = usePathname();
  const [pending, setPending] = useState(false);
  const selectedProjectId = projectIdFromRoute(path.match(/^\/app\/projects\/([^/]+)/)?.[1] || '');
  useEffect(() => {
    if (!session.switching && session.isSuccess && !session.data) router.replace(`/app/sign-in?returnTo=${encodeURIComponent(path)}`);
  }, [session.isSuccess, session.data, session.switching, router, path]);

  /** Logout chờ BE thu hồi; lỗi mạng vẫn đóng phiên local và giữ cờ chặn khôi phục phiên, không tạo thông báo kết quả. */
  async function logout() {
    if (pending) return;
    setPending(true);
    // Ghi ý định trước request để refresh trang lúc offline cũng không làm phiên cũ tự sống lại.
    markLogoutPending();
    try { await withSessionLock(() => connectedRequest('auth/logout', { method: 'POST' }, false)); }
    catch { /* Cờ logout pending vẫn giữ để lần đăng nhập sau hoàn tất thu hồi phiên. */ }
    finally { announceSession('ended'); router.replace('/app/sign-in'); setPending(false); }
  }
  if (session.switching || session.isPending || (session.isSuccess && !session.data)) return <div className="p-8 text-sm text-[#6b778c]" role="status">Đang kiểm tra phiên đăng nhập…</div>;
  if (session.isError) return <div className="mx-auto mt-16 max-w-lg space-y-4 p-6"><InlineAlert tone="error">{session.error.message}</InlineAlert><Btn onClick={() => void session.refetch()}>Thử lại</Btn></div>;
  if (!session.data) return null;
  const user = session.data.user;
  return <div className="connected-shell min-h-screen" style={FONT}>
    <header className="bg-white flex h-14 items-center justify-between border-b border-[#dfe1e6] px-4 sm:px-6">
      <Link href="/app/projects" className="flex items-center gap-2 text-lg font-semibold"><ClipboardList className="text-[#0052cc]" />Quản lý dự án</Link>
      <div className="flex items-center gap-3">
        <NotificationBell userId={user.userId} />
        <Link href="/app/account" className="flex items-center gap-2 text-sm hover:underline" aria-label="Hồ sơ cá nhân"><ConnectedAvatar userId={user.userId} name={user.fullName||user.userName} size={28}/><span className="hidden sm:inline">{user.fullName||user.userName}</span></Link>
        <Btn variant="subtle" onClick={logout} disabled={pending}><LogOut />{pending ? 'Đang thoát…' : 'Đăng xuất'}</Btn>
      </div>
    </header>
    <div className="flex min-h-[calc(100vh-56px)] flex-col sm:flex-row">
      <nav aria-label="Điều hướng chính" className="app-sidebar flex shrink-0 flex-wrap gap-1 border-b border-[#dfe1e6] bg-[#fafbfc] p-3 sm:w-60 sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
        {[{ href: '/app/projects', label: 'Dự án', Icon: FolderKanban }, { href: '/app/account', label: 'Tài khoản', Icon: UserRound }].map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} className={`flex items-center gap-2 rounded-[3px] px-3 py-2 text-sm ${path === href ? 'bg-[#e9f2ff] font-medium text-[#0052cc]' : 'hover:bg-[#ebecf0]'}`}><Icon size={18} />{label}</Link>)}
        {session.data.systemAdmin && <Link href="/app/admin/issue-types" className="flex items-center gap-2 rounded-[3px] px-3 py-2 text-sm hover:bg-[#ebecf0]"><Settings2 size={18}/>Cấu hình hệ thống</Link>}
        {selectedProjectId !== null && <ProjectNavigation id={selectedProjectId} />}
      </nav>
      <main id="main-content" className="min-w-0 flex-1 p-5 sm:p-8">{children}</main>
    </div>
  </div>;
}
