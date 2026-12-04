import { useMemo, useState } from 'react';
import { addAdmin, addDocente, emailKey, isValidEmail, removeAdmin, removeDocente, renameAdmin, setDocenteActivo, type AdminAccount } from '@/services/adminService';
import { isUnivalleEmail } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { DANGER_BUTTON, FIELD, PRIMARY_BUTTON, SECONDARY_BUTTON, shortDate, TABLE, TABLE_COUNT, TABLE_TOOLBAR, TABLE_WRAP, TD, TD_ACTIONS, TD_START, TH, TH_START, THEAD, TR } from '../format';
import { ActionMenu, DialogShell, EmailField, EmptyState, PageHeader, SearchInput, TableEmpty } from '../ui';

// Administradores: who has full access to the dashboard, and creating, renaming or removing them. Only administrators
// reach this module (AdminPage guards the route; the check below is a second fence). Where a role comes from is
// technical and is not shown: an administrator only sees who they are and what they may do with each one.

// Only the administrators created from this module keep a name of their own here; the others take it from their
// account.
const canRename = (admin: AdminAccount) => admin.sources.includes('panel');

// The signed-in administrator and the fixed ones (VITE_ADMIN_EMAILS) cannot be removed from here: their ⋮ menu just
// does not offer it.
const canRemove = (admin: AdminAccount, isMe: boolean) => !isMe && !admin.sources.includes('configuracion');

function AdminPhoto({ admin }: { admin: AdminAccount }) {
  return admin.photoURL ? (
    <img src={admin.photoURL} alt="" referrerPolicy="no-referrer" className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 border-papel-400 object-cover shrink-0" />
  ) : (
    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-madera-800 text-oro-300 flex items-center justify-center font-bold text-sm shrink-0" aria-hidden="true">
      {(admin.name || admin.email).charAt(0).toUpperCase()}
    </div>
  );
}

type DocenteState = 'activo' | 'inactivo' | 'no';

function AdminRow({
  admin,
  isMe,
  creator,
  docente,
  onRemove,
  onEdit,
  onDocente,
}: {
  admin: AdminAccount;
  isMe: boolean;
  creator?: string;
  docente: DocenteState;
  onRemove: () => void;
  onEdit: () => void;
  onDocente: () => void;
}) {
  const actions = [
    ...(canRename(admin) ? [{ label: 'Editar nombre', onClick: onEdit }] : []),
    { label: docente === 'activo' ? 'Quitar como docente' : 'Marcar como docente', onClick: onDocente },
    ...(canRemove(admin, isMe) ? [{ label: 'Quitar rol de administrador', onClick: onRemove, danger: true }] : []),
  ];
  const docenteChip =
    docente === 'activo' ? (
      <span className="inline-block px-2.5 py-1 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold whitespace-nowrap">Docente</span>
    ) : (
      <span className="text-xs text-madera-400">—</span>
    );
  const ingresoChip = admin.uid ? (
    <span className="inline-block px-2.5 py-1 rounded-full bg-musgo-50 text-musgo-700 text-xs font-bold whitespace-nowrap">Ha ingresado</span>
  ) : (
    <span className="inline-block px-2.5 py-1 rounded-full bg-papel-200 text-madera-500 text-xs font-bold whitespace-nowrap">Aún no ingresa</span>
  );
  return (
    <tr className={TR}>
      <td className={TD_START}>
        <div className="flex items-center gap-3 min-w-0">
          <AdminPhoto admin={admin} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-madera-800 break-words">{admin.name || 'Sin nombre'}</span>
              {isMe && <span className="inline-flex items-center h-5 px-2 rounded-md bg-madera-800 text-oro-300 text-[11px] leading-none font-bold uppercase tracking-wider">Tú</span>}
            </p>
            <p className="text-xs text-madera-500 truncate" title={admin.email}>
              {admin.email}
            </p>
            {/* Without their columns, the states go under the name. */}
            <span className="md:hidden flex flex-wrap gap-1.5 mt-1">
              {docente === 'activo' && docenteChip}
              {ingresoChip}
            </span>
          </div>
        </div>
      </td>
      <td className={`${TD} hidden md:table-cell`}>{docenteChip}</td>
      <td className={`${TD} hidden md:table-cell`}>{ingresoChip}</td>
      <td className={`${TD} hidden lg:table-cell text-xs text-madera-500`}>
        {admin.createdAt ? (
          <>
            {shortDate(admin.createdAt)}
            {creator && <span className="block truncate">por {creator}</span>}
          </>
        ) : (
          '—'
        )}
      </td>
      <td className={TD_ACTIONS}>
        <span className="flex justify-end">
          <ActionMenu label={`Opciones de ${admin.name || admin.email}`} actions={actions} />
        </span>
      </td>
    </tr>
  );
}

function NewAdminDialog({ admins, onClose }: { admins: AdminAccount[]; onClose: () => void }) {
  const { users } = useAdminData();
  // Who is already an administrator is not suggested again.
  const yaAdmins = useMemo(() => new Set(admins.map((each) => each.email)), [admins]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const key = emailKey(email);
  const typed = key.length > 0;
  const valid = isValidEmail(key);
  const already = admins.some((each) => each.email === key);
  const notUnivalle = valid && !isUnivalleEmail(key);

  const save = async () => {
    if (saving) return;
    if (!valid) return setError('Escribe un correo válido.');
    if (already) return setError('Este correo ya es administrador.');
    setSaving(true);
    setError('');
    try {
      await addAdmin(key, name);
      onClose();
    } catch (cause) {
      console.error('Could not add the administrator:', cause);
      setError('No se pudo crear el administrador. Intenta de nuevo.');
      setSaving(false);
    }
  };

  return (
    <DialogShell
      title="Nuevo administrador"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" form="nuevo-administrador" disabled={saving || !valid || already} className={PRIMARY_BUTTON}>
            {saving ? 'Creando…' : 'Crear administrador'}
          </button>
        </>
      }
    >
      <div className="p-3.5 rounded-xl border border-carmesi/30 bg-carmesi-claro text-carmesi">
        <p className="font-bold">Un administrador tiene acceso total</p>
        <p className="mt-1 text-xs leading-relaxed">
          Podrá ver a todos los estudiantes y sus datos, restablecer el progreso de cualquier jugador, crear docentes y crear o quitar otros administradores.
          Dale este rol solo a personas de confianza.
        </p>
      </div>
      {/* The submit button lives in the dialog footer (form="nuevo-administrador"), so Enter also creates. */}
      <form
        id="nuevo-administrador"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-madera-500 mb-1">Correo</span>
          <EmailField
            value={email}
            onChange={(value) => {
              setEmail(value);
              setError('');
            }}
            onPick={(person) => !name.trim() && setName(person.nombresApellidos || person.name || '')}
            people={users}
            exclude={yaAdmins}
            placeholder="Escribe un correo, un nombre o un código"
            label="Correo del nuevo administrador"
            autoFocus
            className={`${FIELD} w-full`}
          />
          {typed && !valid ? (
            <span className="block text-xs text-carmesi mt-1">Ese correo no es válido.</span>
          ) : already ? (
            <span className="block text-xs text-carmesi mt-1">Este correo ya es administrador.</span>
          ) : notUnivalle ? (
            <span className="block text-xs text-oro-600 font-semibold mt-1">No es un correo de Univalle (@correounivalle.edu.co). Verifica que sea la cuenta con la que esa persona inicia sesión.</span>
          ) : null}
        </div>
        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-madera-500 mb-1">
            Nombre <span className="normal-case font-medium text-madera-400">(opcional)</span>
          </span>
          <input
            value={name}
            autoComplete="off"
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombres y apellidos"
            className={`${FIELD} w-full`}
          />
        </label>
      </form>
      {error && (
        <p role="alert" className="text-sm font-semibold text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}

function RemoveAdminDialog({ admin, onClose }: { admin: AdminAccount; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await removeAdmin(admin);
      onClose();
    } catch (cause) {
      console.error('Could not remove the administrator:', cause);
      setError('No se pudo quitar el rol. Intenta de nuevo.');
      setSaving(false);
    }
  };
  return (
    <DialogShell
      title="Quitar rol de administrador"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={remove} disabled={saving} className={DANGER_BUTTON}>
            {saving ? 'Quitando…' : 'Quitar rol'}
          </button>
        </>
      }
    >
      <p>
        <strong className="text-madera-800 break-words">{admin.name || admin.email}</strong>
        {admin.name && <span className="text-madera-500 break-all"> ({admin.email})</span>} dejará de ser administrador y ya no podrá entrar a este panel.
      </p>
      <p className="text-xs text-madera-500">
        Su cuenta y su progreso en el juego se conservan: solo pierde el rol. Puedes volver a darle el rol cuando quieras.
      </p>
      {error && (
        <p role="alert" className="text-sm font-semibold text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}

export default function AdministradoresModule() {
  const { user, isAdmin, admins, docentes } = useAdminData();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  // The email, not a copy of the account: the list is live and removeAdmin needs its current sources and uid.
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const removing = removingEmail ? admins.find((each) => each.email === removingEmail) : undefined;
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const editing = editingEmail ? admins.find((each) => each.email === editingEmail) : undefined;
  const [docenteEmail, setDocenteEmail] = useState<string | null>(null);
  const docenteOf = docenteEmail ? admins.find((each) => each.email === docenteEmail) : undefined;
  const me = emailKey(user.email ?? '');
  // The signed-in administrator is always on the list, so an empty one means it has not arrived yet.
  const loading = admins.length === 0;
  const nameOf = useMemo(() => new Map(admins.map((each) => [each.email, each.name || each.email])), [admins]);
  // Whether each administrator also teaches (a teacher account of theirs, active or deactivated).
  const docenteState = useMemo(() => {
    const byEmail = new Map(docentes.map((d) => [emailKey(d.email), d.activo === false ? 'inactivo' : 'activo'] as const));
    return (email: string): DocenteState => byEmail.get(email) ?? 'no';
  }, [docentes]);

  // The signed-in account first, then the rest in the service's order (by name).
  const sorted = useMemo(() => [...admins].sort((a, b) => Number(b.email === me) - Number(a.email === me)), [admins, me]);
  const q = search.trim().toLowerCase();
  const visible = sorted.filter((a) => !q || a.email.includes(q) || (a.name ?? '').toLowerCase().includes(q));
  const waiting = admins.filter((each) => !each.uid).length;

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Administradores" />
        <EmptyState title="Solo los administradores ven este módulo." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Administradores"
        description="Quiénes tienen acceso total al panel. Un administrador también puede ser docente y tener sus propios grupos."
        actions={
          <button type="button" onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
            <span aria-hidden="true">+</span> Nuevo administrador
          </button>
        }
      />

      <section className={TABLE_WRAP} aria-label="Administradores">
        <div className={TABLE_TOOLBAR}>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nombre o correo" label="Buscar administrador por nombre o correo" />
          <p className={TABLE_COUNT}>
            {loading ? 'Cargando…' : `${visible.length} ${visible.length === 1 ? 'administrador' : 'administradores'}${waiting ? ` · ${waiting} aún no ${waiting === 1 ? 'ingresa' : 'ingresan'}` : ''}`}
          </p>
        </div>
        {loading ? (
          <TableEmpty title="Cargando administradores…" />
        ) : visible.length === 0 ? (
          <TableEmpty title="Ningún administrador coincide con la búsqueda" />
        ) : (
          <table className={TABLE}>
            <colgroup>
              <col />
              <col className="hidden md:table-column w-28" />
              <col className="hidden md:table-column w-36" />
              <col className="hidden lg:table-column w-48" />
              <col className="w-16" />
            </colgroup>
            <thead className={THEAD}>
              <tr>
                <th className={TH_START}>Administrador</th>
                <th className={`${TH} hidden md:table-cell`}>Docente</th>
                <th className={`${TH} hidden md:table-cell`}>Acceso</th>
                <th className={`${TH} hidden lg:table-cell`}>Creado</th>
                <th className={TH}>
                  <span className="sr-only">Opciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((admin) => (
                <AdminRow
                  key={admin.email}
                  admin={admin}
                  isMe={admin.email === me}
                  creator={admin.createdBy ? (nameOf.get(emailKey(admin.createdBy)) ?? admin.createdBy) : undefined}
                  docente={docenteState(admin.email)}
                  onRemove={() => setRemovingEmail(admin.email)}
                  onEdit={() => setEditingEmail(admin.email)}
                  onDocente={() => setDocenteEmail(admin.email)}
                />
              ))}
            </tbody>
          </table>
        )}
      </section>

      {creating && <NewAdminDialog admins={admins} onClose={() => setCreating(false)} />}
      {removing && <RemoveAdminDialog key={removing.email} admin={removing} onClose={() => setRemovingEmail(null)} />}
      {editing && <RenameAdminDialog key={editing.email} admin={editing} onClose={() => setEditingEmail(null)} />}
      {docenteOf && <DocenteRolDialog key={docenteOf.email} admin={docenteOf} state={docenteState(docenteOf.email)} onClose={() => setDocenteEmail(null)} />}
    </>
  );
}

// Renames an administrator created from this module. When they sign in with their Univalle account, the name is
// replaced by the real one of that account anyway.
function RenameAdminDialog({ admin, onClose }: { admin: AdminAccount; onClose: () => void }) {
  const [name, setName] = useState(admin.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (saving) return;
    if (!name.trim()) return setError('Escribe el nombre.');
    setSaving(true);
    setError('');
    try {
      await renameAdmin(admin.email, name);
      onClose();
    } catch (cause) {
      console.error('Could not rename the administrator:', cause);
      setError('No se pudo guardar. Intenta de nuevo.');
      setSaving(false);
    }
  };
  return (
    <DialogShell
      title="Editar administrador"
      onClose={saving ? () => undefined : onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" form="editar-administrador" disabled={saving} className={PRIMARY_BUTTON}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="editar-administrador"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-madera-500 mb-1">Nombre</span>
          <input value={name} autoFocus autoComplete="off" maxLength={120} onChange={(event) => setName(event.target.value)} className={`${FIELD} w-full`} />
        </label>
        <p className="text-xs text-madera-500">
          Correo: <strong className="text-madera-700 break-all">{admin.email}</strong>. Cuando ingresa con su cuenta de Univalle, el nombre se actualiza con el de su cuenta.
        </p>
      </form>
      {error && (
        <p role="alert" className="text-sm font-semibold text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}

// Makes an administrator a teacher too (so they can have their own groups and see them in «Mis materias»), or stops
// them being one. Their administrator role does not change either way.
function DocenteRolDialog({ admin, state, onClose }: { admin: AdminAccount; state: DocenteState; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const marcar = state !== 'activo';
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (!marcar) await removeDocente(admin.email);
      else if (state === 'inactivo') await setDocenteActivo(admin.email, true);
      else await addDocente(admin.email, admin.name ?? '');
      onClose();
    } catch (cause) {
      console.error('Could not change the teacher role:', cause);
      setError('No se pudo guardar. Intenta de nuevo.');
      setSaving(false);
    }
  };
  return (
    <DialogShell
      title={marcar ? 'Marcar como docente' : 'Quitar como docente'}
      onClose={saving ? () => undefined : onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="button" onClick={() => void save()} disabled={saving} className={marcar ? PRIMARY_BUTTON : DANGER_BUTTON}>
            {saving ? 'Guardando…' : marcar ? 'Marcar como docente' : 'Quitar como docente'}
          </button>
        </>
      }
    >
      {marcar ? (
        <p>
          <strong>{admin.name || admin.email}</strong> aparecerá también en «Docentes» y se le podrán asignar grupos de materias, que verá en «Mis materias» y «Mis
          estudiantes».
        </p>
      ) : (
        <>
          <p>
            <strong>{admin.name || admin.email}</strong> deja de aparecer en «Docentes». Sigue siendo administrador.
          </p>
          <p className="text-xs text-madera-500">Los grupos que tenga asignados conservan su correo; puedes reasignarlos desde «Materias y grupos».</p>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
