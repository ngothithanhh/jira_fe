import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';
import {SURFACE_TONES,type SurfaceTone} from './theme';

/** Icon bổ trợ nhãn đang hiển thị; không thêm tên truy cập trùng hoặc biến icon thành nút bấm. */
export function SectionIcon({children,tone='blue'}:{children:ReactNode;tone?:SurfaceTone}){
  return <span aria-hidden="true" className={cn('inline-flex size-[18px] shrink-0 items-center justify-center [&_svg]:size-[18px] [&_svg]:stroke-2',SURFACE_TONES[tone].icon)}>{children}</span>;
}
