import { useState, type FormEvent } from 'react';
import type { AdminUserRecord } from '@/services/adminService';
import { addPeriodo, isPeriodoId, nextPeriodo, PERIODO_BASE, renamePeriodo, setPeriodoActual } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, FIELD, OPEN_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, SMALL_BUTTON, SMALL_FIELD, TABLE, TABLE_COUNT, TABLE_TOOLBAR, TABLE_WRAP, TD, TD_ACTIONS, TH, THEAD, TR } from '../format';
import { ActionMenu, DialogShell, EmptyState, PageHeader } from '../ui';

const SAVE_ERROR = 'No se pudo guardar. Revisa la conexión y los permisos de administrador.';

// Academic periods: which one is current (where new registrations land), which one the panel shows, and new ones.
export default function PeriodosModule() {
  const { isAdmin, periodos, periodo, choosePeriodo, grupos, estudiantes, loadingUsers, users } = useAdminData();
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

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

      <div className="max-w-4xl">
        <div className="space-y-4 min-w-0">
          {creating && <NuevoPeriodo sugerido={nextPeriodo(latest)} existentes={periodos.periodos} onDone={() => setCreating(false)} />}

          <section className={TABLE_WRAP} aria-label="Lista de periodos">
            <div className={TABLE_TOOLBAR}>
              <p className="text-xs text-madera-600">
                Actual: <strong className="text-madera-800">{periodos.actual}</strong> · los estudiantes que se registran quedan en él.
              </p>
              <p className={TABLE_COUNT}>
                {lista.length} {lista.length === 1 ? 'periodo' : 'periodos'}
              </p>
            </div>
            <table className={TABLE}>
              <colgroup>
                <col className="w-32 sm:w-40" />
                <col />
                <col className="hidden sm:table-column w-24" />
                <col className="hidden sm:table-column w-28" />
                <col className="w-16" />
              </colgroup>
              <thead className={THEAD}>
                <tr>
                  <th className={TH}>Periodo</th>
                  <th className={TH}>Estado</th>
                  <th className={`${TH} hidden sm:table-cell text-center`}>Grupos</th>
                  <th className={`${TH} hidden sm:table-cell text-center`}>Estudiantes</th>
                  <th className={TH}>
                    <span className="sr-only">Opciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => {
                  const actual = p === periodos.actual;
                  const enPantalla = p === periodo;
                  return (
                    <tr key={p} className={`${TR} ${enPantalla ? 'bg-oro-300/20' : ''}`}>
                      <td className={`${TD} font-mono font-bold text-base text-madera-800`}>{p}</td>
                      <td className={TD}>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {actual && <span className="px-2.5 py-0.5 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold">Actual</span>}
                          {enPantalla && <span className="px-2.5 py-0.5 rounded-full bg-madera-800 text-oro-300 text-xs font-bold">En pantalla</span>}
                          {!actual && !enPantalla && <span className="text-xs text-madera-400">—</span>}
                        </span>
                      </td>
                      {/* Groups and students are only read for the period on screen. */}
                      <td className={`${TD} hidden sm:table-cell text-center font-semibold text-madera-800`}>{enPantalla ? grupos.length : '—'}</td>
                      <td className={`${TD} hidden sm:table-cell text-center font-semibold text-madera-800`}>
                        {!enPantalla ? '—' : loadingUsers ? '…' : estudiantes.length}
                      </td>
                      <td className={TD_ACTIONS}>
                        <span className="flex justify-end">
                        <ActionMenu
                          label={`Opciones del periodo ${p}`}
                          actions={[
                            ...(!enPantalla ? [{ label: 'Ver en el panel', onClick: () => choosePeriodo(p) }] : []),
                            ...(!actual ? [{ label: 'Marcar como actual', onClick: () => setConfirming(p) }] : []),
                            { label: 'Editar periodo', onClick: () => setEditing(p), danger: true },
                          ]}
                        />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>

      </div>

      {editing && (
        <EditarPeriodo
          anterior={editing}
          existentes={periodos.periodos}
          esActual={editing === periodos.actual}
          usuarios={users}
          onDone={(nuevo) => {
            if (nuevo && periodo === editing) choosePeriodo(nuevo);
            setEditing(null);
          }}
        />
      )}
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

// Corrects a period's name everywhere: its groups, the students registered in it and, if it is the current one, the
// current period. Confirmed with a clear warning, since every module and every student record changes.
function EditarPeriodo({
  anterior,
  existentes,
  esActual,
  usuarios,
  onDone,
}: {
  anterior: string;
  existentes: string[];
  esActual: boolean;
  usuarios: AdminUserRecord[];
  onDone: (nuevo: string | null) => void;
}) {
  const [nuevo, setNuevo] = useState(anterior);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Who carries this period: stamped with it, or registered before periods existed when it is the base one.
  const registrados = usuarios.filter((u) => (u.periodo || PERIODO_BASE) === anterior);
  const id = nuevo.trim();
  const valido = isPeriodoId(id) && id !== anterior && !existentes.includes(id);

  const guardar = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!isPeriodoId(id)) return setError('Escribe el periodo como año-semestre, por ejemplo 2027-1.');
    if (id === anterior) return setError('Es el mismo nombre.');
    if (existentes.includes(id)) return setError(`El periodo ${id} ya existe.`);
    setBusy(true);
    setError(null);
    try {
      await renamePeriodo(anterior, id, registrados.map((u) => u.uid));
      onDone(id);
    } catch (err) {
      console.error('Could not rename the period:', err);
      setError(SAVE_ERROR);
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title={`Editar periodo ${anterior}`}
      onClose={() => !busy && onDone(null)}
      footer={
        <>
          <button onClick={() => onDone(null)} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void guardar()} disabled={busy || !valido} className={DANGER_BUTTON}>
            {busy ? 'Cambiando…' : `Cambiar a ${valido ? id : '…'}`}
          </button>
        </>
      }
    >
      <form onSubmit={(event) => void guardar(event)}>
        <label className="block">
          <span className="block text-xs font-semibold text-madera-600 mb-1">Nuevo nombre (año-semestre)</span>
          <input
            value={nuevo}
            onChange={(e) => {
              setNuevo(e.target.value);
              setError(null);
            }}
            autoFocus
            autoComplete="off"
            className={`${FIELD} w-full sm:w-48 font-mono`}
          />
        </label>
      </form>
      <div role="alert" className="p-3.5 rounded-xl border border-carmesi/30 bg-carmesi-claro text-carmesi">
        <p className="font-bold">El cambio se aplica en todo el panel</p>
        <ul className="mt-1.5 text-xs leading-relaxed list-disc pl-4 space-y-0.5">
          <li>Sus grupos de materias, con sus docentes y estudiantes, pasan al nuevo nombre.</li>
          <li>
            {registrados.length} {registrados.length === 1 ? 'estudiante registrado' : 'estudiantes registrados'} en {anterior} quedan en el nuevo periodo.
          </li>
          {esActual && <li>Es el periodo actual: los nuevos registros quedarán en el nuevo nombre.</li>}
          <li>El progreso en el juego no cambia. Úsalo solo para corregir un nombre mal puesto.</li>
        </ul>
      </div>
      {error && (
        <p role="alert" className="text-xs text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
