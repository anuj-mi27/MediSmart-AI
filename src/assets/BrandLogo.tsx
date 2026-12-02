import { cn } from '../utils/cn';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
  className?: string;
}

export function BrandLogo({ variant = 'dark', size = 'md', className }: BrandLogoProps) {
  const isLightText = variant === 'light';

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'relative flex items-center justify-center rounded-lg border transition-colors',
          size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
          isLightText
            ? 'border-teal-400/30 bg-teal-500/15 text-teal-300'
            : 'border-teal-700/15 bg-teal-600 text-white shadow-xs'
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M10.5 4.5H13.5V9.5H18.5V12.5H13.5V17.5H10.5V12.5H5.5V9.5H10.5V4.5Z"
            fill="currentColor"
          />
          <circle cx="19" cy="5.5" r="2" fill={isLightText ? '#5EEAD4' : '#99F6E4'} />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-display font-bold tracking-tight',
            size === 'sm' ? 'text-base' : 'text-lg',
            isLightText ? 'text-white' : 'text-slate-900'
          )}
        >
          MediSmart <span className={isLightText ? 'text-teal-300' : 'text-teal-600'}>AI</span>
        </span>
      </span>
    </span>
  );
}
