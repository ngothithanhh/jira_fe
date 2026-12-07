'use client';
import {Children,Fragment,isValidElement,useRef,useState,type ReactNode,type SelectHTMLAttributes} from 'react';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {cn} from '@/lib/utils';
import {FONT} from './theme';

type Props=Pick<SelectHTMLAttributes<HTMLSelectElement>,'id'|'name'|'required'|'disabled'|'className'|'children'|'title'|'aria-label'|'aria-describedby'|'aria-invalid'|'autoFocus'>&{
  value?:string|number;defaultValue?:string|number;onValueChange?:(value:string)=>void;
};
type Option={value:string;label:ReactNode;disabled:boolean};
const EMPTY='__empty_option__';
/** Đọc option của caller để đổi giao diện bộ chọn ngắn; giá trị ID/code vẫn giữ nguyên khi gửi form/API. */
function optionsFrom(children:ReactNode):Option[]{
  return Children.toArray(children).flatMap(child=>{
    if(!isValidElement<{value?:string|number;children?:ReactNode;disabled?:boolean}>(child))return [];
    if(child.type===Fragment)return optionsFrom(child.props.children);
    if(child.type!=='option')return [];
    return [{value:String(child.props.value??child.props.children??''),label:child.props.children,disabled:child.props.disabled===true}];
  });
}
/** Bộ chọn Radix có nhãn và bàn phím; callback nhận chuỗi thật, không giả lập DOM event.
 * Select gốc ẩn giữ required/FormData chính xác: Radix không hỗ trợ item rỗng và native select nội bộ có thể chọn sentinel.
 * Chỉ mirror nhận name/required; native select của Radix không có name/required nên không ghi trùng hoặc chặn form.
 */
export function SelectField({value,defaultValue,onValueChange,children,className,id,name,required,disabled,title,autoFocus,...aria}:Props){
  const [local,setLocal]=useState(String(defaultValue??'')),[invalid,setInvalid]=useState(false),trigger=useRef<HTMLButtonElement>(null),options=optionsFrom(children);
  const current=String(value??local),empty=options.find(option=>option.value==='');
  return <><Select value={current} disabled={disabled} onValueChange={selected=>{
    // Native select nội bộ của Radix có thể phát chuỗi rỗng khi danh sách option đổi.
    // Người dùng xóa lựa chọn qua item sentinel; bỏ event rỗng này để không ghi đè bộ lọc vừa nhập.
    if(selected==='')return;
    const actual=selected===EMPTY?'':selected;setLocal(actual);setInvalid(false);onValueChange?.(actual);
  }}>
    <SelectTrigger ref={trigger} id={id} {...aria} aria-required={required} aria-invalid={invalid||aria['aria-invalid']} title={title} autoFocus={autoFocus} className={cn('h-9 min-w-0 rounded border-2 border-[#dcdfe4] bg-white px-2 text-sm text-[#172b4d] shadow-none focus:ring-[#0052cc]',className)}>
      <SelectValue placeholder={empty?.label??'Chọn…'}/>
    </SelectTrigger>
    <SelectContent style={FONT} className="max-h-72 bg-white text-[#172b4d]">
      {options.map((option,index)=><SelectItem key={option.value+':'+index} data-value={option.value} value={option.value||EMPTY} disabled={option.disabled}>{option.label}</SelectItem>)}
    </SelectContent>
  </Select>
    <select data-select-field-mirror aria-hidden="true" tabIndex={-1} className="sr-only" name={name} value={current} required={required} disabled={disabled}
      onChange={()=>{}} onInvalid={event=>{event.preventDefault();setInvalid(true);trigger.current?.focus();}}>
      <option value=""/>{options.filter(option=>option.value!=='').map(option=><option key={option.value} value={option.value} disabled={option.disabled}>{Children.toArray(option.label).join('')}</option>)}
    </select>
    {invalid&&<span role="alert" className="block text-xs text-[#bf2600]">Vui lòng chọn một giá trị.</span>}
  </>;
}
