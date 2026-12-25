import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { contactDetails, showHirePage } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Hire talent' };

export default function Hire() {
  if (!showHirePage()) notFound();
  const { email, phone, whatsapp } = contactDetails();
  return (
    <div className="page-narrow">
      <h1>Hire young talent</h1>
      <p className="mt-4 text-lg">Contact us with what you need. We post the work, review the applicants and introduce you to the right person.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {whatsapp && <a className="btn" href={`https://wa.me/${whatsapp}`}>Message us on WhatsApp</a>}
        {phone && <a className="btn-quiet" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {phone}</a>}
        {email && <a className="btn-quiet" href={`mailto:${email}`}>Email {email}</a>}
      </div>
      <h2 className="mt-12">What to tell us</h2>
      <ul className="mt-4 list-disc space-y-2 pl-5">
        <li>The work you need done</li>
        <li>Where it is, and the dates or hours</li>
        <li>How much you will pay</li>
        <li>Your name or business, and how to reach you</li>
      </ul>
    </div>
  );
}
