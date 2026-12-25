import type { Metadata } from 'next';
import { OpportunityForm } from '@/components/opportunity-form.tsx';
import { requireAdmin } from '@/lib/session.ts';

export const metadata: Metadata = { title: 'Post an opportunity' };

export default async function NewOpportunity() {
  await requireAdmin();
  return (
    <div className="page-narrow">
      <h1 className="mb-8">Post an opportunity</h1>
      <OpportunityForm />
    </div>
  );
}
