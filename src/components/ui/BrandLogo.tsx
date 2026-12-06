export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
}

export function BrandLogo({ size = 'md', subtitle }: BrandLogoProps) {
  const iconBox =
    size === 'sm'
      ? 'h-10 w-10 rounded-xl'
      : size === 'lg'
        ? 'h-14 w-14 rounded-2xl'
        : 'h-12 w-12 rounded-2xl';
  const titleSize =
    size === 'sm'
      ? 'text-xl'
      : size === 'lg'
        ? 'text-3xl sm:text-4xl'
        : 'text-2xl sm:text-3xl';

  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-[#2457D6] to-[#1B42A8] shadow-md shadow-[#2457D6]/25 ${iconBox}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" className="h-[72%] w-[72%]" fill="none">
          <path
            d="M17 21L43 47M43 21L17 47"
            stroke="#FFFFFF"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M47 8L38 22H45L41 34L54 19H46L50 8H47Z"
            fill="#FFC928"
            stroke="#FF8738"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <span className={`block font-display font-bold leading-tight text-slate-900 ${titleSize}`}>
          Tabuada <span className="text-[#2457D6]">Turbo</span>
        </span>
        {subtitle && (
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#2457D6]">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
