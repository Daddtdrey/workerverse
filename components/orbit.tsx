import { UserRound } from 'lucide-react';
import { CATEGORIES } from '@/lib/options.ts';
import { CategoryIcon } from './category-icon.tsx';

/** One worker with every kind of talent circling them: the "universe" in the name. Decorative. */
export function Orbit() {
  return (
    <svg viewBox="0 0 440 440" aria-hidden="true" className="mx-auto w-full max-w-md max-md:max-w-72">
      <g fill="none" stroke="#fff">
        <circle cx="220" cy="220" r="105" strokeOpacity=".2" strokeWidth="1.5" />
        <circle cx="220" cy="220" r="172" strokeOpacity=".35" strokeWidth="1.5" />
      </g>
      <circle cx="220" cy="220" r="62" fill="#ffc533" />
      <UserRound x="186" y="186" width="68" height="68" color="#2a0d63" strokeWidth={1.75} />
      <g className="orbit-ring">
        {CATEGORIES.map((name, i) => {
          const angle = (i / CATEGORIES.length) * 2 * Math.PI - Math.PI / 2;
          const x = Math.round(220 + 172 * Math.cos(angle));
          const y = Math.round(220 + 172 * Math.sin(angle));
          return (
            <g key={name} className="orbit-item">
              <circle cx={x} cy={y} r="38" fill="#fff" />
              <CategoryIcon name={name} x={x - 18} y={y - 18} width="36" height="36" color="#5a27b8" strokeWidth={1.75} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
