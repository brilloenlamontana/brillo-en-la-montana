import { useMemo, useState } from 'react';
import { addAdmin, emailKey, isValidEmail, removeAdmin, type AdminAccount, type AdminSource } from '@/services/adminService';
import { isUnivalleEmail } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, FIELD, PRIMARY_BUTTON, SECONDARY_BUTTON, SMALL_BUTTON, shortDate } from '../format';
import { DialogShell, EmptyState, PageHeader, StatCard } from '../ui';

// Administradores: who has full access to the dashboard, where each one's role comes from, and creating or removing
// them. Only administrators reach this module (AdminPage guards the route; the check below is a second fence).

const SOURCE_LABEL: Record<AdminSource, string> = {
  panel: 'Creado en el panel',
  perfil: 'En su perfil',
  configuracion: 'Archivo de configuración',
};

const SOURCE_TONE: Record<AdminSource, string> = {
  panel: 'bg-musgo-50 text-musgo-700 border-musgo-200',
  perfil: 'bg-papel-200 text-madera-700 border-papel-300',
  configuracion: 'bg-oro-300/40 text-madera-800 border-oro-400',
};

const SOURCE_HELP: Record<AdminSource, string> = {
  panel: 'Lo creó un administrador desde este módulo. Se puede quitar aquí.',
  perfil: 'El rol está guardado en su perfil (por ejemplo, el primer administrador). Se puede quitar aquí.',
  configuracion: 'Está en la lista VITE_ADMIN_EMAILS del archivo .env. Solo se quita editando ese archivo.',
};

// Why the remove button is off for an account (long for the tooltip, short for the line under it, since touch screens
// have no hover), or null when it can be removed.
function removeBlocked(admin: AdminAccount, isMe: boolean): { long: string; short: string } | null {
  if (isMe) return { long: 'No puedes quitarte el rol a ti mismo: pídeselo a otro administrador.', short: 'No puedes quitarte el rol a ti mismo.' };
  if (admin.sources.includes('configuracion'))
    return { long: 'Este administrador está en el archivo de configuración (.env): se quita desde ese archivo.', short: 'Se quita desde el archivo .env.' };
  return null;
}

function AdminPhoto({ admin }: { admin: AdminAccount }) {
  return admin.photoURL ? (
    <img src={admin.photoURL} alt="" referrerPolicy="no-referrer" className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 border-papel-400 object-cover shrink-0" />
  ) : (
    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-madera-800 text-oro-300 flex items-center justify-center font-bold text-sm shrink-0" aria-hidden="true">
      {(admin.name || admin.email).charAt(0).toUpperCase()}
    </div>
  );
}

function AdminRow({ admin, isMe, creator, onRemove }: { admin: AdminAccount; isMe: boolean; creator?: string; onRemove: () => void }) {
  const blocked = removeBlocked(admin, isMe);
  const reasonId = `admin-bloqueo-${admin.email}`;
  return (
    <li className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <AdminPhoto admin={admin} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-madera-800 break-words">{admin.name || 'Sin nombre'}</span>
            {isMe && <span className="px-2 py-0.5 rounded-md bg-madera-800 text-oro-300 text-[11px] font-bold uppercase tracking-wider">Tú</span>}
            {!admin.uid && <span className="px-2 py-0.5 rounded-md bg-papel-200 text-madera-500 text-[11px] font-semibold">Aún no ingresa</span>}
          </p>
          <p className="text-sm text-madera-500 break-all">{admin.email}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {admin.sources.map((source) => (
              <span key={source} className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${SOURCE_TONE[source]}`}>
                {SOURCE_LABEL[source]}
              </span>
            ))}
          </div>
          {admin.createdAt && (
            <p className="text-[11px] text-madera-400 mt-1.5 break-words">
              Creado el {shortDate(admin.createdAt)}
              {creator ? ` por ${creator}` : ''}
            </p>
          )}
        </div>
      </div>
      <div className="pl-[3.25rem] sm:pl-0 sm:shrink-0 sm:self-center sm:text-right">
        {/* A disabled button swallows hover in some browsers, so the explanation sits on its wrapper too. */}
        <span title={blocked?.long} className="inline-block">
          <button
            type="button"
            onClick={onRemove}
            disabled={blocked !== null}
            aria-label={`Quitar rol de administrador a ${admin.name || admin.email}`}
            aria-describedby={blocked ? reasonId : undefined}
            className={`${SMALL_BUTTON} border border-carmesi/40 text-carmesi hover:bg-carmesi-claro disabled:hover:bg-transparent`}
          >
            Quitar rol de administrador
          </button>
        </span>
        {blocked && (
          <p id={reasonId} className="text-[11px] text-madera-400 mt-1">
            {blocked.short}
          </p>
        )}
      </div>
    </li>
  );
}

function NewAdminDialog({ admins, onClose }: { admins: AdminAccount[]; onClose: () => void }) {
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
        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-madera-500 mb-1">Correo</span>
          <input
            type="email"
            autoFocus
            autoComplete="off"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
            }}
            placeholder="nombre.apellido@correounivalle.edu.co"
            aria-invalid={typed && (!valid || already)}
            className={`${FIELD} w-full`}
          />
          {typed && !valid ? (
            <span className="block text-xs text-carmesi mt-1">Ese correo no es válido.</span>
          ) : already ? (
            <span className="block text-xs text-carmesi mt-1">Este correo ya es administrador.</span>
          ) : notUnivalle ? (
            <span className="block text-xs text-oro-600 font-semibold mt-1">No es un correo de Univalle (@correounivalle.edu.co). Verifica que sea la cuenta con la que esa persona inicia sesión.</span>
          ) : (
            <span className="block text-xs text-madera-400 mt-1">Usa su correo institucional de Univalle. Tendrá el rol desde su próximo ingreso.</span>
          )}
        </label>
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
        Su cuenta, su perfil y su progreso en el juego se conservan: solo pierde el rol
        {admin.sources.includes('perfil') ? ' (su perfil queda como estudiante)' : ''}. Puedes volver a darle el rol cuando quieras.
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
  const { user, isAdmin, admins } = useAdminData();
  const [creating, setCreating] = useState(false);
  // The email, not a copy of the account: the list is live and removeAdmin needs its current sources and uid.
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const removing = removingEmail ? admins.find((each) => each.email === removingEmail) : undefined;
  const me = emailKey(user.email ?? '');
  // The signed-in administrator is always on the list, so an empty one means it has not arrived yet.
  const loading = admins.length === 0;
  const nameOf = useMemo(() => new Map(admins.map((each) => [each.email, each.name || each.email])), [admins]);

  // The signed-in account first, then the rest in the service's order (by name).
  const sorted = useMemo(() => [...admins].sort((a, b) => Number(b.email === me) - Number(a.email === me)), [admins, me]);
  const waiting = admins.filter((each) => !each.uid).length;
  const fromConfig = admins.filter((each) => each.sources.includes('configuracion')).length;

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
        description="Quiénes tienen acceso total al panel. Crea nuevos administradores o quítales el rol."
        actions={
          <button type="button" onClick={() => setCreating(true)} className={PRIMARY_BUTTON}>
            <span aria-hidden="true">+</span> Nuevo administrador
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <StatCard label="Administradores" value={loading ? '—' : admins.length} sub="Con acceso total al panel" />
        <StatCard label="Aún no ingresan" value={loading ? '—' : waiting} sub="Creados, sin primer ingreso" />
        <div className="col-span-2 lg:col-span-1">
          <StatCard label="En configuración" value={loading ? '—' : fromConfig} sub="Fijos en el archivo .env" />
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
        {loading ? (
          <EmptyState title="Cargando administradores…" />
        ) : (
          <ul className={`${CARD} divide-y divide-papel-300 overflow-hidden min-w-0`} aria-label="Administradores">
            {sorted.map((admin) => (
              <AdminRow
                key={admin.email}
                admin={admin}
                isMe={admin.email === me}
                creator={admin.createdBy ? (nameOf.get(emailKey(admin.createdBy)) ?? admin.createdBy) : undefined}
                onRemove={() => setRemovingEmail(admin.email)}
              />
            ))}
          </ul>
        )}

        <aside className={`${CARD} p-4 text-sm text-madera-600 space-y-3`}>
          <h2 className="font-serif font-bold text-madera-800">De dónde viene el rol</h2>
          <dl className="space-y-2.5">
            {(Object.keys(SOURCE_LABEL) as AdminSource[]).map((source) => (
              <div key={source}>
                <dt>
                  <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${SOURCE_TONE[source]}`}>{SOURCE_LABEL[source]}</span>
                </dt>
                <dd className="text-xs text-madera-500 mt-1">{SOURCE_HELP[source]}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-madera-400 border-t border-papel-300 pt-3">Nadie puede quitarse el rol a sí mismo, para que el panel nunca quede sin administrador por error.</p>
        </aside>
      </div>

      {creating && <NewAdminDialog admins={admins} onClose={() => setCreating(false)} />}
      {removing && <RemoveAdminDialog key={removing.email} admin={removing} onClose={() => setRemovingEmail(null)} />}
    </>
  );
}
