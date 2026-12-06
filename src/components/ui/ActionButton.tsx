import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'success' | 'warning' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'md' | 'lg' | 'xl';

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2457D6] hover:bg-[#2F64E5] active:bg-[#1B42A8] text-white border-b-4 border-[#15358A] active:border-b-0 active:translate-y-1 shadow-md shadow-[#2457D6]/25',
  success:
    'bg-[#20B981] hover:bg-[#28C98F] active:bg-[#189869] text-white border-b-4 border-[#127A54] active:border-b-0 active:translate-y-1 shadow-md shadow-[#20B981]/25',
  warning:
    'bg-gradient-to-b from-[#FFC928] to-[#FFB31A] hover:from-[#FFD24C] hover:to-[#FFC038] active:bg-[#FF8738] text-slate-950 border-b-4 border-[#D97706] active:border-b-0 active:translate-y-1 shadow-md shadow-[#FF8738]/25',
  secondary:
    'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 border-2 border-slate-200 border-b-4 border-b-slate-300 active:border-b-2 active:translate-y-0.5',
  danger:
    'bg-rose-500 hover:bg-rose-400 active:bg-rose-600 text-white border-b-4 border-rose-700 active:border-b-0 active:translate-y-1',
  ghost:
    'bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 border-2 border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[48px] px-4 py-2.5 text-base rounded-2xl',
  lg: 'min-h-[56px] px-5 py-3.5 text-lg rounded-2xl',
  xl: 'min-h-[64px] px-6 py-4 text-xl rounded-3xl',
};

export function ActionButton({
  variant = 'primary',
  size = 'lg',
  fullWidth = false,
  className = '',
  disabled = false,
  children,
  type = 'button',
  ...rest
}: ActionButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'touch-target inline-flex items-center justify-center gap-2.5 font-extrabold transition-all duration-100',
        'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2457D6]/40',
        'disabled:opacity-50 disabled:pointer-events-none disabled:translate-y-0',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
