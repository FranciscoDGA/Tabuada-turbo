import type { ReactNode } from 'react';

type CardTone = 'default' | 'blue' | 'amber' | 'emerald' | 'purple';

export interface CardProps {
  tone?: CardTone;
  className?: string;
  children: ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: 'bg-white border-2 border-slate-200/90 shadow-sm',
  blue: 'bg-gradient-to-br from-[#2457D6] to-[#1B42A8] text-white border-2 border-[#3C6EE8]/50 shadow-lg shadow-[#2457D6]/20',
  amber: 'bg-amber-50/90 border-2 border-[#FFC928]/80 shadow-sm',
  emerald: 'bg-emerald-50/90 border-2 border-[#20B981]/60 shadow-sm',
  purple: 'bg-violet-50/90 border-2 border-[#8B5CF6]/45 shadow-sm',
};

export function Card({ tone = 'default', className = '', children }: CardProps) {
  return (
    <div className={['rounded-3xl p-4 sm:p-5', TONE_CLASSES[tone], className].join(' ')}>
      {children}
    </div>
  );
}
