import { StatusCategoria } from '../types/domain';

interface StatusBadgeProps {
  label: string;
  categoria: StatusCategoria;
}

const STYLE_BY_CAT: Record<StatusCategoria, string> = {
  quitado: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  faltando_1: 'bg-teal-50 text-teal-800 border-teal-200',
  parcial: 'bg-sky-50 text-sky-900 border-sky-200',
  sem_pagto: 'bg-amber-50 text-amber-900 border-amber-200',
  atrasado: 'bg-rose-50 text-rose-800 border-rose-200',
  devolvido: 'bg-slate-100 text-slate-600 border-slate-300',
  disponivel: 'bg-white text-slate-500 border-dashed border-slate-300',
};

export function StatusBadge({ label, categoria }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STYLE_BY_CAT[categoria]}`}
    >
      {label}
    </span>
  );
}

