'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({ href, children }: { href: string; children: string }) {
  const path = usePathname();
  const current = path === href || (href !== '/admin' && path.startsWith(`${href}/`)) || (href === '/admin' && path.startsWith('/admin/opportunities'));
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className="border-b-2 border-transparent px-1.5 py-2.5 font-semibold hover:text-royal aria-[current=page]:border-royal aria-[current=page]:text-royal max-sm:text-[15px] sm:px-3"
    >
      {children}
    </Link>
  );
}
