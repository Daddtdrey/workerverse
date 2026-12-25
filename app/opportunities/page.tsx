import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Field, OpportunityList, Select } from '@/components/ui.tsx';
import { getDb } from '@/lib/db.ts';
import { listOpen } from '@/lib/opportunities.ts';
import { CATEGORIES, JOB_TYPES } from '@/lib/options.ts';
import { one } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Find work' };

export default async function Opportunities({ searchParams }: PageProps<'/opportunities'>) {
  const query = await searchParams;
  const filter = { q: one(query.q), category: one(query.category), type: one(query.type), area: one(query.area) };
  const items = await listOpen(await getDb(), filter);
  const filtered = Object.values(filter).some(Boolean);
  return (
    <>
      <section className="bg-royal-deep text-white">
        <div className="mx-auto max-w-5xl px-5 pt-10 pb-24 sm:pt-14">
          <h1>Find work</h1>
          <p className="mt-3 text-lg">Every listing shows the pay. Applying is free.</p>
        </div>
      </section>
    <div className="mx-auto -mt-16 w-full max-w-5xl px-5 pb-14">
      <form key={JSON.stringify(filter)} className="panel grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
        <Field label="Search" name="q" type="search" defaultValue={filter.q} />
        <Field label="Area" name="area" defaultValue={filter.area} />
        <Select label="Talent" name="category" options={CATEGORIES} empty="All talents" defaultValue={filter.category} />
        <Select label="Job type" name="type" options={JOB_TYPES} empty="All types" defaultValue={filter.type} />
        <button className="btn">Search</button>
      </form>
      <div className="mt-8">
        {items.length ? (
          <OpportunityList items={items} />
        ) : filtered ? (
          <Empty title="Nothing matches that search">
            <p>Try fewer filters, or <Link className="link" href="/opportunities">see all open work</Link>.</p>
          </Empty>
        ) : (
          <Empty title="No work is open right now">
            <p>New opportunities appear here as soon as we post them.</p>
          </Empty>
        )}
      </div>
    </div>
    </>
  );
}
