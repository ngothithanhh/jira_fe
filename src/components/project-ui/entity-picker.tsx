'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronsUpDown, LoaderCircle, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Btn, inputClass } from './kit';

export type PickerOption = { value: string; label: string; description?: string; disabled?: boolean };
type Props = {
  id?: string; label: string; value: string; selected?: PickerOption; options: PickerOption[];
  onValueChange: (value: string, option: PickerOption) => void; search: string; onSearch: (value: string) => void;
  open: boolean; onOpenChange: (open: boolean) => void; disabled?: boolean; loading?: boolean;
  loadingMore?: boolean; hasMore?: boolean; onMore?: () => void; error?: string; onRetry?: () => void;
  name?: string; className?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string;
};

/**
 * Bộ chọn trình bày dùng chung: không biết API/actor/project và không ghi DB.
 * value là ID dạng chuỗi hoặc lựa chọn đặc biệt của caller; selected giữ nhãn khi kết quả tìm không có ID đó.
 * Tìm kiếm do caller xử lý; chỉ gọi onValueChange khi người dùng chọn rõ một dòng hợp lệ.
 */
export function EntityPicker({label,value,selected,options,onValueChange,search,onSearch,open,onOpenChange,disabled,loading,loadingMore,hasMore,onMore,error,onRetry,name,className,id,...aria}:Props) {
  const generated=useId(),listId=generated+'-list';
  const [active,setActive]=useState(-1);const input=useRef<HTMLInputElement>(null);
  const current=options.find(o=>o.value===value)||selected;
  useEffect(()=>{setActive(-1);},[search,open,error,loading]);
  useEffect(()=>{if(active>=0)document.getElementById(listId+'-'+active)?.scrollIntoView({block:'nearest'});},[active,listId]);
  const choose=(option:PickerOption)=>{if(disabled||option.disabled||loading||error)return;onValueChange(option.value,option);onOpenChange(false);};
  return <Popover open={open&&!disabled} onOpenChange={next=>{if(!disabled)onOpenChange(next);}}>
    {name&&<input type="hidden" name={name} value={value}/>}
    <PopoverTrigger asChild><button {...aria} id={id} type="button" role="combobox" aria-label={label} aria-expanded={open&&!disabled} aria-controls={listId} aria-haspopup="listbox" disabled={disabled}
      className={cn(inputClass,'flex items-center justify-between gap-2 text-left font-normal',className)}>
      <span className="truncate">{current?.label|| (value?'Lựa chọn không còn khả dụng':label)}</span><ChevronsUpDown size={14} className="shrink-0 text-[#6b778c]"/>
    </button></PopoverTrigger>
    <PopoverContent align="start" className="z-[80] w-[var(--radix-popover-trigger-width)] min-w-[240px] max-w-[calc(100vw-24px)] rounded-[3px] border-[#dfe1e6] bg-white p-0 text-[#172b4d] shadow-lg"
      onOpenAutoFocus={e=>{e.preventDefault();input.current?.focus();}}>
      <div className="flex items-center gap-2 border-b px-3 py-2"><Search size={15} className="shrink-0 text-[#6b778c]"/>
        <input ref={input} type="search" aria-label={'Tìm '+label.toLowerCase()} aria-controls={listId} aria-activedescendant={active>=0?listId+'-'+active:undefined}
          placeholder="Nhập để tìm kiếm…" value={search} onChange={e=>{setActive(-1);onSearch(e.target.value);}}
          className="min-w-0 flex-1 bg-white text-sm outline-none" onKeyDown={e=>{
            // Giữ focus ở ô tìm kiếm; phím mũi tên chỉ duyệt kết quả đang có, Enter không submit form bên ngoài.
            if(e.key==='Enter'){e.preventDefault();if(active>=0&&options[active])choose(options[active]);}
            if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const direction=e.key==='ArrowDown'?1:-1;let next=active;
              for(let n=0;n<options.length;n++){next=(next+direction+options.length)%options.length;if(!options[next].disabled)break;}setActive(options.length?next:-1);}
          }}/>{loading&&<LoaderCircle size={15} className="animate-spin"/>}
      </div>
      {error?<div role="alert" className="space-y-2 p-3 text-sm text-[#bf2600]"><p>{error}</p>{onRetry&&<Btn onClick={onRetry}>Thử lại</Btn>}</div>
        :<><div id={listId} role="listbox" aria-label={label} aria-busy={loading} className="max-h-60 overflow-y-auto overscroll-contain p-1">
          {loading?<p role="status" className="p-3 text-sm text-[#6b778c]">Đang tìm…</p>:options.length?options.map((option,index)=><div id={listId+'-'+index} key={option.value}
            role="option" data-value={option.value} aria-selected={option.value===value} aria-disabled={!!option.disabled}
            onMouseDown={e=>e.preventDefault()} onMouseMove={()=>setActive(index)} onClick={()=>choose(option)}
            className={cn('flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-sm',active===index&&'bg-[#e9f2ff]',option.disabled&&'cursor-not-allowed opacity-50')}>
            <span className="min-w-0 flex-1"><span className="block break-words">{option.label}</span>{option.description&&<span className="block break-words text-xs text-[#6b778c]">{option.description}</span>}</span>
            {option.value===value&&<Check size={15} className="shrink-0 text-[#0052cc]"/>}</div>):<p className="p-3 text-sm text-[#6b778c]">Không có kết quả phù hợp.</p>}
        </div>{hasMore&&<div className="border-t p-2"><Btn className="w-full" disabled={loadingMore||loading} onClick={onMore}>{loadingMore?'Đang tải…':'Tải thêm kết quả'}</Btn></div>}</>}
    </PopoverContent>
  </Popover>;
}

/** Chỉ dùng khi màn hình đã cần đủ dữ liệu để lập kế hoạch; lọc trong bộ dữ liệu hiện có, không gọi thêm API. */
export function LocalEntityPicker({options,...props}:Omit<Props,'search'|'onSearch'|'open'|'onOpenChange'>) {
  const [search,setSearch]=useState(''),[open,setOpen]=useState(false);
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
  const items=options.filter(o=>normalize(o.label+' '+(o.description||'')).includes(normalize(search.trim())));
  return <EntityPicker {...props} options={items} selected={options.find(o=>o.value===props.value)||props.selected} search={search} onSearch={setSearch} open={open} onOpenChange={next=>{setOpen(next);if(!next)setSearch('');}}/>;
}
