interface LogoProps {
  dark?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  markOnly?: boolean;
}

const HEIGHT_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-12',
};

export function LogoMedAssist({
  dark = false,
  subtitle,
  size = 'md',
  markOnly = false,
}: LogoProps) {
  const src = markOnly
    ? '/images/logo-mark.png'
    : dark
      ? '/images/logo-medassist-dark.png'
      : '/images/logo-medassist.png';

  return (
    <div className="inline-flex flex-col items-start select-none">
      <img
        src={src}
        alt="MedAssist+ — La santé partout et pour tous"
        className={`${HEIGHT_CLASS[size]} w-auto object-contain`}
      />
      {subtitle && (
        <span
          className={`mt-1 text-[10px] font-bold tracking-[0.16em] uppercase ${
            dark ? 'text-white/65' : 'text-[#0A1633]/60'
          }`}
        >
          {subtitle}
        </span>
      )}
    </div>
  );
}
