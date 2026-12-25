import type { Metadata } from 'next';
import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { logoutAction } from './actions.ts';
import { Logo } from '@/components/logo.tsx';
import { NavLink } from '@/components/nav-link.tsx';
import { currentUser } from '@/lib/session.ts';
import { showHirePage } from '@/lib/site.ts';
import './globals.css';

const heading = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-heading' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: { default: 'Workers Universe: paid work for young talent', template: '%s | Workers Universe' },
  description: 'Show what you can do and apply for paid work in Nigeria. Free for workers aged 18 and over.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  const hire = showHirePage();
  const links: [string, string][] =
    user?.role === 'admin'
      ? [['/admin', 'Opportunities'], ['/admin/workers', 'Workers']]
      : user
        ? [['/opportunities', 'Find work'], ['/dashboard', 'Applications'], ['/profile', 'Profile']]
        : [['/opportunities', 'Find work'], ...(hire ? [['/hire', 'Hire talent'] as [string, string]] : []), ['/login', 'Log in']];

  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 px-5 py-2">
            <Link href={user?.role === 'admin' ? '/admin' : '/'} className="py-2 max-sm:pb-0">
              <Logo />
            </Link>
            <nav aria-label="Main" className="-ml-1.5 flex flex-wrap items-center">
              {links.map(([href, label]) => (
                <NavLink key={href} href={href}>{label}</NavLink>
              ))}
              {user ? (
                <form action={logoutAction}>
                  <button className="px-1.5 py-2.5 font-semibold text-soft hover:text-royal max-sm:text-[15px] sm:px-3">Log out</button>
                </form>
              ) : (
                <Link href="/signup" className="btn ml-2 max-sm:hidden">Join as a worker</Link>
              )}
            </nav>
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="on-dark bg-night text-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-start justify-between gap-8 px-5 py-10">
            <div>
              <Logo dark />
              <p className="mt-3 max-w-xs text-[#d6c8f5]">Paid work for young talent in Nigeria. Workers never pay to apply or to get a job here.</p>
            </div>
            <ul className="font-semibold">
              <li><Link href="/opportunities" className="inline-block py-1.5 hover:underline">Find work</Link></li>
              {hire && <li><Link href="/hire" className="inline-block py-1.5 hover:underline">Hire talent</Link></li>}
              {!user && <li><Link href="/signup" className="inline-block py-1.5 hover:underline">Join as a worker</Link></li>}
            </ul>
          </div>
        </footer>
      </body>
    </html>
  );
}
