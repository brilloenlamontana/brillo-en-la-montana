import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getBonosSummary } from '@/game/challenges/bonos';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { getCierreSummary } from '@/game/challenges/relatoCierre/mission';
import type { AdminUserRecord } from '@/services/adminService';
import { useAdminData } from '../adminDataContext';
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, shortDate } from '../format';
import { EmptyState, PageHeader, StatCard, UserPhoto } from '../ui';

// Resumen (/admin): how the period on screen is going, at a glance. It reads only the students of the period (a teacher:
// only theirs), so every figure here matches what the Estudiantes module lists.

type StageId = 'sinEmpezar' | 'mision1' | 'mision2' | 'mision3' | 'cierre' | 'completado';

const STAGES: { id: StageId; label: string; detail: string }[] = [
  { id: 'sinEmpezar', label: 'Sin empezar', detail: 'Aún no avanzan en la Misión 1' },
  { id: 'mision1', label: 'En Misión 1', detail: 'Villa de Boj y Pantano' },
  { id: 'mision2', label: 'En Misión 2', detail: 'Árbol del elfo y Bosque' },
  { id: 'mision3', label: 'En Misión 3', detail: 'Pueblo minero y Túneles' },
  { id: 'cierre', label: 'En el relato de cierre', detail: 'Cumbre y Santuario' },
  { id: 'completado', label: 'Juego completado', detail: 'Recuperaron el cáliz' },
];

// A player has played once they did something of the first mission (opening the game alone does not count).
const hasPlayed = (record: AdminUserRecord) => record.progress.mision1Completada === true || getMissionSummary(record.progress).done > 0;

// The furthest stage a player reached: each student is counted once, there. It uses the same completion rules as the
// summaries (a mission can be done by its steps before its flag is saved), so the funnel matches the stat cards.
function stageOf(record: AdminUserRecord): StageId {
  const p = record.progress;
  if (getCierreSummary(p).completed) return 'completado';
  if (getDesafio3Summary(p).completed) return 'cierre';
  if (getDesafio2Summary(p).completed) return 'mision3';
  if (getMissionSummary(p).completed) return 'mision2';
  return hasPlayed(record) ? 'mision1' : 'sinEmpezar';
}

// Where a player is, in a few words (with the progress of the mission they are on).
function whereIs(record: AdminUserRecord): string {
  const p = record.progress;
  switch (stageOf(record)) {
    case 'completado':
      return 'Juego completado';
    case 'cierre':
      return `Relato de cierre · Cumbre (${getCierreSummary(p).percent}%)`;
    case 'mision3':
      return `Misión 3 · Túneles (${getDesafio3Summary(p).percent}%)`;
    case 'mision2':
      return `Misión 2 · Bosque (${getDesafio2Summary(p).percent}%)`;
    case 'mision1':
      return `Misión 1 · Pantano (${getMissionSummary(p).percent}%)`;
    default:
      return 'Sin empezar';
  }
}

// «hace 5 min», «hace 3 h», «ayer»… and the date once it is more than a week old.
function relativeTime(iso: string, now: number): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} días`;
  return new Date(iso).toLocaleDateString('es-CO', { dateStyle: 'short' });
}

export default function ResumenModule() {
  const { isAdmin, estudiantes, loadingUsers, periodo, docentes, materias, grupos, pendientes } = useAdminData();
  // «Now» for the relative dates: stable across renders, refreshed each minute so a page left open does not go stale.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    const total = estudiantes.length;
    const summaries1 = estudiantes.map((u) => getMissionSummary(u.progress));
    const summaries2 = estudiantes.map((u) => getDesafio2Summary(u.progress));
    const bonos = estudiantes.map((u) => getBonosSummary(u.progress));
    const stages = Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<StageId, number>;
    for (const u of estudiantes) stages[stageOf(u)] += 1;
    return {
      total,
      played: estudiantes.filter(hasPlayed).length,
      completed1: summaries1.filter((m) => m.completed).length,
      average1: total ? Math.round(summaries1.reduce((sum, m) => sum + m.percent, 0) / total) : 0,
      reached2: summaries2.filter((m) => m.unlocked).length,
      completed2: summaries2.filter((m) => m.completed).length,
      completed3: estudiantes.filter((u) => getDesafio3Summary(u.progress).completed).length,
      finished: stages.completado,
      bonos: bonos.reduce((sum, b) => sum + b.bonos, 0),
      bono1: bonos.filter((b) => b.bono1.completed).length,
      bono2: bonos.filter((b) => b.bono2.completed).length,
      stages,
    };
  }, [estudiantes]);

  const recientes = useMemo(
    () =>
      estudiantes
        .filter((u) => u.progressUpdatedAt)
        .sort((a, b) => (b.progressUpdatedAt ?? '').localeCompare(a.progressUpdatedAt ?? ''))
        .slice(0, 8),
    [estudiantes],
  );

  const materiasDelPeriodo = useMemo(() => new Set(grupos.map((g) => g.codigo)).size, [grupos]);

  const actions = isAdmin ? (
    <>
      <Link to="/admin/periodos" className={SECONDARY_BUTTON}>
        Periodos
      </Link>
      <Link to="/admin/materias" className={SECONDARY_BUTTON}>
        Asignar estudiantes
      </Link>
      <Link to="/admin/docentes" className={PRIMARY_BUTTON}>
        <span aria-hidden="true">+</span> Agregar docente
      </Link>
    </>
  ) : (
    <Link to="/admin/estudiantes" className={PRIMARY_BUTTON}>
      Ver mis estudiantes
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Resumen"
        description={
          isAdmin
            ? `Cómo va el periodo ${periodo}: avance de los estudiantes en el juego y el estado académico.`
            : `Cómo van tus estudiantes en el periodo ${periodo}.`
        }
        actions={actions}
      />

      <div className="space-y-4 sm:space-y-6">
        {loadingUsers ? (
          <EmptyState title="Cargando estudiantes…">Un momento: se está leyendo el avance del periodo.</EmptyState>
        ) : (
          <>
            {/* The period in figures */}
            <section aria-label="Cifras del periodo" className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-2.5 sm:gap-3">
              <StatCard label={isAdmin ? 'Estudiantes' : 'Mis estudiantes'} value={stats.total} unit="en el periodo" sub={`${stats.played} han jugado`} />
              <StatCard label="Misión 1 · Pantano" value={stats.completed1} unit="la superaron" sub={`${stats.average1}% de avance promedio`} />
              <StatCard label="Misión 2 · Bosque" value={stats.reached2} unit="llegaron" sub={`${stats.completed2} la superaron`} />
              <StatCard label="Misión 3 · Túneles" value={stats.completed3} unit="la superaron" sub="Espectro, ogro y salida a la cumbre" />
              <StatCard label="Juego completado" value={stats.finished} unit="con el cáliz" sub={stats.total ? `${Math.round((stats.finished / stats.total) * 100)}% del periodo` : 'Nadie todavía'} />
              <StatCard label="Bonos obtenidos" value={stats.bonos} unit="en total" sub={`Estatua: ${stats.bono1} · Hada: ${stats.bono2}`} />
            </section>

            {stats.total === 0 ? (
              <EmptyState title={`No hay estudiantes en el periodo ${periodo}`}>
                {isAdmin ? (
                  <>
                    Asigna estudiantes a los grupos en{' '}
                    <Link to="/admin/materias" className="font-semibold text-madera-700 underline underline-offset-2 hover:text-madera-800">
                      Materias y grupos
                    </Link>{' '}
                    o elige otro periodo arriba.
                  </>
                ) : (
                  'Cuando el administrador asigne estudiantes a tus grupos, aparecerán aquí.'
                )}
              </EmptyState>
            ) : (
              <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                {/* Progress funnel: each student once, at the furthest stage they reached */}
                <section className={`${CARD} p-4 sm:p-5`} aria-labelledby="resumen-etapas">
                  <h2 id="resumen-etapas" className={SECTION_TITLE}>
                    ¿En qué etapa están?
                  </h2>
                  <p className="text-xs text-madera-500 -mt-1 mb-4">Cada estudiante cuenta una vez, en la etapa más lejana a la que llegó.</p>
                  <ol className="space-y-3">
                    {STAGES.map((stage) => {
                      const count = stats.stages[stage.id];
                      const percent = Math.round((count / stats.total) * 100);
                      const tone = stage.id === 'completado' ? 'bg-musgo-500' : stage.id === 'sinEmpezar' ? 'bg-madera-300' : 'bg-oro-600';
                      return (
                        <li key={stage.id}>
                          <div className="flex items-baseline justify-between gap-3 mb-1">
                            <p className="min-w-0 text-sm">
                              <span className="font-semibold text-madera-800">{stage.label}</span>
                              <span className="hidden sm:inline text-xs text-madera-400"> · {stage.detail}</span>
                            </p>
                            <p className="text-sm whitespace-nowrap">
                              <span className="font-bold text-madera-800">{count}</span>
                              <span className="text-xs text-madera-500"> ({percent}%)</span>
                            </p>
                          </div>
                          <div
                            className="w-full h-3 bg-papel-300 rounded-full overflow-hidden"
                            role="progressbar"
                            aria-label={stage.label}
                            aria-valuenow={percent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={`${count} ${count === 1 ? 'estudiante' : 'estudiantes'} (${percent}%)`}
                          >
                            <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${percent}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>

                {/* Who played last */}
                <section className={`${CARD} p-4 sm:p-5 min-w-0`} aria-labelledby="resumen-actividad">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 id="resumen-actividad" className={SECTION_TITLE}>
                      Actividad reciente
                    </h2>
                    <Link to="/admin/estudiantes" className="text-xs font-semibold text-madera-600 hover:text-madera-800 underline underline-offset-2 whitespace-nowrap">
                      Ver todos
                    </Link>
                  </div>
                  {recientes.length === 0 ? (
                    <p className="text-sm text-madera-400 py-6 text-center">Ningún estudiante ha jugado todavía.</p>
                  ) : (
                    <ul className="divide-y divide-papel-300 -mx-2">
                      {recientes.map((record) => (
                        <li key={record.uid}>
                          <Link
                            to={`/admin/estudiantes?q=${encodeURIComponent(record.email)}`}
                            className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-papel-200 transition"
                          >
                            <UserPhoto record={record} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-madera-800 truncate">{record.nombresApellidos || record.name || record.email}</p>
                              <p className="text-xs text-madera-500 truncate">{whereIs(record)}</p>
                            </div>
                            <time
                              dateTime={record.progressUpdatedAt}
                              title={shortDate(record.progressUpdatedAt!)}
                              className="text-xs text-madera-400 whitespace-nowrap shrink-0"
                            >
                              {relativeTime(record.progressUpdatedAt!, now)}
                            </time>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </>
        )}

        {/* The academic side of the period, each figure opening its module */}
        <section aria-labelledby="resumen-academico">
          <h2 id="resumen-academico" className={SECTION_TITLE}>
            Académico
          </h2>
          <div className={`grid gap-2.5 sm:gap-3 ${isAdmin ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {isAdmin && <Figure to="/admin/docentes" label="Docentes" value={docentes.length} sub="Registrados en el panel" />}
            <Figure
              to="/admin/materias"
              label={isAdmin ? 'Materias' : 'Mis materias'}
              value={isAdmin ? Object.keys(materias).length : materiasDelPeriodo}
              sub={isAdmin ? `${materiasDelPeriodo} con grupos en ${periodo}` : `Con grupos en ${periodo}`}
            />
            <Figure to="/admin/materias" label={isAdmin ? 'Grupos' : 'Mis grupos'} value={grupos.length} sub={`Del periodo ${periodo}`} />
            <Figure
              to="/admin/estudiantes"
              label="Sin registrarse"
              value={loadingUsers ? '…' : pendientes.length}
              sub={loadingUsers ? 'Revisando los registros' : pendientes.length ? 'Correos asignados sin perfil aún' : 'Todos se registraron'}
              warn={!loadingUsers && pendientes.length > 0}
            />
          </div>
        </section>
      </div>
    </>
  );
}

// A figure of the academic row: the whole card opens its module.
function Figure({ to, label, value, sub, warn = false }: { to: string; label: string; value: ReactNode; sub: string; warn?: boolean }) {
  return (
    <Link to={to} className={`${CARD} p-3 sm:p-4 block hover:border-madera-400 hover:bg-papel-100 transition group`}>
      <p className="text-[11px] sm:text-xs uppercase tracking-wide font-bold text-madera-500 leading-tight flex items-center justify-between gap-2">
        <span>{label}</span>
        <span aria-hidden="true" className="text-madera-300 group-hover:text-madera-600 transition">
          →
        </span>
      </p>
      <p className={`mt-1 font-serif text-3xl font-bold leading-none ${warn ? 'text-carmesi' : 'text-madera-800'}`}>{value}</p>
      <p className="text-xs text-madera-400 mt-1 leading-snug">{sub}</p>
    </Link>
  );
}
