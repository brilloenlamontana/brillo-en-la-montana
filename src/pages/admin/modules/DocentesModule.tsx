import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDocente, emailKey, isValidEmail, removeDocente, type DocenteRecord } from '@/services/adminService';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, FIELD, PRIMARY_BUTTON, SECONDARY_BUTTON, SMALL_BUTTON, SMALL_FIELD } from '../format';
import { DialogShell, EmptyState, PageHeader, StatCard } from '../ui';

// Teachers: who they are, what they teach in the period on screen and whether they have signed in yet. Only an
// administrator reaches this page (AdminPage gates the route).

type DocenteRow = DocenteRecord & { key: string; grupos: number; estudiantes: number; ingreso: boolean };

const UNIVALLE_HINT = 'Usa su correo institucional (@correounivalle.edu.co): con esa cuenta inicia sesión.';

export default function DocentesModule() {
  const { docentes, grupos, users, periodo } = useAdminData();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<DocenteRow | null>(null);

  // A teacher "has signed in" once a profile with their email exists.
  const signedIn = useMemo(() => new Set(users.map((u) => emailKey(u.email))), [users]);

  const rows = useMemo<DocenteRow[]>(
    () =>
      docentes.map((d) => {
        const key = emailKey(d.email);
        const suyos = grupos.filter((g) => g.docente === key);
        return {
          ...d,
          key,
          grupos: suyos.length,
          // A student in two of their groups counts once.
          estudiantes: new Set(suyos.flatMap((g) => g.estudiantes)).size,
          ingreso: signedIn.has(key),
        };
      }),
    [docentes, grupos, signedIn],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.key.includes(q) || (r.name ?? '').toLowerCase().includes(q));
  }, [rows, search]);

  const conGrupos = rows.filter((r) => r.grupos > 0).length;
  const ingresaron = rows.filter((r) => r.ingreso).length;

  return (
    <>
      <PageHeader
        title="Docentes"
        description="Crea y administra las cuentas de docente. Un docente solo puede leer las fichas de los estudiantes de sus grupos."
        actions={
          <button onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
            <span aria-hidden="true" className="text-base leading-none">+</span>
            Nuevo docente
          </button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState title="Todavía no hay docentes">
          <p>Crea el primero con su correo institucional; podrá entrar al panel en cuanto inicie sesión.</p>
          <button onClick={() => setCreating(true)} className={`${PRIMARY_BUTTON} mx-auto mt-4`}>
            Crear docente
          </button>
        </EmptyState>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <StatCard label="Docentes" value={rows.length} />
            <StatCard label="Con grupos" value={conGrupos} sub={`En el periodo ${periodo}`} />
            <StatCard label="Han ingresado" value={ingresaron} sub={ingresaron < rows.length ? `${rows.length - ingresaron} aún no` : 'Todos'} />
          </div>

          <section className={`${CARD} p-3 sm:p-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre o correo"
                aria-label="Buscar docente por nombre o correo"
                className={`${SMALL_FIELD} w-full sm:max-w-xs`}
              />
              <p className="text-xs text-madera-500">
                Grupos y estudiantes del periodo <strong className="text-madera-700">{periodo}</strong>
              </p>
            </div>

            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-madera-400">Ningún docente coincide con «{search.trim()}».</p>
            ) : (
              <>
                {/* Phones and tablets: one card per teacher. */}
                <ul className="lg:hidden space-y-2.5">
                  {visible.map((r) => (
                    <li key={r.key} className="p-3 rounded-xl border border-papel-300 bg-papel-100">
                      <div className="flex items-start justify-between gap-2">
                        <DocenteName row={r} />
                        <SignedInChip ingreso={r.ingreso} />
                      </div>
                      <p className="text-xs text-madera-600 mt-2">
                        <Counts row={r} />
                      </p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        <Actions row={r} onRemove={() => setRemoving(r)} />
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Desktop: a fixed-layout table, so it never scrolls sideways. */}
                <table className="hidden lg:table w-full table-fixed text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-madera-500 border-b border-papel-300">
                      <th className="py-2 pr-3 font-bold">Docente</th>
                      <th className="py-2 px-3 font-bold w-24 text-right">Grupos</th>
                      <th className="py-2 px-3 font-bold w-28 text-right">Estudiantes</th>
                      <th className="py-2 px-3 font-bold w-40">Acceso</th>
                      <th className="py-2 pl-3 font-bold w-52 text-right">
                        <span className="sr-only">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.key} className="border-b border-papel-200 last:border-0 align-middle">
                        <td className="py-3 pr-3">
                          <DocenteName row={r} />
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-madera-800">{r.grupos}</td>
                        <td className="py-3 px-3 text-right font-semibold text-madera-800">{r.estudiantes}</td>
                        <td className="py-3 px-3">
                          <SignedInChip ingreso={r.ingreso} />
                        </td>
                        <td className="py-3 pl-3">
                          <div className="flex justify-end gap-2">
                            <Actions row={r} onRemove={() => setRemoving(r)} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
        </div>
      )}

      {creating && <NuevoDocenteDialog onClose={() => setCreating(false)} />}
      {removing && <QuitarRolDialog row={removing} periodo={periodo} onClose={() => setRemoving(null)} />}
    </>
  );
}

function DocenteName({ row }: { row: DocenteRow }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold text-madera-800 truncate">{row.name || 'Sin nombre'}</p>
      <p className="text-xs text-madera-500 break-all">{row.key}</p>
    </div>
  );
}

function Counts({ row }: { row: DocenteRow }) {
  return (
    <>
      <strong className="text-madera-800">{row.grupos}</strong> {row.grupos === 1 ? 'grupo' : 'grupos'} ·{' '}
      <strong className="text-madera-800">{row.estudiantes}</strong> {row.estudiantes === 1 ? 'estudiante' : 'estudiantes'}
    </>
  );
}

function SignedInChip({ ingreso }: { ingreso: boolean }) {
  return ingreso ? (
    <span className="inline-block px-2.5 py-1 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold whitespace-nowrap">Ha ingresado</span>
  ) : (
    <span className="inline-block px-2.5 py-1 rounded-full bg-papel-200 text-madera-500 text-xs font-bold whitespace-nowrap">Aún no ingresa</span>
  );
}

function Actions({ row, onRemove }: { row: DocenteRow; onRemove: () => void }) {
  return (
    <>
      <Link
        to={`/admin/materias?docente=${encodeURIComponent(row.key)}`}
        className={`${SMALL_BUTTON} bg-madera-600 hover:bg-madera-700 text-papel-100`}
        title={`Materias y grupos de ${row.name || row.key}`}
      >
        Materias
      </Link>
      <button onClick={onRemove} className={`${SMALL_BUTTON} border border-carmesi text-carmesi hover:bg-carmesi-claro`} aria-label={`Quitar el rol de docente a ${row.name || row.key}`}>
        Quitar rol
      </button>
    </>
  );
}

function NuevoDocenteDialog({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setError('Escribe un correo válido, por ejemplo nombre.apellido@correounivalle.edu.co.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await addDocente(email, name);
      onClose();
    } catch (err) {
      console.error('Could not create the teacher:', err);
      setError('No se pudo crear el docente. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Nuevo docente"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" form="nuevo-docente" disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Creando…' : 'Crear docente'}
          </button>
        </>
      }
    >
      <p>
        El docente entra a este panel con su cuenta institucional y <strong>solo puede leer las fichas de los estudiantes de sus grupos</strong>: no restablece
        niveles, no exporta datos ni crea cuentas.
      </p>
      <form id="nuevo-docente" onSubmit={submit} className="grid gap-3" noValidate>
        <label className="grid gap-1.5">
          <span className="text-xs font-bold text-madera-600">Correo institucional</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre.apellido@correounivalle.edu.co"
            className={`${FIELD} w-full`}
            autoComplete="off"
            autoFocus
            required
          />
          <span className="text-xs text-madera-400">{UNIVALLE_HINT}</span>
        </label>
        <label className="grid gap-1.5">
          <span className="text-xs font-bold text-madera-600">
            Nombre <span className="font-normal text-madera-400">(opcional)</span>
          </span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellidos" className={`${FIELD} w-full`} autoComplete="off" />
        </label>
        {error && (
          <p role="alert" className="text-carmesi text-xs">
            {error}
          </p>
        )}
      </form>
    </DialogShell>
  );
}

function QuitarRolDialog({ row, periodo, onClose }: { row: DocenteRow; periodo: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeDocente(row.key);
      onClose();
    } catch (err) {
      console.error('Could not remove the teacher:', err);
      setError('No se pudo quitar el rol de docente. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Quitar rol de docente"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={confirm} disabled={busy} className={DANGER_BUTTON}>
            {busy ? 'Quitando…' : 'Quitar rol'}
          </button>
        </>
      }
    >
      <p>
        <strong>{row.name || row.key}</strong> dejará de entrar a este panel. Su perfil y su progreso en el juego no cambian.
      </p>
      {row.grupos > 0 && (
        <p className="text-xs text-madera-600 bg-papel-100 p-3 rounded-xl border border-papel-300">
          Sus {row.grupos} {row.grupos === 1 ? 'grupo sigue asignado' : 'grupos siguen asignados'} a su correo en el periodo {periodo}, con sus estudiantes. Si
          vuelve a ser docente, los recupera tal como estaban.
        </p>
      )}
      {error && (
        <p role="alert" className="text-carmesi text-xs">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
