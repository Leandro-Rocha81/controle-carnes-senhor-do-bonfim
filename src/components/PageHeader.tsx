import { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  dark?: boolean;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
  dark = false,
}: PageHeaderProps) {
  return (
    <header
      className={`rounded-2xl border overflow-hidden ${
        dark
          ? 'border-[#3d241e] bg-[#231512] text-[#faf6f0]'
          : 'border-[#eadfd3] bg-white text-[#2b1410]'
      }`}
    >
      <div className="h-1 w-full bg-gradient-to-r from-[#9e321c] via-[#d6942a] to-[#f2cb16]" />
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          {eyebrow && (
            <p
              className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${
                dark ? 'text-[#f2cb16]' : 'text-[#9e321c]'
              }`}
            >
              {eyebrow}
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1
              className={`font-display text-xl font-bold leading-tight tracking-tight sm:text-2xl ${
                dark ? 'text-[#faf6f0]' : 'text-[#742010]'
              }`}
            >
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p
              className={`mt-1 text-xs leading-relaxed sm:text-sm ${
                dark ? 'text-[#d9c4b8]' : 'text-[#6b4c43]'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
