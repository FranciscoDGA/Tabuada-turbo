import { BarChart3, Grid2x2, Home, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';

export type NavTab = 'home' | 'selection' | 'performance' | 'achievements';

interface BottomNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
}

interface NavItem {
  id: NavTab;
  label: string;
  icon: (active: boolean) => ReactNode;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'home',
    label: 'Início',
    icon: (active) => <Home className="h-6 w-6" strokeWidth={active ? 2.6 : 2} />,
  },
  {
    id: 'selection',
    label: 'Treinar',
    icon: (active) => <Grid2x2 className="h-6 w-6" strokeWidth={active ? 2.6 : 2} />,
  },
  {
    id: 'performance',
    label: 'Desempenho',
    icon: (active) => <BarChart3 className="h-6 w-6" strokeWidth={active ? 2.6 : 2} />,
  },
  {
    id: 'achievements',
    label: 'Conquistas',
    icon: (active) => <Trophy className="h-6 w-6" strokeWidth={active ? 2.6 : 2} />,
  },
];

export function BottomNav({ activeTab, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-slate-200/90 bg-white/95 backdrop-blur-md safe-pb"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 pt-1.5">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={[
                'touch-target flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-xs font-extrabold transition-colors',
                active
                  ? 'bg-[#2457D6]/10 text-[#2457D6]'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800',
              ].join(' ')}
            >
              {item.icon(active)}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
