'use client';

import { FileText, ImagePlus, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { StoredFile } from '@/lib/files.ts';
import { MAX_FILE_BYTES, MAX_WORK_PHOTOS, type FileKind } from '@/lib/options.ts';

/** Redraws a photo smaller, as a JPEG. This saves data and drops hidden details such as where it was taken. */
async function shrink(file: File, square: boolean) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    const side = Math.min(w, h);
    const [sw, sh] = square ? [side, side] : [w, h];
    const scale = Math.min(1, (square ? 512 : 1600) / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('empty');
    return blob;
  } catch {
    throw new Error(`“${file.name}” could not be read. Try a JPG or PNG photo.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function send(kind: FileKind, file: File) {
  if (kind === 'cv' && file.size > MAX_FILE_BYTES) throw new Error('That CV is too big. The limit is 4 MB.');
  const body = kind === 'cv' ? file : await shrink(file, kind === 'photo');
  const response = await fetch(`/api/files?${new URLSearchParams({ kind, name: file.name })}`, {
    method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' },
  });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? 'That did not upload. Check your connection and try again.');
}

/** Photo, CV and work photos. Each one saves by itself, separately from the form around it. */
export function FileManager({ files }: { files: StoredFile[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [refreshing, startTransition] = useTransition();
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const photo = files.find((f) => f.kind === 'photo');
  const cv = files.find((f) => f.kind === 'cv');
  const work = files.filter((f) => f.kind === 'work');
  const locked = Boolean(busy) || refreshing;

  async function run(label: string, done: string, task: () => Promise<void>) {
    setBusy(label);
    setMessage(null);
    try {
      await task();
      setMessage({ bad: false, text: done });
    } catch (error) {
      const offline = error instanceof TypeError; // What fetch throws when there is no connection.
      setMessage({ bad: true, text: offline ? 'That did not work. Check your connection and try again.' : (error as Error).message });
    } finally {
      setBusy('');
      startTransition(() => router.refresh());
    }
  }

  const upload = (kind: FileKind, chosen: File[]) => {
    const room = kind === 'work' ? MAX_WORK_PHOTOS - work.length : 1;
    if (chosen.length > room) return setMessage({ bad: true, text: `You can add ${room} more. Choose fewer photos.` });
    return run('Uploading…', kind === 'cv' ? 'CV added.' : kind === 'photo' ? 'Photo added.' : 'Work photos added.', async () => {
      for (const file of chosen) await send(kind, file);
    });
  };
  const remove = (file: StoredFile) =>
    run('Removing…', 'Removed.', async () => {
      const response = await fetch(`/api/files/${file.id}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 404) throw new Error('That was not removed. Try again.');
      status.current?.focus(); // The button that was clicked is about to go.
    });

  const picker = (kind: FileKind, label: string) => (
    <label className={`btn-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-royal ${locked ? 'opacity-60' : ''}`}>
      {label}
      <input
        type="file" className="sr-only" data-kind={kind} disabled={locked} multiple={kind === 'work'} accept={kind === 'cv' ? 'application/pdf,.pdf' : 'image/*'}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          event.target.value = ''; // So the same file can be chosen again.
          if (chosen.length) upload(kind, chosen);
        }}
      />
    </label>
  );
  const remover = (file: StoredFile, label: string) => (
    <button type="button" className="link min-h-11 px-1 disabled:opacity-60" disabled={locked} aria-label={label} onClick={() => remove(file)}>Remove</button>
  );

  return (
    <section aria-labelledby="files-title" className="space-y-6 border-y border-line py-6">
      <div>
        <h2 id="files-title" className="text-xl">Photos and CV (optional)</h2>
        <p className="mt-1 text-sm text-soft">These save as soon as you add them. Only you and the Workers Universe team can open them.</p>
      </div>
      <div className="flex items-center gap-4">
        {photo ? <img src={`/api/files/${photo.id}`} alt="Your profile photo" width={80} height={80} className="size-20 rounded-full object-cover" /> : <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-lilac text-royal"><UserRound size={32} aria-hidden /></span>}
        <div>
          <h3 className="font-sans">Profile photo</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">{picker('photo', photo ? 'Change photo' : 'Add photo')}{photo && remover(photo, 'Remove profile photo')}</div>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <span className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-lilac text-royal"><FileText size={32} aria-hidden /></span>
        <div className="min-w-0">
          <h3 className="font-sans">CV</h3>
          {cv ? <a className="link wrap-anywhere" href={`/api/files/${cv.id}`}>{cv.name}</a> : <p className="text-sm text-soft">A PDF, up to 4 MB.</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-3">{picker('cv', cv ? 'Change CV' : 'Add CV')}{cv && remover(cv, 'Remove CV')}</div>
        </div>
      </div>
      <div>
        <h3 className="font-sans">Photos of your work ({work.length} of {MAX_WORK_PHOTOS})</h3>
        {!!work.length && (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {work.map((f, i) => (
              <li key={f.id}>
                <a href={`/api/files/${f.id}`} target="_blank"><img src={`/api/files/${f.id}`} alt={`Your work, photo ${i + 1}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a>
                {remover(f, `Remove work photo ${i + 1}`)}
              </li>
            ))}
          </ul>
        )}
        {work.length < MAX_WORK_PHOTOS && <div className="mt-3 flex items-center gap-3">{picker('work', 'Add work photos')}<ImagePlus size={22} className="text-royal" aria-hidden /></div>}
      </div>
      <p ref={status} tabIndex={-1} role="status" className={`font-semibold empty:hidden ${message?.bad ? 'text-bad' : busy ? 'text-soft' : 'text-good'}`}>{busy || message?.text}</p>
    </section>
  );
}
