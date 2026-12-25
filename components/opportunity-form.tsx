import { opportunityAction } from '@/app/actions.ts';
import type { getOpportunityForAdmin } from '@/lib/opportunities.ts';
import { CATEGORIES, JOB_TYPES, OPPORTUNITY_STATUSES } from '@/lib/options.ts';
import { ActionForm } from './form.tsx';
import { Field, Select, TextArea } from './ui.tsx';

export function OpportunityForm({ item }: { item?: Awaited<ReturnType<typeof getOpportunityForAdmin>> }) {
  return (
    <ActionForm action={opportunityAction} submit={item ? 'Save changes' : 'Save opportunity'}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Field label="Title" name="title" maxLength={120} defaultValue={item?.title} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Select label="Type of talent" name="category" options={CATEGORIES} empty="Choose one" defaultValue={item?.category} />
        <Select label="Job type" name="job_type" options={JOB_TYPES} empty="Choose one" defaultValue={item?.job_type} />
        <Field label="Area" hint="For example: Yaba, Lagos" name="area" maxLength={100} defaultValue={item?.area} />
        <Field label="Pay" hint="For example: ₦15,000 a day" name="pay" maxLength={100} defaultValue={item?.pay} />
      </div>
      <Field label="Hours or dates" name="hours" maxLength={200} defaultValue={item?.hours} />
      <TextArea label="Description" name="description" rows={7} maxLength={5000} defaultValue={item?.description} />
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="beginner_friendly" defaultChecked={!!item?.beginner_friendly} className="size-5 accent-royal" />
        Open to beginners
      </label>
      <TextArea label="Private employer note" hint="Name, phone, what was agreed. Workers never see this." name="employer_note" maxLength={2000} defaultValue={item?.employer_note} />
      <Select label="Status" name="status" options={OPPORTUNITY_STATUSES} defaultValue={item?.status ?? 'open'} />
    </ActionForm>
  );
}
