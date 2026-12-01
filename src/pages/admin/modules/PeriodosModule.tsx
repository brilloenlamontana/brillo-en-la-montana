import { useState, type FormEvent } from 'react';
import { addPeriodo, isPeriodoId, nextPeriodo, PERIODO_BASE, setPeriodoActual } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, OPEN_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, SMALL_BUTTON, SMALL_FIELD } from '../format';
import { DialogShell, EmptyState, PageHeader } from '../ui';

const SAVE_ERROR = 'No se pudo guardar. Revisa la conexión y los permisos de administrador.';

// Academic periods: which one is current (where new registrations land), which one the panel shows, and new ones.
export default function PeriodosModule() {
  const { isAdmin, periodos, periodo, choosePeriodo, grupos, estudiantes, loadingUsers } = useAdminData();
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Periodos académicos" />
        <EmptyState title="Solo los administradores gestionan los periodos." />
      </>
    );
  }

  // The service sorts them oldest first; the newest matters most here.
  const lista = [...periodos.periodos].reverse();
  const latest = periodos.periodos[periodos.periodos.length - 1] ?? PERIODO_BASE;

  return (
    <>
      <PageHeader
        title="Periodos académicos"
        description="Cada semestre tiene sus propios grupos de materias, con su docente y sus estudiantes."
        actions={
          !creating && (
            <button onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
              <span aria-hidden="true">+</span> Nuevo periodo
            </button>
          )
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] items-start">
        <div className="space-y-4 min-w-0">
          {creating && <NuevoPeriodo sugerido={nextPeriodo(latest)} existentes={periodos.periodos} onDone={() => setCreating(false)} />}

          <section className={`${CARD} p-3 sm:p-4`} aria-label="Lista de periodos">
            <h2 className={SECTION_TITLE}>Periodos ({lista.length})</h2>
            <ul className="space-y-2">
              {lista.map((p) => {
                const actual = p === periodos.actual;
                const enPantalla = p === periodo;
                return (
                  <li
                    key={p}
                    className={`p-3 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      enPantalla ? 'border-oro-600 bg-oro-300/20' : 'border-papel-300 bg-papel-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-lg text-madera-800">{p}</span>
                        {actual && <span className="px-2.5 py-0.5 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold">Actual</span>}
                        {enPantalla && <span className="px-2.5 py-0.5 rounded-full bg-madera-800 text-oro-300 text-xs font-bold">En pantalla</span>}
                        {p === PERIODO_BASE && <span className="px-2.5 py-0.5 rounded-full bg-papel-200 text-madera-600 text-xs font-semibold">Base</span>}
                      </div>
                      <p className="text-xs text-madera-500 mt-1">
                        {!enPantalla
                          ? 'Ábrelo en el panel para ver sus grupos y estudiantes.'
                          : loadingUsers
                            ? `${grupos.length} ${grupos.length === 1 ? 'grupo' : 'grupos'} · cargando estudiantes…`
                            : `${grupos.length} ${grupos.length === 1 ? 'grupo' : 'grupos'} · ${estudiantes.length} ${estudiantes.length === 1 ? 'estudiante' : 'estudiantes'}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {!enPantalla && (
                        <button onClick={() => choosePeriodo(p)} className={`${SMALL_BUTTON} border border-madera-400 text-madera-700 hover:bg-papel-300`}>
                          Ver en el panel
                        </button>
                      )}
                      {!actual && (
                        <button onClick={() => setConfirming(p)} className={`${SMALL_BUTTON} bg-madera-600 hover:bg-madera-700 text-papel-100`}>
                          Marcar como actual
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className={`${CARD} p-4 text-sm text-madera-700 space-y-2.5`} aria-label="Cómo funcionan los periodos">
          <h2 className={SECTION_TITLE}>Cómo funcionan</h2>
          <p>
            <strong>Periodo actual</strong> ({periodos.actual}): los estudiantes que se registran desde ahora quedan inscritos en él.
          </p>
          <p>
            <strong>En pantalla</strong> ({periodo}): el que muestran Estudiantes, Docentes y Materias. Se cambia aquí o con el selector de la barra superior, sin afectar a nadie.
          </p>
          <p>Los estudiantes registrados antes de que existieran los periodos pertenecen al {PERIODO_BASE}.</p>
        </aside>
      </div>

      {confirming && <ConfirmarActual periodo={confirming} anterior={periodos.actual} onClose={() => setConfirming(null)} />}
    </>
  );
}

// Compact form for a new period, suggested from the newest one (2026-2 → 2027-1).
function NuevoPeriodo({ sugerido, existentes, onDone }: { sugerido: string; existentes: string[]; onDone: () => void }) {
  const [nuevo, setNuevo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agregar = async (event: FormEvent) => {
    event.preventDefault();
    const id = (nuevo || sugerido).trim();
    if (!isPeriodoId(id)) {
      setError('Escribe el periodo como año-semestre, por ejemplo 2027-1.');
      return;
    }
    if (existentes.includes(id)) {
      setError(`El periodo ${id} ya existe.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await addPeriodo(id);
      onDone();
    } catch (err) {
      console.error('Could not add the period:', err);
      setError(SAVE_ERROR);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void agregar(e)} className={`${CARD} p-3 sm:p-4`} aria-label="Nuevo periodo">
      <h2 className={SECTION_TITLE}>Nuevo periodo</h2>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <input
          value={nuevo}
          onChange={(e) => {
            setNuevo(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === 'Escape' && !busy && onDone()}
          placeholder={sugerido}
          aria-label="Periodo (año-semestre)"
          className={`${SMALL_FIELD} font-mono w-full sm:w-40`}
          autoComplete="off"
          autoFocus
        />
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={`${SMALL_BUTTON} bg-musgo-600 hover:bg-musgo-700 text-white`}>
            {busy ? 'Agregando…' : isPeriodoId(nuevo || sugerido) ? `Agregar ${(nuevo || sugerido).trim()}` : 'Agregar'}
          </button>
          <button type="button" onClick={onDone} disabled={busy} className={`${SMALL_BUTTON} border border-madera-400 text-madera-700 hover:bg-papel-300`}>
            Cancelar
          </button>
        </div>
      </div>
      <p className="text-xs text-madera-400 mt-2">Formato año-semestre. Crearlo no lo vuelve actual: eso se decide aparte.</p>
      {error && (
        <p role="alert" className="text-xs text-carmesi mt-1.5">
          {error}
        </p>
      )}
    </form>
  );
}

// Changing the current period moves where every new registration lands, so it is confirmed first.
function ConfirmarActual({ periodo, anterior, onClose }: { periodo: string; anterior: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    setBusy(true);
    setError(null);
    try {
      await setPeriodoActual(periodo);
      onClose();
    } catch (err) {
      console.error('Could not set the current period:', err);
      setError(SAVE_ERROR);
      setBusy(false);
    }
  };

  // Escape or a click outside must not drop the dialog while the change is being saved.
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <DialogShell
      title={`¿Marcar ${periodo} como actual?`}
      onClose={close}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void confirmar()} disabled={busy} className={periodo < anterior ? DANGER_BUTTON : `${OPEN_BUTTON} py-3 sm:py-2.5 px-5 disabled:opacity-50`}>
            {busy ? 'Guardando…' : 'Marcar como actual'}
          </button>
        </>
      }
    >
      <p>
        Desde ahora, los estudiantes que se registren quedarán inscritos en <strong>{periodo}</strong> en lugar de {anterior}.
      </p>
      <p>Los estudiantes ya registrados, sus grupos y su progreso no cambian.</p>
      {periodo < anterior && <p className="text-carmesi font-semibold">Atención: {periodo} es anterior a {anterior}; los nuevos registros quedarían en un periodo pasado.</p>}
      {error && (
        <p role="alert" className="text-xs text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
