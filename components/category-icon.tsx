import { Camera, GraduationCap, Hammer, Laptop, Scissors, Trophy, type LucideProps } from 'lucide-react';
import type { CATEGORIES } from '@/lib/options.ts';

const ICONS: Record<(typeof CATEGORIES)[number], typeof Laptop> = {
  'Digital and tech': Laptop,
  Creative: Camera,
  Trades: Hammer,
  Services: Scissors,
  'Business and education': GraduationCap,
  'Sports and performance': Trophy,
};

export function CategoryIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Hammer;
  return <Icon aria-hidden size={24} {...props} />;
}
