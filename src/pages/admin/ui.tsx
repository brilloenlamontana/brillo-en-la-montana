import { useEffect, useState, type ReactNode } from 'react';
import { getBonosSummary } from '@/game/challenges/bonos';
import type { MissionStep } from '@/game/challenges/types';
import type { AdminUserRecord } from '@/services/adminService';
import type { Grupo } from '@/services/periodoService';
import type { UserRole } from '@/store/authStore';
import { CARD, matchPeople, SECTION_TITLE, type BonusPart, type MissionGlance } from './format';

// Shared pieces of the admin dashboard: its colours and classes, the student's progress at a glance (bars, chips,
// missions), dialogs and menus. Every module (modules/*.tsx) builds on these, so the whole dashboard looks the same.

// One mission of a player in the list: its bar, how far it got and a line of detail. `titled` writes its name over it
// (the cards; in the table the column says it).
export function MissionBar({ mission, titled = false }: { mission: MissionGlance; titled?: boolean }) {
  const { title, locked, label, percent, completed, note } = mission;
  return (
    <div className="min-w-0">
      {titled && <p className="text-[11px] uppercase tracking-wide font-bold text-madera-500 mb-1">{title}</p>}
      {locked ? (
        <span className="text-xs text-madera-400 bg-papel-200 px-2.5 py-1 rounded-lg font-medium inline-block">Bloqueada</span>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs font-semibold mb-1">
            <span className={completed ? 'text-musgo-700 font-bold' : 'text-madera-700'}>{label}</span>
            <span className="text-madera-500">{percent}%</span>
          </div>
          <ProgressTrack percent={percent} completed={completed} />
        </>
      )}
      {note && <p className="text-[11px] text-madera-400 mt-1">{note}</p>}
    </div>
  );
}

export function ProgressTrack({ percent, completed, tall = false }: { percent: number; completed: boolean; tall?: boolean }) {
  return (
    <div className={`w-full bg-papel-300 ${tall ? 'h-2.5' : 'h-2'} rounded-full overflow-hidden`}>
      <div className={`h-full rounded-full transition-all duration-500 ${completed ? 'bg-musgo-500' : 'bg-oro-600'}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

// The player's Google picture (its address is kept on the profile when they sign in), or their initial while there is
// none or it cannot be loaded (Google's addresses expire and refuse requests that carry a referrer).
export function UserPhoto({ record, large = false }: { record: AdminUserRecord; large?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const size = large ? 'w-12 h-12 sm:w-14 sm:h-14 text-lg' : 'w-10 h-10 text-sm';
  return record.photoURL && failed !== record.photoURL ? (
    <img
      src={record.photoURL}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(record.photoURL ?? null)}
      className={`${size} rounded-full border-2 border-papel-400 object-cover shrink-0`}
    />
  ) : (
    <div className={`${size} rounded-full bg-madera-600 text-papel-100 flex items-center justify-center font-bold shrink-0`} aria-hidden="true">
      {(record.nombresApellidos || record.name || 'U').charAt(0).toUpperCase()}
    </div>
  );
}

export function RoleChip({ role }: { role: UserRole }) {
  if (role === 'docente') {
    return <span className="inline-block px-2.5 py-1 rounded-lg bg-oro-300/60 text-madera-800 font-bold text-xs uppercase tracking-wider whitespace-nowrap">Docente</span>;
  }
  return role === 'admin' ? (
    <span className="inline-block px-2.5 py-1 rounded-lg bg-madera-800 text-oro-300 font-bold text-xs uppercase tracking-wider whitespace-nowrap">Admin</span>
  ) : (
    <span className="inline-block px-2.5 py-1 rounded-lg bg-papel-200 text-madera-600 text-xs font-semibold whitespace-nowrap">Estudiante</span>
  );
}

export function ConsentChip({ signed }: { signed: boolean }) {
  return signed ? (
    <span className="inline-block px-3 py-1 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold whitespace-nowrap">Firmado</span>
  ) : (
    <span className="inline-block px-3 py-1 rounded-full bg-carmesi-claro text-carmesi text-xs font-bold whitespace-nowrap">Pendiente</span>
  );
}

// A named fact of a player's record (`wide` takes the whole row of its grid).
export function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-full' : ''}`}>
      <dt className="text-[11px] uppercase tracking-wide font-bold text-madera-400">{label}</dt>
      <dd className="font-semibold text-madera-800 mt-0.5 break-words">{children}</dd>
    </div>
  );
}

// The two bonuses of a player: one under the other in the table, side by side on a card.
export function UserBonuses({ record, row = false }: { record: AdminUserRecord; row?: boolean }) {
  const { bono1, bono2 } = getBonosSummary(record.progress);
  return (
    <div className={row ? 'flex flex-wrap gap-2' : 'flex flex-col items-center gap-1.5 min-w-0'}>
      <BonusChip label={row ? 'Bono 1 · Estatua' : 'Estatua'} title="Bono 1 · Estatua (anillo de oro)" part={bono1} />
      <BonusChip label={row ? 'Bono 2 · Hada' : 'Hada'} title="Bono 2 · Hada (amuleto)" part={bono2} />
    </div>
  );
}



// One bonus in the list: obtained (a check), under way (steps done) or not started (an empty circle). The name is
// always written whole; the state is the icon, so the chip fits a narrow column.
export function BonusChip({ label, title, part }: { label: string; title?: string; part: BonusPart }) {
  const state = part.completed ? 'Obtenido' : part.done > 0 ? `En curso: ${part.done} de ${part.total} pasos` : 'Sin empezar';
  const tone = part.completed ? 'bg-musgo-50 text-musgo-700 border-musgo-200' : part.done > 0 ? 'bg-oro-300/40 text-madera-700 border-oro-400' : 'bg-papel-200 text-madera-500 border-papel-300';
  return (
    <span title={`${title ?? label}: ${state}`} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap ${tone}`}>
      {part.completed ? (
        <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : part.done > 0 ? (
        <span className="tabular-nums">{part.done}/{part.total}</span>
      ) : (
        <span className="w-3 h-3 rounded-full border-2 border-current opacity-60 flex-shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
      <span className="sr-only">: {state}</span>
    </span>
  );
}

export type MissionSectionProps = {
  title: string;
  summary: { steps: MissionStep[]; done: number; total: number; percent: number; completed: boolean };
  unlocked: boolean;
  // Line under the progress bar.
  note: string;
  // Shown instead of the steps while it is locked.
  locked: string;
};

// A mission in the player's record: its title, how far it got and its steps.
export function MissionSection({ title, summary, unlocked, note, locked }: MissionSectionProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between mb-2.5 gap-x-2 gap-y-1.5">
        <h4 className={`${SECTION_TITLE} mb-0`}>{title}</h4>
        <span
          className={`text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap ${summary.completed ? 'bg-musgo-50 text-musgo-700' : unlocked ? 'bg-papel-200 text-madera-700' : 'bg-papel-200 text-madera-400'}`}
        >
          {summary.completed ? 'Completada' : unlocked ? `${summary.done} de ${summary.total} pasos (${summary.percent}%)` : 'Bloqueada'}
        </span>
      </div>
      {unlocked ? (
        <>
          <ProgressTrack percent={summary.percent} completed={summary.completed} tall />
          <p className="text-xs text-madera-500 mt-2 mb-3.5">{note}</p>
          <MissionSteps steps={summary.steps} />
        </>
      ) : (
        <p className="text-xs text-madera-500 bg-papel-100 p-3.5 rounded-xl border border-papel-300">{locked}</p>
      )}
    </div>
  );
}

// Steps of a mission in order, done ones checked.
export function MissionSteps({ steps }: { steps: MissionStep[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, index) => (
        <li key={step.id} className="flex items-start gap-3 p-3 rounded-2xl border border-papel-300 bg-papel-100">
          <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${step.done ? 'bg-musgo-200 text-musgo-700' : 'bg-papel-300 text-madera-500'}`}>
            {step.done ? '✓' : index + 1}
          </span>
          <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-madera-800 text-sm">{step.label}</p>
              <p className="text-xs text-madera-500">{step.detail}</p>
            </div>
            <span
              className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${step.done ? 'bg-musgo-50 text-musgo-700' : step.status === 'Rechazó la ayuda' ? 'bg-carmesi-claro text-carmesi' : 'bg-papel-200 text-madera-500'}`}
            >
              {step.status ?? (step.done ? 'Hecho' : 'Pendiente')}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

// A window of the dashboard over a dimmed page: a sheet from the bottom on phones, centred on wide screens.
export function DialogShell({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] bg-madera-900/70 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        className="bg-papel-50 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border-2 border-madera-600 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="p-4 sm:p-5 border-b border-papel-300 flex items-center justify-between gap-3 bg-papel-200">
          <h3 className="font-serif font-bold text-madera-800 text-lg sm:text-xl leading-tight">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full border-2 border-madera-600 text-madera-600 hover:bg-madera-600 hover:text-papel-100 transition cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-sm text-madera-700">{children}</div>
        <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-papel-300 bg-papel-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          {footer}
        </div>
      </div>
    </div>
  );
}


// An action of a row's ⋮ menu. Dangerous ones (red) go last, below a line.
export type MenuAction = { label: string; onClick: () => void; danger?: boolean };

// The ⋮ menu of a row (a student, a teacher): its actions, the dangerous ones last and apart. It is placed on the page
// (fixed), so the scroll of a table never cuts it.
export function ActionMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [at]);
  const choose = (action: () => void) => () => {
    setAt(null);
    action();
  };
  const safe = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);
  const item = (a: MenuAction, tone: string) => (
    <button key={a.label} role="menuitem" onClick={choose(a.onClick)} className={`w-full px-4 py-2.5 text-left font-semibold cursor-pointer ${tone}`}>
      {a.label}
    </button>
  );
  return (
    <>
      <button
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setAt(at ? null : { top: box.bottom + 6, right: window.innerWidth - box.right });
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={at !== null}
        className="shrink-0 w-9 h-9 rounded-xl text-madera-600 hover:bg-papel-200 flex items-center justify-center cursor-pointer"
      >
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {at && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAt(null)} />
          <div
            role="menu"
            style={{ top: at.top, right: at.right }}
            className="fixed z-50 w-56 py-1.5 bg-papel-50 rounded-xl border border-papel-400 shadow-[0_8px_24px_rgba(62,39,35,0.25)] text-sm text-left"
          >
            {safe.map((a) => item(a, 'text-madera-800 hover:bg-papel-200'))}
            {safe.length > 0 && danger.length > 0 && <div className="my-1.5 border-t border-papel-300" />}
            {danger.map((a) => item(a, 'text-carmesi hover:bg-carmesi-claro'))}
          </div>
        </>
      )}
    </>
  );
}

// The course groups of a student in the period, as small chips (750047C-01).
export function GruposChips({ grupos, center = false }: { grupos: Grupo[]; center?: boolean }) {
  return (
    <span className={`flex flex-wrap gap-1 ${center ? 'justify-center' : ''}`}>
      {grupos.map((g) => (
        <span key={g.id} className="px-2 py-0.5 rounded-md bg-papel-200 border border-papel-300 font-mono text-[11px] font-semibold text-madera-700 whitespace-nowrap">
          {g.codigo}-{g.grupo}
        </span>
      ))}
    </span>
  );
}


// The title of a module, its one-line purpose and, on the right, its main actions.
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4 sm:mb-6">
      <div className="min-w-0">
        <h1 className="font-serif font-bold text-2xl sm:text-3xl text-madera-800 leading-tight">{title}</h1>
        {description && <p className="text-sm text-madera-500 mt-1 max-w-3xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

// A number of the summary: its label, the figure, what it counts and a line of detail.
export function StatCard({ label, value, unit, sub }: { label: string; value: ReactNode; unit?: string; sub?: string }) {
  return (
    <div className={`${CARD} p-3 sm:p-4`}>
      <p className="text-[11px] sm:text-xs uppercase tracking-wide font-bold text-madera-500 leading-tight">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5 flex-wrap">
        <span className="font-serif text-3xl font-bold text-madera-800 leading-none">{value}</span>
        {unit && <span className="text-sm font-semibold text-madera-600">{unit}</span>}
      </p>
      {sub && <p className="text-xs text-madera-400 mt-1 leading-snug">{sub}</p>}
    </div>
  );
}

// What a list shows when it has nothing (or the filters leave nothing).
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={`${CARD} py-12 px-4 text-center`}>
      <p className="font-serif font-bold text-base text-madera-700">{title}</p>
      {children && <div className="text-sm text-madera-400 mt-1">{children}</div>}
    </div>
  );
}


// The search field of a table's toolbar (the same in every list).
export function SearchInput({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative w-full md:w-80 md:max-w-full">
      <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-madera-400">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full py-2.5 pl-9 pr-8 bg-papel-50 border border-papel-400 rounded-lg text-base sm:text-sm text-madera-800 placeholder-madera-300 focus:outline-none focus:ring-2 focus:ring-oro-600/30 focus:border-oro-600 transition"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Borrar la búsqueda" className="absolute inset-y-0 right-0 pr-3 flex items-center text-madera-400 hover:text-madera-700 cursor-pointer text-sm">
          ✕
        </button>
      )}
    </div>
  );
}

// A table's message when nothing matches (inside the table panel, below its toolbar).
export function TableEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="py-12 px-4 text-center">
      <p className="font-serif font-bold text-base text-madera-700">{title}</p>
      {children && <div className="text-sm text-madera-400 mt-1">{children}</div>}
    </div>
  );
}

// A person in one line: picture, name and, below, their email and student code.
export function PersonLine({ record, compact = false }: { record: AdminUserRecord; compact?: boolean }) {
  const name = record.nombresApellidos || record.name || record.email;
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className={compact ? 'scale-75 -m-1.5' : ''}>
        <UserPhoto record={record} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-madera-800 truncate">{name}</span>
        <span className="block text-xs text-madera-500 truncate">
          {record.email}
          {record.codigoEstudiantil ? ` · ${record.codigoEstudiantil}` : ''}
        </span>
      </span>
    </span>
  );
}

// The suggestions under an email field, like Gmail's: each one a person who already signed in. `active` is the one
// the arrow keys are on.
export function SuggestionList({ items, active, onPick, id }: { items: AdminUserRecord[]; active: number; onPick: (record: AdminUserRecord) => void; id: string }) {
  if (items.length === 0) return null;
  return (
    <ul id={id} role="listbox" className="mt-1 border border-papel-400 bg-papel-50 shadow-[0_6px_18px_rgba(62,39,35,0.18)] max-h-64 overflow-y-auto">
      {items.map((record, index) => (
        <li key={record.uid} role="option" aria-selected={index === active}>
          <button
            type="button"
            // Mouse down, not click: the field keeps its focus and does not close the list first.
            onMouseDown={(event) => {
              event.preventDefault();
              onPick(record);
            }}
            className={`w-full text-left px-3 py-2 cursor-pointer ${index === active ? 'bg-oro-300/40' : 'hover:bg-papel-200'}`}
          >
            <PersonLine record={record} />
          </button>
        </li>
      ))}
    </ul>
  );
}

// Who an email belongs to, under the field: the person (when they already signed in) or that they have not yet.
export function EmailIdentity({ email, people }: { email: string; people: AdminUserRecord[] }) {
  const key = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return null;
  const person = people.find((u) => u.email?.trim().toLowerCase() === key);
  return person ? (
    <span className="flex items-center gap-2 mt-1.5 px-2.5 py-1.5 bg-musgo-50 border border-musgo-200">
      <PersonLine record={person} compact />
    </span>
  ) : (
    <span className="block mt-1.5 text-xs text-madera-500">Aún no ha ingresado al juego: cuando lo haga, aparecerán su nombre y su foto.</span>
  );
}

// An email field that suggests the people who already signed in (by email, name or code) and says who the email
// belongs to. Picking a suggestion fills the email and hands the person to `onPick` (to fill their name, say).
export function EmailField({
  value,
  onChange,
  onPick,
  people,
  exclude,
  placeholder,
  label,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick?: (record: AdminUserRecord) => void;
  people: AdminUserRecord[];
  exclude?: Set<string>;
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const items = open ? matchPeople(people, value, exclude) : [];
  // An exact email already chosen needs no list.
  const shown = items.length === 1 && items[0].email.toLowerCase() === value.trim().toLowerCase() ? [] : items;
  const listId = `sugerencias-${label.replace(/\W+/g, '-')}`;
  const pick = (record: AdminUserRecord) => {
    onChange(record.email);
    onPick?.(record);
    setOpen(false);
  };
  return (
    <span className="block">
      <input
        type="email"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!shown.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => (i + 1) % shown.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => (i - 1 + shown.length) % shown.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(shown[Math.min(active, shown.length - 1)]);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        className={className}
      />
      <SuggestionList items={shown} active={active} onPick={pick} id={listId} />
      {!shown.length && <EmailIdentity email={value} people={people} />}
    </span>
  );
}
