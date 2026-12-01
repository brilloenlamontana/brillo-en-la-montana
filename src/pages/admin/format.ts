import { getBonosSummary } from '@/game/challenges/bonos';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { getCierreSummary } from '@/game/challenges/relatoCierre/mission';
import type { AdminUserRecord } from '@/services/adminService';
import type { Grupo } from '@/services/periodoService';

// The dashboard's class names and small helpers (no components: those are in ui.tsx).

// The dashboard wears the game's colours: parchment panels, wood borders and text, gold accents, moss for what is done.
export const CARD = 'bg-papel-50 rounded-2xl border border-papel-400 shadow-[0_2px_6px_rgba(62,39,35,0.12)]';
export const FIELD =
  'py-3 px-3.5 bg-papel-100 border border-papel-400 rounded-xl text-base sm:text-sm text-madera-800 placeholder-madera-300 focus:outline-none focus:ring-2 focus:ring-oro-600/30 focus:border-oro-600 transition';
export const HEADER_BUTTON =
  'h-9 min-w-9 px-2 sm:px-3.5 rounded-xl border border-madera-500 text-papel-100 hover:bg-madera-600 text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer';
export const OPEN_BUTTON = 'rounded-xl bg-madera-600 hover:bg-madera-700 active:scale-[0.98] text-papel-100 text-sm font-semibold transition cursor-pointer shadow-sm';
export const SECTION_TITLE = 'font-serif font-bold text-sm uppercase tracking-wider text-carmesi mb-2.5';

export const shortDate = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });

// A mission as the list shows it: how far the player got, or that it is still locked.
export type MissionGlance = { title: string; locked: boolean; label: string; percent: number; completed: boolean; note: string };

// The three missions of a player at a glance (the third one carries the closing story and the bonuses in its note).
export function userMissions(record: AdminUserRecord): MissionGlance[] {
  const mission = getMissionSummary(record.progress);
  const desafio2 = getDesafio2Summary(record.progress);
  const desafio3 = getDesafio3Summary(record.progress);
  const cierre = getCierreSummary(record.progress);
  const bonos = getBonosSummary(record.progress);
  const steps = (summary: { done: number; total: number; completed: boolean }) => (summary.completed ? 'Completada' : `${summary.done} de ${summary.total} pasos`);
  return [
    {
      title: 'Misión 1 · Pantano',
      locked: false,
      label: steps(mission),
      percent: mission.percent,
      completed: mission.completed,
      note:
        mission.completed && record.progress?.mision1CompletadaEn
          ? `Superado: ${shortDate(record.progress.mision1CompletadaEn)}`
          : record.progressUpdatedAt
            ? `Activo: ${shortDate(record.progressUpdatedAt)}`
            : 'Sin actividad',
    },
    {
      title: 'Misión 2 · Bosque',
      locked: !desafio2.unlocked,
      label: steps(desafio2),
      percent: desafio2.percent,
      completed: desafio2.completed,
      note:
        desafio2.completed && record.progress?.mision2CompletadaEn
          ? `Superado: ${shortDate(record.progress.mision2CompletadaEn)}`
          : `${desafio2.steps.find((s) => s.id === 'duendes')?.status} duendes · ${desafio2.steps.find((s) => s.id === 'frutos')?.status} frutas`,
    },
    {
      title: 'Misión 3 y cierre',
      locked: !desafio3.unlocked,
      label: cierre.completed ? 'Juego completado' : steps(desafio3),
      percent: desafio3.percent,
      completed: desafio3.completed,
      note: desafio3.unlocked ? `Cierre: ${cierre.done} de ${cierre.total} · Bonos: ${bonos.bonos} de ${bonos.totalBonos}` : bonos.bonos > 0 ? `Bonos: ${bonos.bonos} de ${bonos.totalBonos}` : '',
    },
  ];
}

export type BonusPart = { done: number; total: number; completed: boolean };

export const SECONDARY_BUTTON = 'py-3 sm:py-2.5 px-5 rounded-xl border border-madera-400 text-madera-700 hover:bg-papel-300 text-sm font-semibold transition cursor-pointer disabled:opacity-50';

export const DANGER_BUTTON = 'py-3 sm:py-2.5 px-5 rounded-xl bg-carmesi hover:brightness-110 text-papel-50 text-sm font-semibold transition cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed';

// The next free group number of a course (01, 02…), for the «+ Grupo» field.
export const nextGrupo = (taken: Grupo[]) => {
  const numbers = taken.map((g) => Number(g.grupo)).filter(Number.isFinite);
  return String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(2, '0');
};

export const SMALL_BUTTON = 'px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';
export const SMALL_FIELD =
  'py-2 px-3 bg-papel-50 border border-papel-400 rounded-lg text-base sm:text-sm text-madera-800 placeholder-madera-300 focus:outline-none focus:ring-2 focus:ring-oro-600/30 focus:border-oro-600 transition';

// The primary action of a module (moss green), sized like the rest of the buttons.

export const PRIMARY_BUTTON =
  'py-2.5 px-4 bg-musgo-600 hover:bg-musgo-700 active:scale-[0.98] text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
