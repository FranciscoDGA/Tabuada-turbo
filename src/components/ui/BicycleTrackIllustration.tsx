export interface BicycleTrackIllustrationProps {
  progressPercent: number;
}

export function BicycleTrackIllustration({ progressPercent }: BicycleTrackIllustrationProps) {
  const clamped = Math.max(4, Math.min(96, progressPercent));
  const bikeX = 24 + (clamped / 100) * 268;

  return (
    <svg
      viewBox="0 0 340 124"
      className="h-auto w-full"
      role="img"
      aria-label={`Bicicleta percorrendo a trilha de treinamento com ${progressPercent}% de progresso`}
    >
      <defs>
        <linearGradient id="skyTrack" x1="0" y1="0" x2="340" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="340" height="124" rx="20" fill="url(#skyTrack)" />

      {/* Colinas suaves ao fundo */}
      <path d="M0 98 Q75 68 155 92 T340 84 L340 124 L0 124 Z" fill="#BFDBFE" opacity="0.65" />

      {/* Estrada / Trilha */}
      <rect x="20" y="88" width="300" height="12" rx="6" fill="#CBD5E1" />
      <rect
        x="20"
        y="88"
        width={Math.max(14, (clamped / 100) * 300)}
        height="12"
        rx="6"
        fill="#2563EB"
      />

      {/* Marcos na pista */}
      {[20, 95, 170, 245, 314].map((cx) => (
        <circle
          key={cx}
          cx={cx}
          cy="94"
          r="5"
          fill={bikeX >= cx ? '#FACC15' : '#94A3B8'}
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      ))}

      {/* Bandeira Olímpica de Chegada */}
      <g transform="translate(310, 44)">
        <rect x="0" y="0" width="3.5" height="44" rx="1.5" fill="#1E293B" />
        <path d="M3.5 2 L24 8 L3.5 16 Z" fill="#F59E0B" />
      </g>

      {/* Bicicleta posicionada no progresso real */}
      <g transform={`translate(${bikeX - 24}, 42)`}>
        {/* Roda traseira */}
        <circle cx="10" cy="36" r="10" fill="none" stroke="#1D4ED8" strokeWidth="3.5" />
        <circle cx="10" cy="36" r="2.2" fill="#1D4ED8" />
        {/* Roda dianteira */}
        <circle cx="38" cy="36" r="10" fill="none" stroke="#1D4ED8" strokeWidth="3.5" />
        <circle cx="38" cy="36" r="2.2" fill="#1D4ED8" />
        {/* Quadro */}
        <path
          d="M10 36 L20 22 L33 22 L23 36 Z M20 22 L17 16 M33 22 L38 36 M33 22 L31 14 L37 14"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Selim */}
        <path d="M13 16 L21 16" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}
