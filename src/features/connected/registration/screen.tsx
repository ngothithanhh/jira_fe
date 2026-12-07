'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/project-ui/kit';
import { ConnectedAuthScreen } from '../auth-screen';
import { ConnectedError, safeReturnTo } from '../client';
import { challengeId, type VerificationView } from './contract';
import { OtpForm } from './otp-form';
import { isUncertain, REGISTRATION, registrationWrite, useDeliveryPoll, verificationMessage, verificationStatus } from './queries';

const FLOW_KEY = 'jira-registration-challenge';
const EDITING = 'editing:';

export function ConnectedRegistrationScreen() {
  const router = useRouter();
  const target = safeReturnTo(useSearchParams().get('returnTo'));
  const signIn = '/app/sign-in?returnTo=' + encodeURIComponent(target);
  const [view, setView] = useState<VerificationView | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const [otpVersion, setOtpVersion] = useState(0);

  // Xác minh xong thì xóa challenge và mở đăng nhập; không lưu thông báo kết quả qua chuyển trang.
  const finishRegistration = useCallback(() => {
    sessionStorage.removeItem(FLOW_KEY);
    router.replace(signIn);
  }, [router, signIn]);

  const updateView = useCallback((next: VerificationView) => {
    if (next.state === 'CONSUMED') finishRegistration();
    else setView(next);
  }, [finishRegistration]);

  /** Chỉ lưu ID công khai trong tab. Proof vẫn do BFF giữ để phát hiện flow đã đổi. */
  useEffect(() => {
    const controller = new AbortController();
    const stored = sessionStorage.getItem(FLOW_KEY);
    async function restore() {
      try {
        const abandoned = stored?.startsWith(EDITING) ? stored.slice(EDITING.length) : undefined;
        const next = await verificationStatus(REGISTRATION, challengeId(stored) ? stored : undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (abandoned && next.challengeId === abandoned) return;
        if (next.state === 'CONSUMED') finishRegistration();
        else if (next.challengeId) {
          sessionStorage.setItem(FLOW_KEY, next.challengeId);
          setView(next);
        }
      } catch (cause) {
        if (controller.signal.aborted || !challengeId(stored)) return;
        setError(cause instanceof ConnectedError && [400, 409, 410].includes(cause.status)
          ? 'Lượt đăng ký không còn trong tab này. Nếu vừa xác minh, hãy thử đăng nhập. Bạn cũng có thể đăng ký lại.'
          : verificationMessage(cause));
      } finally {
        if (!controller.signal.aborted) setRestoring(false);
      }
    }
    void restore();
    return () => controller.abort();
  }, [finishRegistration]);

  useDeliveryPoll(REGISTRATION, view, pending, updateView);

  function open(next: VerificationView) {
    if (!next.challengeId) return;
    sessionStorage.setItem(FLOW_KEY, next.challengeId);
    setError('');
    setView(next);
  }

  function editRegistration() {
    if (!view?.challengeId || busy.current) return;
    sessionStorage.setItem(FLOW_KEY, EDITING + view.challengeId);
    setError('');
    setView(null);
  }

  async function read(id: string) {
    updateView(await verificationStatus(REGISTRATION, id));
  }

  async function act(action: 'verify' | 'resend' | 'status', code?: string) {
    const id = view?.challengeId;
    if (!id || busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if (action === 'verify') {
        await registrationWrite(REGISTRATION + '/verify', { challengeId: id, code });
        finishRegistration();
      } else if (action === 'resend') {
        setView(await registrationWrite<VerificationView>(REGISTRATION + '/resend', { challengeId: id }));
        setOtpVersion((version) => version + 1);
      } else await read(id);
    } catch (cause) {
      setError(verificationMessage(cause));
      if ((action === 'verify' || action === 'resend') && isUncertain(cause)) {
        try { await read(id); }
        catch { setError('Chưa xác nhận được kết quả. Nếu vừa xác minh, hãy thử đăng nhập bằng thông tin đã đăng ký.'); }
      } else if (action === 'verify' && cause instanceof ConnectedError && [410, 429].includes(cause.status)) {
        try { await read(id); } catch { /* Giữ thông báo lỗi xác minh. */ }
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (restoring) return <p className="p-8 text-center" role="status">Đang kiểm tra lượt đăng ký…</p>;
  return <>
    <ConnectedAuthScreen register onRegistered={open} registrationNotice={view ? undefined : error} />
    {view && <Modal open title="Xác minh email" description="Nhập mã 6 số để hoàn tất đăng ký." width={460}
      onOpenChange={(open) => { if (!open) editRegistration(); }}>
      <OtpForm key={view.challengeId + ':' + otpVersion} view={view} pending={pending} error={error} autoFocus
        verify={(code) => void act('verify', code)} resend={() => void act('resend')} refresh={() => void act('status')}
        edit={editRegistration} />
    </Modal>}
  </>;
}
