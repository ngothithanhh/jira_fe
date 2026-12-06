import { ChevronDown, ChevronRight } from 'lucide-react';

export function IssueChildrenToggle({ issueKey, expanded, toggle }: {
  issueKey: string;
  expanded: boolean;
  toggle: () => void;
}) {
  return <button type="button" aria-expanded={expanded}
    aria-label={expanded ? 'Thu gọn công việc con của ' + issueKey : 'Mở công việc con của ' + issueKey}
    className="inline-grid size-6 shrink-0 place-items-center rounded text-[#42526e] hover:bg-[#ebecf0] focus-visible:outline focus-visible:outline-[#0052cc]"
    onClick={toggle}>
    {expanded ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
  </button>;
}
