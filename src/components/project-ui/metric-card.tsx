import Link from 'next/link';
import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';
import {CARD_SURFACE} from './theme';

/** Số liệu do caller đọc từ API thật; null giữ dấu — thay vì suy thành0. Có href thì cả thẻ là liên kết. */
export function MetricCard({label,value,detail,href,tone='neutral',className}:{label:string;value:ReactNode;detail?:ReactNode;href?:string;tone?:'neutral'|'blue'|'green'|'red';className?:string}){
  const color={neutral:'text-[#172b4d]',blue:'text-[#0052cc]',green:'text-[#216e4e]',red:'text-[#bf2600]'}[tone];
  const classes=cn(CARD_SURFACE,'block p-4 sm:p-5',href&&'hover:border-[#0052cc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4c9aff]',className);
  const content=<dl><dt className="text-xs font-medium text-[#44546f]">{label}</dt><dd className={cn('mt-3 break-words text-2xl font-semibold leading-8 tabular-nums',color)}>{value??'—'}</dd>{detail!=null&&<dd className="mt-2 text-xs text-[#5e6c84]">{detail}</dd>}</dl>;
  return href?<Link href={href} className={classes}>{content}</Link>:<div className={classes}>{content}</div>;
}
