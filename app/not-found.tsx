import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page-narrow">
      <h1>We can’t find that page</h1>
      <p className="mt-3 mb-6 text-soft">It may have been removed, or the link may be wrong.</p>
      <Link className="btn" href="/opportunities">See open work</Link>
    </div>
  );
}
