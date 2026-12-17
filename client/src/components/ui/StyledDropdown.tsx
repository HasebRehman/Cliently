import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export function StyledDropdown({ value, onChange, options, label, disabled = false, values, onValuesChange, portal = false, displayValue }: {
  value?: string; onChange?: (value: string) => void;
  values?: string[]; onValuesChange?: (values: string[]) => void;
  options: { value: string; label: string }[]; label: string; disabled?: boolean; portal?: boolean; displayValue?: string;
}) {
  const multiple = values !== undefined;
  const selected = (id: string) => multiple ? (id ? values.includes(id) : values.length === 0) : id === value;
  const summary = multiple ? (values.length ? options.filter((option) => values.includes(option.value)).map((option) => option.label).join(', ') : options.find((option) => !option.value)?.label || 'Unassigned') : options.find((option) => option.value === value)?.label || displayValue || 'Select...';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 224 });
  const toggle = () => {
    const bounds = ref.current?.getBoundingClientRect();
    if (portal && bounds) {
      const height = Math.min(224, options.length * 38 + 16);
      const above = window.innerHeight - bounds.bottom < height + 12 && bounds.top > height;
      setPosition({ top: above ? bounds.top - height - 6 : bounds.bottom + 6, left: bounds.left, width: bounds.width, maxHeight: above ? height : Math.max(80, Math.min(height, window.innerHeight - bounds.bottom - 16)) });
    }
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node) && !menuRef.current?.contains(event.target as Node)) setOpen(false); };
    const closeOnScroll = (event: Event) => { if (portal && !menuRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('scroll', closeOnScroll, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('scroll', closeOnScroll, true); };
  }, [open, portal]);
  const menu = <div ref={menuRef} style={portal ? { position: 'fixed', zIndex: 1000, ...position } : undefined} role="listbox" aria-multiselectable={multiple || undefined} aria-label={label} className={cn("p-1.5 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl", !portal && "absolute z-50 top-full left-0 right-0 mt-1.5")}>
      {options.map((option) => <button key={option.value} type="button" role="option" aria-selected={selected(option.value)} onClick={() => { if (multiple) { onValuesChange?.(!option.value ? [] : selected(option.value) ? values.filter((id) => id !== option.value) : [...values, option.value]); } else { onChange?.(option.value); setOpen(false); ref.current?.querySelector('button')?.focus(); } }} className={cn('w-full flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg text-xs my-0.5', selected(option.value) ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50')}><span className="truncate">{option.label}</span>{selected(option.value) && <Check className="w-4 h-4 shrink-0" />}</button>)}
    </div>;
  return <div ref={ref} className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node) && !menuRef.current?.contains(event.relatedTarget as Node)) setOpen(false); }} onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); } }}>
    <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={toggle} className={cn('w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white border rounded-xl text-xs font-medium text-slate-900 text-left focus:outline-none focus:ring-4 focus:ring-[#535C91]/15 disabled:opacity-50', open ? 'border-[#535C91] ring-4 ring-[#535C91]/15' : 'border-slate-300 hover:border-slate-400')}>
      <span title={summary} className="truncate text-slate-900">{summary}</span>
      <ChevronDown className={cn('w-4 h-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
    </button>
    {open && (portal ? createPortal(menu, document.body) : menu)}
  </div>;
}
