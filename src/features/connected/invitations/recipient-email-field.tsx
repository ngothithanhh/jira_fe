'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { Field, TextInput } from '@/components/project-ui/kit';
import { isCandidatePrefix } from '../members/contract';
import { useMemberSuggestions } from '../members/queries';

export function RecipientEmailField({ actor, projectId, email, setEmail, disabled }: {
  actor: number;
  projectId: number;
  email: string;
  setEmail: (email: string) => void;
  disabled: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const prefix = email.trim().toLowerCase();
  const lookup = !disabled && open && isCandidatePrefix(prefix) ? prefix : null;
  const [debounced, setDebounced] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(lookup), 250);
    return () => clearTimeout(timer);
  }, [lookup]);
  const activeLookup = lookup === debounced ? lookup : null;
  const suggestions = useMemberSuggestions(actor, projectId, activeLookup);
  const matches = activeLookup ? suggestions.data ?? [] : [];

  function select(value: string) {
    setEmail(value);
    setOpen(false);
    setFocusedIndex(-1);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (!matches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? focusedIndex + 1 : focusedIndex < 0 ? matches.length - 1 : focusedIndex - 1;
      setFocusedIndex((next + matches.length) % matches.length);
    } else if (event.key === 'Enter' && matches[focusedIndex]) {
      event.preventDefault();
      select(matches[focusedIndex].email);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setFocusedIndex(-1);
    }
  }

  return <div>
    <Field label="Email người nhận" required>{(props) => <TextInput {...props} type="email" autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={matches.length > 0}
      aria-controls={matches.length ? listId : undefined}
      aria-activedescendant={matches[focusedIndex] ? listId + '-' + focusedIndex : undefined}
      required maxLength={100} value={email} disabled={disabled} onKeyDown={handleKey}
      onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); setFocusedIndex(-1); }}
      onChange={(event) => { setEmail(event.target.value); setOpen(true); setFocusedIndex(-1); }} />}</Field>
    {open && !disabled && prefix.length < 3 && <p className="mt-1 text-xs text-[#6b778c]">
      Nhập ít nhất 3 ký tự đầu của email để xem gợi ý.
    </p>}
    {activeLookup && !matches.length && <p role="status" className="mt-1 text-xs text-[#6b778c]">
      {suggestions.isError ? 'Không tải được gợi ý. Bạn vẫn có thể nhập đầy đủ email.'
        : suggestions.isFetching ? 'Đang tìm người nhận…' : 'Không có tài khoản phù hợp. Bạn vẫn có thể nhập đầy đủ email.'}
    </p>}
    {matches.length > 0 && <div id={listId} role="listbox" aria-label="Email gợi ý"
      className="mt-1 max-h-56 overflow-auto rounded border border-[#dfe1e6] bg-white py-1 shadow-sm">
      {matches.map(({ email: address, fullName }, index) => <button key={address} id={listId + '-' + index}
        type="button" role="option" tabIndex={-1} aria-selected={focusedIndex === index}
        className={'block w-full break-all px-3 py-2 text-left text-sm hover:bg-[#ebecf0] ' + (focusedIndex === index ? 'bg-[#ebecf0]' : '')}
        onMouseDown={(event) => event.preventDefault()} onClick={() => select(address)}>
        {fullName && <span className="block font-medium">{fullName}</span>}
        <span className="text-[#42526e]">{address}</span>
      </button>)}
    </div>}
  </div>;
}
