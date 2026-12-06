import { Zap } from 'lucide-react';
import { getLevelConfig } from '../../core/levels';
import type { LevelNumber } from '../../core/types';

const LEVEL_STYLES: Record<LevelNumber, string> = {
  1: 'bg-sky-100 text-sky-800 border-sky-300',
  2: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  3: 'bg-amber-100 text-amber-900 border-amber-300',
  4: 'bg-rose-100 text-rose-800 border-rose-300',
};

export interface LevelBadgeProps {
  level: LevelNumber;
  compact?: boolean;
}

export function LevelBadge({ level, compact = false }: LevelBadgeProps) {
  const config = getLevelConfig(level);
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border-2 font-extrabold',
        compact ? 'px-2.5 py-0.5 text-xs' : 'px-3.5 py-1 text-sm',
        LEVEL_STYLES[level],
      ].join(' ')}
    >
      <Zap className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      <span>
        {config.shortLabel} • {config.timeLimitSeconds}s
      </span>
    </span>
  );
}
