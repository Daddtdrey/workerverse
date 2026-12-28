import type { Metadata } from 'next';
import { profileAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { FileManager } from '@/components/file-manager.tsx';
import { Field, Select, TextArea } from '@/components/ui.tsx';
import { getProfile } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { listFiles } from '@/lib/files.ts';
import { AVAILABILITY, CATEGORIES } from '@/lib/options.ts';
import { requireWorker } from '@/lib/session.ts';
import { one } from '@/lib/site.ts';
import { storageReady } from '@/lib/storage.ts';

export const metadata: Metadata = { title: 'My profile' };

export default async function ProfilePage({ searchParams }: PageProps<'/profile'>) {
  const user = await requireWorker();
  const db = await getDb();
  const [profile, files] = await Promise.all([getProfile(db, user.id), listFiles(db, user.id)]);
  return (
    <div className="page-narrow">
      <h1>{profile ? 'My profile' : `Welcome, ${user.name.split(' ')[0]}`}</h1>
      <p className="mt-3 mb-8 text-soft">
        {profile ? '' : 'Tell us what you can do. '}Only the Workers Universe team can see your profile.
      </p>
      <ActionForm action={profileAction} submit="Save profile">
        <input type="hidden" name="next" value={one((await searchParams).next)} />
        <fieldset>
          <legend className="label">Type of talent</legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {CATEGORIES.map((c) => (
              <label key={c} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="categories" value={c} defaultChecked={profile?.categories.includes(c)} className="size-5 accent-royal" />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="What can you do?" hint="For example: braiding, bridal makeup, wig fitting" name="skills" maxLength={300} defaultValue={profile?.skills} />
        <TextArea label="About you (optional)" name="bio" maxLength={1000} defaultValue={profile?.bio} />
        <TextArea label="Links to your work (optional)" hint="Instagram, YouTube, a portfolio. One per line, up to 5." name="links" rows={3} defaultValue={profile?.links.join('\n')} />
        {storageReady() && <FileManager files={files} />}
        <Field label="Town or area" hint="For example: Yaba, Lagos" name="area" maxLength={100} defaultValue={profile?.area} />
        <Select label="When can you work?" name="availability" options={AVAILABILITY} empty="Choose one" defaultValue={profile?.availability} />
        <Field label="Expected pay (optional)" hint="For example: ₦15,000 a day" name="expected_pay" maxLength={100} defaultValue={profile?.expected_pay} />
        <Field label="Phone number" hint="A Nigerian mobile number, like 0803 123 4567. We’ll use it if you’re chosen." name="phone" type="tel" autoComplete="tel" defaultValue={profile?.phone} />
      </ActionForm>
    </div>
  );
}
