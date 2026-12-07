import Link from 'next/link';
import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';
import {CARD_SURFACE,SURFACE_TONES,type SurfaceTone} from './theme';
import {SectionIcon} from './section-icon';

/** Số liệu do caller đọc từ API thật; null giữ dấu — thay vì suy thành0. Có href thì cả thẻ là liên kết. */
export function MetricCard({label,value,detail,href,tone='neutral',icon,className}:{label:string;value:ReactNode;detail?:ReactNode;href?:string;tone?:SurfaceTone;icon?:ReactNode;className?:string}){
  const palette=SURFACE_TONES[tone];
  const classes=cn(CARD_SURFACE,'block p-4 sm:p-5',palette.border,palette.surface,href&&'hover:border-[#0052cc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4c9aff]',className);
  // Nhãn vẫn là tên của metric/link; icon chỉ tăng khả năng nhận diện, không thay số hoặc cách điều hướng.
  const content=<dl><dt className="flex items-center gap-2 text-xs font-medium text-[#5e6c84]">{icon&&<SectionIcon tone={tone}>{icon}</SectionIcon>}<span>{label}</span></dt><dd className={cn('mt-4 break-words text-[28px] font-semibold leading-9 tabular-nums',palette.text)}>{value??'—'}</dd>{detail!=null&&<dd className="mt-2 text-xs text-[#5e6c84]">{detail}</dd>}</dl>;
  return href?<Link href={href} className={classes}>{content}</Link>:<div className={classes}>{content}</div>;
}
