import { Banknote, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import type { Opportunity } from '@/lib/opportunities.ts';
import { CategoryIcon } from './category-icon.tsx';

export function Field({ label, hint, name, ...props }: { label: string; hint?: string; name: string } & ComponentProps<'input'>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {hint && <span className="hint">{hint}</span>}
      <input id={name} name={name} className="field" {...props} />
    </div>
  );
}

export function TextArea({ label, hint, name, ...props }: { label: string; hint?: string; name: string } & ComponentProps<'textarea'>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {hint && <span className="hint">{hint}</span>}
      <textarea id={name} name={name} rows={4} className="field" {...props} />
    </div>
  );
}

export function Select({
  label, name, options, empty, ...props
}: { label: string; name: string; options: readonly string[]; empty?: string } & ComponentProps<'select'>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} className="field" {...props}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
      </select>
    </div>
  );
}

const STATUS: Record<string, [string, string]> = {
  submitted: ['Sent', 'bg-mist text-ink'],
  shortlisted: ['Shortlisted', 'bg-[#fff1c9] text-ink'],
  accepted: ['Accepted', 'bg-[#e6f4ec] text-good'],
  declined: ['Not selected', 'bg-mist text-soft'],
  withdrawn: ['Withdrawn', 'bg-mist text-soft'],
  draft: ['Draft', 'bg-[#fff1c9] text-ink'],
  open: ['Open', 'bg-[#e6f4ec] text-good'],
  closed: ['Closed', 'bg-mist text-soft'],
};

export function Status({ value }: { value: string }) {
  const [label, style] = STATUS[value];
  return <span className={`inline-block rounded-md px-2.5 py-1 text-sm font-semibold ${style}`}>{label}</span>;
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-6 py-12">
      <h2>{title}</h2>
      <div className="mt-2 max-w-prose text-soft">{children}</div>
    </div>
  );
}

export function OpportunityList({ items }: { items: Opportunity[] }) {
  return (
    <ul className="space-y-4">
      {items.map((o) => (
        <li key={o.id} className="panel group relative flex gap-4 transition-colors hover:border-royal sm:gap-5">
          <span className="icon-tile max-sm:hidden"><CategoryIcon name={o.category} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="text-xl wrap-anywhere">
              <Link href={`/opportunities/${o.id}`} className="after:absolute after:inset-0 after:rounded-2xl group-hover:text-royal">
                {o.title}
              </Link>
            </h3>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-soft">
              <Fact icon={<Banknote size={18} aria-hidden />}><strong className="text-ink">{o.pay}</strong></Fact>
              <Fact icon={<MapPin size={18} aria-hidden />}>{o.area}</Fact>
              <Fact icon={<Clock size={18} aria-hidden />}>{o.job_type}</Fact>
            </ul>
            {!!o.beginner_friendly && <p className="mt-3 inline-block rounded-md bg-[#e6f4ec] px-2.5 py-1 text-sm font-semibold text-good">Open to beginners</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <li className="flex min-w-0 items-center gap-1.5 wrap-anywhere"><span className="shrink-0">{icon}</span>{children}</li>;
}
