import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addAdmin, addDocente, emailKey, isValidEmail, removeDocente, renameDocente, setDocenteActivo, type DocenteRecord } from '@/services/adminService';
import { useAdminData } from '../adminDataContext';
import { DANGER_BUTTON, FIELD, PRIMARY_BUTTON, ROW_BUTTON, SECONDARY_BUTTON, TABLE, TABLE_COUNT, TABLE_TOOLBAR, TABLE_WRAP, TD, TD_ACTIONS, TD_START, TH, TH_START, THEAD, TR } from '../format';
import { ActionMenu, DialogShell, EmailField, PageHeader, SearchInput, TableEmpty } from '../ui';

// Teachers: who they are, what they teach in the period on screen and whether they have signed in yet. Only an
// administrator reaches this page (AdminPage gates the route).

type DocenteRow = DocenteRecord & { key: string; grupos: number; estudiantes: number; ingreso: boolean; inactivo: boolean; admin: boolean };

const UNIVALLE_HINT = 'Usa su correo institucional (@correounivalle.edu.co): con esa cuenta inicia sesión.';

export default function DocentesModule() {
  const { docentes, grupos, users, periodo, admins } = useAdminData();
  const adminEmails = useMemo(() => new Set(admins.map((a) => a.email)), [admins]);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<DocenteRow | null>(null);
  const [editing, setEditing] = useState<DocenteRow | null>(null);
  const [toggling, setToggling] = useState<DocenteRow | null>(null);
  const [promoting, setPromoting] = useState<DocenteRow | null>(null);
  // The ⋮ menu of a teacher: editing, then (in red) deactivating or activating, and deleting.
  const actionsOf = (r: DocenteRow) => [
    { label: 'Editar', onClick: () => setEditing(r) },
    ...(r.admin ? [] : [{ label: 'Hacer administrador', onClick: () => setPromoting(r) }]),
    { label: r.inactivo ? 'Activar docente' : 'Desactivar docente', onClick: () => setToggling(r), danger: !r.inactivo },
    { label: 'Eliminar docente', onClick: () => setRemoving(r), danger: true },
  ];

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
          inactivo: d.activo === false,
          admin: adminEmails.has(key),
        };
      }),
    [docentes, grupos, signedIn, adminEmails],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.key.includes(q) || (r.name ?? '').toLowerCase().includes(q));
  }, [rows, search]);

  const inactivos = rows.filter((r) => r.inactivo).length;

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

      <section className={TABLE_WRAP} aria-label="Docentes">
        <div className={TABLE_TOOLBAR}>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nombre o correo" label="Buscar docente por nombre o correo" />
          <p className={TABLE_COUNT}>
            {visible.length} {visible.length === 1 ? 'docente' : 'docentes'}
            {inactivos > 0 && ` · ${inactivos} desactivado${inactivos === 1 ? '' : 's'}`} · grupos del periodo {periodo}
          </p>
        </div>
        {rows.length === 0 ? (
          <TableEmpty title="Todavía no hay docentes">Créalos con «Nuevo docente» y su correo institucional.</TableEmpty>
        ) : visible.length === 0 ? (
          <TableEmpty title="Ningún docente coincide con la búsqueda" />
        ) : (
          <table className={TABLE}>
            <colgroup>
              <col />
              <col className="hidden sm:table-column w-24" />
              <col className="hidden sm:table-column w-28" />
              <col className="hidden md:table-column w-40" />
              <col className="w-36" />
            </colgroup>
            <thead className={THEAD}>
              <tr>
                <th className={TH_START}>Docente</th>
                <th className={`${TH} hidden sm:table-cell`}>Grupos</th>
                <th className={`${TH} hidden sm:table-cell`}>Estudiantes</th>
                <th className={`${TH} hidden md:table-cell`}>Acceso</th>
                <th className={TH}>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.key} className={TR}>
                  <td className={TD_START}>
                    <DocenteName row={r} />
                    {/* Without the «Acceso» column the state goes under the name. */}
                    <span className="md:hidden inline-block mt-1">
                      <SignedInChip ingreso={r.ingreso} inactivo={r.inactivo} />
                    </span>
                  </td>
                  <td className={`${TD} hidden sm:table-cell font-semibold text-madera-800`}>{r.grupos}</td>
                  <td className={`${TD} hidden sm:table-cell font-semibold text-madera-800`}>{r.estudiantes}</td>
                  <td className={`${TD} hidden md:table-cell`}>
                    <SignedInChip ingreso={r.ingreso} inactivo={r.inactivo} />
                  </td>
                  <td className={TD_ACTIONS}>
                    <span className="flex justify-end items-center gap-1">
                      <MateriasLink row={r} />
                      <ActionMenu label={`Opciones de ${r.name || r.key}`} actions={actionsOf(r)} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {creating && <NuevoDocenteDialog onClose={() => setCreating(false)} />}
      {removing && <EliminarDialog row={removing} periodo={periodo} onClose={() => setRemoving(null)} />}
      {editing && <EditarDialog key={editing.key} row={editing} onClose={() => setEditing(null)} />}
      {toggling && <ActivoDialog row={toggling} onClose={() => setToggling(null)} />}
      {promoting && <AdminDialog row={promoting} onClose={() => setPromoting(null)} />}
    </>
  );
}

function DocenteName({ row }: { row: DocenteRow }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold text-madera-800 flex items-center gap-2 min-w-0">
        <span className="truncate">{row.name || 'Sin nombre'}</span>
        {row.admin && <span className="shrink-0 inline-flex items-center h-5 px-2 rounded-md bg-madera-800 text-oro-300 text-[10px] leading-none font-bold uppercase tracking-wider">Admin</span>}
      </p>
      <p className="text-xs text-madera-500 break-all">{row.key}</p>
    </div>
  );
}

function SignedInChip({ ingreso, inactivo }: { ingreso: boolean; inactivo: boolean }) {
  if (inactivo) return <span className="inline-block px-2.5 py-1 rounded-full bg-carmesi-claro text-carmesi text-xs font-bold whitespace-nowrap">Desactivado</span>;
  return ingreso ? (
    <span className="inline-block px-2.5 py-1 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold whitespace-nowrap">Ha ingresado</span>
  ) : (
    <span className="inline-block px-2.5 py-1 rounded-full bg-papel-200 text-madera-500 text-xs font-bold whitespace-nowrap">Aún no ingresa</span>
  );
}

function MateriasLink({ row }: { row: DocenteRow }) {
  return (
    <Link
      to={`/admin/materias?docente=${encodeURIComponent(row.key)}`}
      className={ROW_BUTTON}
      title={`Materias y grupos de ${row.name || row.key}`}
    >
      Materias
    </Link>
  );
}

function NuevoDocenteDialog({ onClose }: { onClose: () => void }) {
  const { users, docentes } = useAdminData();
  // Who is already a teacher is not suggested again.
  const yaDocentes = useMemo(() => new Set(docentes.map((d) => emailKey(d.email))), [docentes]);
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
        <div className="grid gap-1.5">
          <span className="text-xs font-bold text-madera-600">Correo institucional</span>
          <EmailField
            value={email}
            onChange={setEmail}
            onPick={(person) => !name.trim() && setName(person.nombresApellidos || person.name || '')}
            people={users}
            exclude={yaDocentes}
            placeholder="Escribe un correo, un nombre o un código"
            label="Correo institucional del docente"
            autoFocus
            className={`${FIELD} w-full`}
          />
          <span className="text-xs text-madera-400">{UNIVALLE_HINT}</span>
        </div>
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

function EliminarDialog({ row, periodo, onClose }: { row: DocenteRow; periodo: string; onClose: () => void }) {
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
      setError('No se pudo eliminar el docente. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Eliminar docente"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={confirm} disabled={busy} className={DANGER_BUTTON}>
            {busy ? 'Eliminando…' : 'Eliminar docente'}
          </button>
        </>
      }
    >
      <p>
        <strong>{row.name || row.key}</strong> deja de ser docente y ya no podrá entrar a este panel. Su perfil y su progreso en el juego no cambian.
      </p>
      <p className="text-xs text-madera-500">Si solo quieres impedirle la entrada por un tiempo, usa «Desactivar docente»: se puede revertir.</p>
      {row.grupos > 0 && (
        <p className="text-xs text-madera-600 bg-papel-100 p-3 rounded-xl border border-papel-300">
          Sus {row.grupos} {row.grupos === 1 ? 'grupo sigue asignado' : 'grupos siguen asignados'} a su correo en el periodo {periodo}, con sus estudiantes. Si
          lo vuelves a crear con el mismo correo, los recupera tal como estaban.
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

// Renames a teacher. Their email is the key of the role and stays; when they sign in with their Univalle account the
// name is replaced by the real one of that account anyway.
function EditarDialog({ row, onClose }: { row: DocenteRow; onClose: () => void }) {
  const [name, setName] = useState(row.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe el nombre del docente.');
    setBusy(true);
    setError(null);
    try {
      await renameDocente(row.key, name);
      onClose();
    } catch (err) {
      console.error('Could not rename the teacher:', err);
      setError('No se pudo guardar. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Editar docente"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" form="editar-docente" disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="editar-docente" onSubmit={(event) => void submit(event)} className="grid gap-3" noValidate>
        <label className="grid gap-1.5">
          <span className="text-xs font-bold text-madera-600">Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellidos" className={`${FIELD} w-full`} autoComplete="off" autoFocus />
        </label>
        <p className="text-xs text-madera-500">
          Correo: <strong className="text-madera-700 break-all">{row.key}</strong>. El correo no se cambia: para usar otro, elimina el docente y créalo de nuevo.
          {row.nameFromAccount || row.ingreso ? ' Cuando ingresa con su cuenta de Univalle, el nombre se actualiza con el de su cuenta.' : ' Cuando ingrese con su cuenta de Univalle, el nombre se cambiará por el de su cuenta.'}
        </p>
        {error && (
          <p role="alert" className="text-carmesi text-xs">
            {error}
          </p>
        )}
      </form>
    </DialogShell>
  );
}

// Deactivating keeps everything (groups, students, the role itself) but closes the dashboard to the teacher until they
// are activated again.
function ActivoDialog({ row, onClose }: { row: DocenteRow; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activar = row.inactivo;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await setDocenteActivo(row.key, activar);
      onClose();
    } catch (err) {
      console.error('Could not change the teacher state:', err);
      setError('No se pudo guardar. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title={activar ? 'Activar docente' : 'Desactivar docente'}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={() => void confirm()} disabled={busy} className={activar ? PRIMARY_BUTTON : DANGER_BUTTON}>
            {busy ? 'Guardando…' : activar ? 'Activar' : 'Desactivar'}
          </button>
        </>
      }
    >
      {activar ? (
        <p>
          <strong>{row.name || row.key}</strong> podrá volver a entrar al panel y ver las fichas de los estudiantes de sus grupos.
        </p>
      ) : (
        <>
          <p>
            <strong>{row.name || row.key}</strong> no podrá entrar al panel mientras esté desactivado.
          </p>
          <p className="text-xs text-madera-500">Sus grupos y sus estudiantes se conservan. Puedes activarlo de nuevo cuando quieras.</p>
        </>
      )}
      {error && (
        <p role="alert" className="text-carmesi text-xs">
          {error}
        </p>
      )}
    </DialogShell>
  );
}

// A teacher can also be an administrator: they keep their groups and get full access to the dashboard.
function AdminDialog({ row, onClose }: { row: DocenteRow; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await addAdmin(row.key, row.name ?? '');
      onClose();
    } catch (err) {
      console.error('Could not make the teacher an administrator:', err);
      setError('No se pudo guardar. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Hacer administrador"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={() => void confirm()} disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Guardando…' : 'Hacer administrador'}
          </button>
        </>
      }
    >
      <p>
        <strong>{row.name || row.key}</strong> sigue siendo docente, con sus grupos, y además tendrá <strong>acceso total</strong> al panel: ver a todos los
        estudiantes, restablecer su progreso y crear docentes y administradores.
      </p>
      <p className="text-xs text-madera-500">Se le puede quitar el rol de administrador desde «Administradores».</p>
      {error && (
        <p role="alert" className="text-carmesi text-xs">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
