'use client';
import {UserRound,ShieldCheck} from 'lucide-react';
import {AccountAvatarEditor} from '../avatars/editor';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { Btn, Card, Field, InlineAlert, PageHeading, TextInput } from '@/components/project-ui/kit';
import { changeConnectedPassword, completeConnectedMutation, connectedMutation, hasPendingLogout } from '../client';
import { useProjectMutationScope } from '../projects/queries';
import { useSession, type AccountContext } from '../session';
import { invitationId } from '../invitations/contract';
import { validNewPassword, validOldPassword, type PasswordDraft, type ProfileDraft } from './contract';

const sessionKey = ['connected', 'session'] as const;
const emptyPassword: PasswordDraft = { oldPassword: '', newPassword: '', confirm: '' };
const nameQueries = new Set(['project', 'projects', 'members', 'issues', 'issue', 'issue-refs', 'planning', 'board', 'notifications', 'reports', 'comments', 'attachments', 'lookups']);
type PasswordField = keyof PasswordDraft;

export function ConnectedAccountProfile() {
  const session = useSession();
  if (!session.data || session.switching) return null;
  return <AccountForm key={session.data.user.userId} context={session.data} />;
}

/** Bố cục hồ sơ dùng user đã xác thực; các hàm lưu/đổi mật khẩu giữ nguyên dữ liệu và kiểm tra phiên. */
function AccountForm({ context }: { context: AccountContext }) {
  const { user } = context;
  const queryClient = useQueryClient();
  const captureScope = useProjectMutationScope();
  const submitting = useRef(false);
  const [pending, setPending] = useState<'profile' | 'password' | null>(null);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [password, setPassword] = useState<PasswordDraft>(emptyPassword);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileUncertain, setProfileUncertain] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [invitationReturn, setInvitationReturn] = useState('');
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('returnTo');
    const match = /^\/app\/(?:account\/project-invitations|invitations)\/([^/]+)$/.exec(value ?? '');
    if (match && invitationId(match[1])) setInvitationReturn(value ?? '');
  }, []);
  const saved = { userName: user.userName, fullName: user.fullName ?? '' };
  const profile = draft ?? saved;
  const dirty = profile.userName.trim() !== saved.userName || profile.fullName !== saved.fullName;

  /** Lưu tên của users trong phiên; chỉ gửi trường đã đổi, rồi đồng bộ cache riêng với việc hoàn tất form. */
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || submitting.current || profileUncertain) return;
    const userName = profile.userName.trim();
    if (!userName || userName.length > 50 || profile.fullName.length > 100) {
      setProfileError('Tên người dùng cần từ 1 đến 50 ký tự, họ và tên tối đa 100 ký tự.');
      return;
    }
    const body = {
      ...(userName !== saved.userName && { userName }),
      ...(profile.fullName !== saved.fullName && { fullName: profile.fullName }),
    };
    const current = captureScope();
    submitting.current = true;
    setPending('profile');
    setProfileError(null);
    try {
      const updated = await connectedMutation<AccountContext['user']>('account/profile', user.userId, {
        method: 'PATCH', body: JSON.stringify(body),
      }, current);
      if (updated?.userId !== user.userId) throw new Error('Không xác nhận được hồ sơ đã lưu. Hãy tải lại trang.');
      // PATCH đã lưu: đánh stale đúng actor kể cả khi người dùng vừa rời trang Hồ sơ.
      const namesForActor = ({ queryKey }: { queryKey: readonly unknown[] }) => queryKey[0] === 'connected'
        && queryKey[2] === user.userId && typeof queryKey[1] === 'string' && nameQueries.has(queryKey[1]);
      await queryClient.invalidateQueries({ predicate: namesForActor, refetchType: 'none' });
      await queryClient.invalidateQueries({ queryKey: sessionKey, exact: true, refetchType: 'none' });
      // Header còn tồn tại sau khi form unmount. Kiểm cookie actor trước làm mới, không dùng response cũ cho phiên mới.
      const cacheCurrent = () => !hasPendingLogout() && queryClient.getQueryData<AccountContext | null>(sessionKey)?.user.userId === user.userId;
      const accepted = await completeConnectedMutation(user.userId, cacheCurrent, () => {
        // Hủy đọc context cũ trước khi đồng bộ tên từ response, giữ nguyên quyền của phiên.
        void queryClient.cancelQueries({ queryKey: sessionKey, exact: true });
        if (current()) {
          queryClient.setQueryData<AccountContext>(sessionKey, (account) => account?.user.userId === user.userId
            ? { ...account, user: { ...account.user, userName: updated.userName, fullName: updated.fullName } } : account);
          // Dữ liệu thật đã đồng bộ vào form/header; kết thúc lưu mà không phát thông báo kết quả.
          setDraft(null);
        } else {
          // Form cũ đã đóng hoặc từng đổi phiên: đọc lại tên hiện tại, không áp response muộn lên phiên cùng ID.
          void queryClient.invalidateQueries({ queryKey: sessionKey, exact: true });
        }
        void queryClient.invalidateQueries({ predicate: namesForActor });
      });
      // Probe lỗi sau commit không có nghĩa PATCH thất bại. Khóa gửi tiếp cho tới khi tải lại để xác nhận.
      if (!accepted && current()) {
        setProfileUncertain(true);
        setProfileError('Hồ sơ đã lưu nhưng chưa xác nhận lại được phiên. Tải lại trang trước khi thao tác tiếp.');
      }
    } catch (error) {
      // Lỗi của request cũ cũng phải kiểm cookie trước khi hiển thị cho form đang mở.
      if (current()) {
        const accepted = await completeConnectedMutation(user.userId, current,
          () => setProfileError(error instanceof Error ? error.message : 'Không thể lưu hồ sơ.'));
        if (!accepted && current()) {
          setProfileUncertain(true);
          setProfileError('Chưa xác nhận được kết quả lưu hồ sơ. Tải lại trang trước khi thao tác tiếp.');
        }
      }
    } finally {
      submitting.current = false;
      if (current()) setPending(null);
    }
  }

  /** Đổi mật khẩu kết thúc phiên ngay sau BE204; không chạy completion probe bằng JWT vừa bị thu hồi. */
  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || profileUncertain) return;
    const { oldPassword, newPassword, confirm } = password;
    const errors: Partial<Record<PasswordField, string>> = {};
    if (!validOldPassword(oldPassword)) errors.oldPassword = 'Nhập mật khẩu hiện tại, tối đa 72 byte UTF-8.';
    if (!validNewPassword(newPassword)) errors.newPassword = 'Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.';
    if (confirm !== newPassword) errors.confirm = 'Xác nhận mật khẩu mới chưa khớp.';
    setFieldErrors(errors);
    setPasswordError(null);
    if (Object.keys(errors).length) return;

    const current = captureScope();
    submitting.current = true;
    setPending('password');
    try {
      // Client vẫn thu hồi phiên và phát sự kiện để shell mở đăng nhập; callback không tạo notice.
      await changeConnectedPassword(user.userId, { oldPassword, newPassword }, current, () => {});
    } catch (error) {
      if (current()) setPasswordError(error instanceof Error ? error.message : 'Không thể đổi mật khẩu.');
    } finally {
      submitting.current = false;
      if (current()) setPending(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[880px] space-y-6">
      <PageHeading title="Hồ sơ cá nhân" description="Quản lý thông tin tài khoản và bảo mật." />
      {/* Một trang hồ sơ liền mạch: nhận diện rồi thông tin và bảo mật; không đổi handler hoặc khóa phiên. */}
      <div className="overflow-hidden rounded-md border border-[#e0e4ea] bg-white">
        <div className="border-b border-[#edf0f3] p-5 sm:p-7"><AccountAvatarEditor userId={user.userId} name={user.fullName||user.userName} email={user.email} subtitle={context.systemAdmin?'Quản trị viên hệ thống':'Người dùng'}/></div>
        <Card title="Thông tin cá nhân" icon={<UserRound/>} className="rounded-none border-0" bodyClassName="sm:p-7">
          <form className="grid gap-5 sm:grid-cols-2" onSubmit={saveProfile}>
            <Field label="Tên người dùng" required>{(props) => (
              <TextInput {...props} required maxLength={50} value={profile.userName} disabled={pending !== null || profileUncertain}
                onChange={(event) => setDraft({ ...profile, userName: event.target.value })} />
            )}</Field>
            <Field label="Họ và tên">{(props) => (
              <TextInput {...props} maxLength={100} value={profile.fullName} disabled={pending !== null || profileUncertain}
                onChange={(event) => setDraft({ ...profile, fullName: event.target.value })} />
            )}</Field>
            <Field label="Email đăng nhập" className="sm:col-span-2">{(props) => <TextInput {...props} value={user.email} readOnly />}</Field>
            {profileError && <div className="sm:col-span-2"><InlineAlert tone="error">{profileError}</InlineAlert></div>}
            {profileUncertain && <Btn onClick={() => window.location.reload()}>Tải lại hồ sơ</Btn>}
            <div className="flex flex-wrap justify-end gap-2 pt-2 sm:col-span-2">
              <Btn type="submit" variant="primary" disabled={!dirty || pending !== null || profileUncertain}>{pending === 'profile' ? 'Đang lưu…' : 'Lưu hồ sơ'}</Btn>
              <Btn type="button" variant="subtle" disabled={!draft || pending !== null || profileUncertain} onClick={() => { setDraft(null); setProfileError(null); }}>Hủy</Btn>
            </div>
          </form>
        </Card>
        <Card title="Đổi mật khẩu" icon={<ShieldCheck/>} className="rounded-none border-0 border-t border-t-[#edf0f3]" bodyClassName="sm:p-7">
          <form className="grid gap-5 sm:grid-cols-2" onSubmit={savePassword}>
            <p className="text-sm text-[#5e6c84] sm:col-span-2">Đổi mật khẩu sẽ kết thúc các phiên hiện tại của tài khoản.</p>
            {([
              ['oldPassword', 'Mật khẩu hiện tại', 'current-password'],
              ['newPassword', 'Mật khẩu mới', 'new-password'],
              ['confirm', 'Nhập lại mật khẩu mới', 'new-password'],
            ] as const).map(([key, label, autocomplete]) => (
              <Field key={key} label={label} className={key==='oldPassword'?'sm:col-span-2 sm:max-w-[calc(50%-10px)]':undefined} required error={fieldErrors[key]}>{(props) => (
                <TextInput {...props} type="password" required autoComplete={autocomplete} value={password[key]} disabled={pending !== null || profileUncertain}
                  onChange={(event) => setPassword({ ...password, [key]: event.target.value })} />
              )}</Field>
            ))}
            {passwordError && <div className="sm:col-span-2"><InlineAlert tone="error">{passwordError}</InlineAlert></div>}
            <div className="flex justify-end pt-2 sm:col-span-2"><Btn type="submit" variant="primary" disabled={pending !== null || profileUncertain}>{pending === 'password' ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}</Btn></div>
          </form>
        </Card>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {invitationReturn && <Link className="text-[#0052cc] hover:underline" href={invitationReturn}>Quay lại lời mời</Link>}
        <Link className="text-[#0052cc] hover:underline" href="/app/account/project-invitations">Lời mời dự án</Link>
      </div>
    </div>
  );
}
