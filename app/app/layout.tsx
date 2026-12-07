import type { ReactNode } from 'react';
import { ConnectedProvider } from '@/features/connected/session';
import {FeedbackLifecycle} from '@/features/connected/feedback-bar';

export const metadata = { title: 'Hệ thống quản lý dự án' };

/** Cache và phiên riêng cho các trang thật; không gắn DemoProvider vào tuyến production. */
export default function Layout({ children }: { children: ReactNode }) {
  return <ConnectedProvider><FeedbackLifecycle/>{children}</ConnectedProvider>;
}
