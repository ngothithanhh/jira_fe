'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';

/** Cột vừa màn hình thì cuộn riêng; màn hẹp dùng một vùng cuộn chung để DnD chỉ có một scroll parent.
 * Chỉ đo chiều rộng hiển thị. count là số cột thật của board, không thay đổi ID/vị trí hoặc dữ liệu thẻ.
 */
export function BoardLanes({count,children}:{count:number;children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null),[wide,setWide]=useState(false);
  const minimum=Math.max(1,count)*260+Math.max(0,count-1)*12;
  useEffect(()=>{
    const element=ref.current;if(!element)return;
    const measure=()=>setWide(element.clientWidth>=minimum);measure();
    const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect();
  },[minimum]);
  return <div ref={ref} data-board-layout={wide?'wide':'scroll'} aria-label="Các cột Scrum board" className={wide?'max-w-full overflow-visible':'max-h-[65dvh] max-w-full overflow-auto rounded-md'}>
    <div className="board-lanes grid gap-3 pb-3" style={{gridTemplateColumns:`repeat(${Math.max(1,count)},minmax(0,1fr))`,minWidth:wide?undefined:minimum}}>{children}</div>
  </div>;
}
