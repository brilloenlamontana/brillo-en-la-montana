import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { emailKey, type AdminUserRecord } from '@/services/adminService';
import { assignStudents, isCodigoMateria, isGrupo, normalizeCodigo, parseEmails, removeGrupo, saveGrupo, unassignStudent, type Grupo } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { CARD, FIELD, nextGrupo, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, SMALL_BUTTON, SMALL_FIELD } from '../format';
import { DialogShell, EmptyState, PageHeader } from '../ui';

// Courses and their groups in the period on screen. Administrators create courses and groups, give each group a
// teacher and assign its students by email; a teacher only reads their own groups and who is in them.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The groups by course, in code order.
function byCourse(grupos: Grupo[]): [string, Grupo[]][] {
  const byCode = new Map<string, Grupo[]>();
  for (const g of grupos) byCode.set(g.codigo, [...(byCode.get(g.codigo) ?? []), g]);
  return [...byCode.entries()].sort(([a], [b]) => a.localeCompare(b));
}

// Registered students by email (name, or '' when the profile has none), to tell who already signed up.
function namesByEmail(users: AdminUserRecord[]) {
  return new Map(users.map((u) => [emailKey(u.email), u.nombresApellidos || u.name || '']));
}

const failure = 'No se pudo guardar. Revisa la conexión y los permisos de administrador.';

export default function MateriasModule() {
  const { isAdmin } = useAdminData();
  return isAdmin ? <AdminMaterias /> : <DocenteMaterias />;
}

// --- Administrator ---

function AdminMaterias() {
  const { periodo, grupos, materias, docentes, docenteName, users } = useAdminData();
  const [params, setParams] = useSearchParams();
  const docente = params.get('docente')?.toLowerCase() ?? '';
  const [buscar, setBuscar] = useState('');
  const [nueva, setNueva] = useState(false);
  // The group whose students are open (kept by id so the dialog follows live changes).
  const [abierto, setAbierto] = useState<string | null>(null);

  const setDocente = (email: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (email) next.set('docente', email);
        else next.delete('docente');
        return next;
      },
      { replace: true },
    );

  // Every teacher that can be chosen: the registered ones plus any still named by a group.
  const opciones = useMemo(() => {
    const emails = new Set([...docentes.map((d) => emailKey(d.email)), ...grupos.map((g) => g.docente).filter(Boolean)]);
    return [...emails].map((email) => ({ email, name: docenteName(email) })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [docentes, grupos, docenteName]);

  const q = buscar.trim().toLowerCase();
  const filtrados = grupos.filter(
    (g) => (!docente || g.docente === docente) && (!q || g.codigo.toLowerCase().includes(q) || (materias[g.codigo] ?? '').toLowerCase().includes(q)),
  );
  const cursos = byCourse(filtrados);
  const todos = byCourse(grupos);
  const asignados = new Set(grupos.flatMap((g) => g.estudiantes)).size;
  const grupoAbierto = grupos.find((g) => g.id === abierto);
  const filtrando = Boolean(docente || q);

  return (
    <>
      <PageHeader
        title="Materias y grupos"
        description={`Las materias del periodo ${periodo}, sus grupos, el docente de cada uno y sus estudiantes.`}
        actions={
          <button onClick={() => setNueva(true)} disabled={opciones.length === 0} title={opciones.length === 0 ? 'Primero registra un docente' : undefined} className={PRIMARY_BUTTON}>
            <span aria-hidden="true">+</span> Nueva materia
          </button>
        }
      />

      {grupos.length === 0 ? (
        <EmptyState title={`El periodo ${periodo} aún no tiene materias`}>
          {opciones.length === 0 ? 'Registra primero a los docentes en el módulo «Docentes»; luego crea aquí sus materias.' : 'Crea la primera con «Nueva materia» y asígnale un docente.'}
        </EmptyState>
      ) : (
        <>
          <div className={`${CARD} p-3 sm:p-4 mb-4 flex flex-col md:flex-row md:items-center gap-2.5`}>
            <select value={docente} onChange={(e) => setDocente(e.target.value)} aria-label="Filtrar por docente" className={`${FIELD} py-2.5 md:w-72 min-w-0`}>
              <option value="">Todos los docentes</option>
              {opciones.map((o) => (
                <option key={o.email} value={o.email}>
                  {o.name}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Buscar por código o nombre"
              aria-label="Buscar materia por código o nombre"
              className={`${FIELD} py-2.5 flex-1 min-w-0`}
            />
            <p className="text-xs text-madera-500 md:ml-2 md:text-right shrink-0">
              {plural(todos.length, 'materia', 'materias')} · {plural(grupos.length, 'grupo', 'grupos')} · {plural(asignados, 'estudiante asignado', 'estudiantes asignados')}
            </p>
          </div>

          {cursos.length === 0 ? (
            <EmptyState title="Ninguna materia coincide con el filtro">
              {filtrando && (
                <button
                  onClick={() => {
                    setBuscar('');
                    setDocente('');
                  }}
                  className="underline cursor-pointer text-madera-600 hover:text-madera-800"
                >
                  Quitar los filtros
                </button>
              )}
            </EmptyState>
          ) : (
            <ul className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
              {cursos.map(([codigo, delCurso]) => (
                <CourseCard
                  key={codigo}
                  codigo={codigo}
                  nombre={materias[codigo]}
                  grupos={delCurso}
                  // «+ Grupo» must compare against every group of the course, not only the filtered ones.
                  todos={grupos.filter((g) => g.codigo === codigo)}
                  opciones={opciones}
                  docenteSugerido={docente}
                  onOpen={(g) => setAbierto(g.id)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {nueva && <NuevaMateriaDialog opciones={opciones} docenteSugerido={docente} onClose={() => setNueva(false)} />}
      {grupoAbierto && (
        <AsignarDialog
          grupo={grupoAbierto}
          nombre={materias[grupoAbierto.codigo] ?? ''}
          docente={docenteName(grupoAbierto.docente)}
          periodo={periodo}
          registrados={users}
          onClose={() => setAbierto(null)}
        />
      )}
    </>
  );
}

type Opcion = { email: string; name: string };

type CourseCardProps = {
  codigo: string;
  nombre?: string;
  // The groups shown (filtered) and every group of the course (for the next free number).
  grupos: Grupo[];
  todos: Grupo[];
  opciones: Opcion[];
  docenteSugerido: string;
  onOpen: (grupo: Grupo) => void;
};

// A course with its groups as rows; a group is added from the card itself («+ Grupo») and removed with ✕ after a confirmation.
function CourseCard({ codigo, nombre, grupos, todos, opciones, docenteSugerido, onOpen }: CourseCardProps) {
  const { periodo, docenteName } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [numero, setNumero] = useState('');
  const [docente, setDocente] = useState('');

  const run = async (action: () => Promise<void>, log: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      console.error(log, err);
      setError(failure);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const abrir = () => {
    setAgregando(true);
    setNumero(nextGrupo(todos));
    // The filtered teacher first, else the one who already teaches this course.
    setDocente(docenteSugerido || todos[todos.length - 1]?.docente || '');
    setError(null);
  };

  const agregar = async (event: FormEvent) => {
    event.preventDefault();
    if (!isGrupo(numero)) return setError('El grupo es un número, por ejemplo 02.');
    if (todos.some((g) => Number(g.grupo) === Number(numero))) return setError(`El grupo ${numero.padStart(2, '0')} ya existe en esta materia.`);
    if (!docente) return setError('Elige el docente del grupo.');
    if (await run(() => saveGrupo(periodo, { codigo, nombre: '', grupo: numero, docente }), 'Could not add the group:')) setAgregando(false);
  };

  const quitar = async (id: string) => {
    if (await run(() => removeGrupo(periodo, id), 'Could not remove the group:')) setRemoving(null);
  };

  const estudiantes = grupos.reduce((n, g) => n + g.estudiantes.length, 0);

  return (
    <li className={`${CARD} overflow-hidden`}>
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
        <div className="min-w-0">
          <h2 className="font-serif font-bold text-lg text-madera-800 leading-tight">{nombre || 'Materia sin nombre'}</h2>
          <p className="text-xs text-madera-500 mt-0.5">
            <span className="font-mono">{codigo}</span> · {plural(grupos.length, 'grupo', 'grupos')} · {plural(estudiantes, 'estudiante', 'estudiantes')}
          </p>
        </div>
        {!agregando && (
          <button onClick={abrir} disabled={busy} className={`${SMALL_BUTTON} text-madera-700 hover:bg-papel-300 border border-papel-400`}>
            + Grupo
          </button>
        )}
      </div>

      <ul className="divide-y divide-papel-300 border-t border-papel-300">
        {grupos.map((g) => (
          <li key={g.id} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-2.5 bg-papel-100">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-madera-800">Grupo {g.grupo}</p>
              <p className="text-xs text-madera-500 truncate" title={g.docente}>
                {g.docente ? docenteName(g.docente) : 'Sin docente'} · {plural(g.estudiantes.length, 'estudiante', 'estudiantes')}
              </p>
            </div>
            <span className="flex items-center gap-1 shrink-0">
              {removing === g.id ? (
                <>
                  <span className="text-xs text-carmesi font-semibold mr-1">¿Quitar el grupo?</span>
                  <button onClick={() => void quitar(g.id)} disabled={busy} className={`${SMALL_BUTTON} bg-carmesi text-papel-50`}>
                    Quitar
                  </button>
                  <button onClick={() => setRemoving(null)} disabled={busy} className={`${SMALL_BUTTON} border border-madera-400 text-madera-700`}>
                    No
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to={`/admin/estudiantes?grupo=${encodeURIComponent(g.id)}`}
                    className={`${SMALL_BUTTON} border border-papel-400 text-madera-700 hover:bg-papel-300`}
                    title="Ver el avance en el juego de los estudiantes de este grupo"
                  >
                    Avance
                  </Link>
                  <button onClick={() => onOpen(g)} className={`${SMALL_BUTTON} bg-madera-600 hover:bg-madera-700 text-papel-100`} title="Asignar o quitar los estudiantes del grupo">
                    Estudiantes
                  </button>
                  <button
                    onClick={() => setRemoving(g.id)}
                    aria-label={`Quitar el grupo ${g.grupo} de ${codigo}`}
                    title="Quitar el grupo (su lista de estudiantes se pierde)"
                    className="w-7 h-7 rounded-lg text-carmesi hover:bg-carmesi-claro text-xs cursor-pointer flex items-center justify-center"
                  >
                    ✕
                  </button>
                </>
              )}
            </span>
          </li>
        ))}
        {agregando && (
          <li className="px-4 py-2.5 bg-papel-100">
            <form onSubmit={(event) => void agregar(event)} className="flex flex-wrap items-center gap-2">
              <label className="text-sm font-semibold text-madera-800" htmlFor={`grupo-${codigo}`}>
                Grupo
              </label>
              <input
                id={`grupo-${codigo}`}
                value={numero}
                onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
                maxLength={3}
                autoFocus
                className={`${SMALL_FIELD} w-16 font-mono`}
                autoComplete="off"
              />
              <select value={docente} onChange={(e) => setDocente(e.target.value)} aria-label="Docente del grupo" className={`${SMALL_FIELD} flex-1 min-w-[10rem]`}>
                <option value="">Docente…</option>
                {opciones.map((o) => (
                  <option key={o.email} value={o.email}>
                    {o.name}
                  </option>
                ))}
              </select>
              <span className="flex gap-2 ml-auto">
                <button type="button" onClick={() => setAgregando(false)} disabled={busy} className={`${SMALL_BUTTON} text-madera-600 hover:bg-papel-200`}>
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className={`${SMALL_BUTTON} bg-musgo-600 hover:bg-musgo-700 text-white`}>
                  Agregar
                </button>
              </span>
            </form>
          </li>
        )}
      </ul>
      {error && <p className="px-4 py-2 text-xs text-carmesi border-t border-papel-300">{error}</p>}
    </li>
  );
}

// A new course: its code, name, first group and teacher. A known code fills the name from the catalogue.
function NuevaMateriaDialog({ opciones, docenteSugerido, onClose }: { opciones: Opcion[]; docenteSugerido: string; onClose: () => void }) {
  const { periodo, materias, grupos } = useAdminData();
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [grupo, setGrupo] = useState('01');
  const [docente, setDocente] = useState(docenteSugerido);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conocido = materias[normalizeCodigo(codigo)];

  const guardar = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!isCodigoMateria(codigo)) return setError('El código de la materia son seis dígitos y una letra, por ejemplo 750047C.');
    if (!nombre.trim() && !conocido) return setError('Escribe el nombre de la materia.');
    if (!isGrupo(grupo)) return setError('El grupo es un número, por ejemplo 01.');
    if (!docente) return setError('Elige el docente del grupo.');
    const code = normalizeCodigo(codigo);
    if (grupos.some((g) => g.codigo === code && Number(g.grupo) === Number(grupo))) return setError(`El grupo ${grupo.padStart(2, '0')} de ${code} ya existe en este periodo.`);
    setBusy(true);
    setError(null);
    try {
      await saveGrupo(periodo, { codigo: code, nombre: nombre.trim() || conocido || '', grupo, docente });
      onClose();
    } catch (err) {
      console.error('Could not add the course:', err);
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Nueva materia"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void guardar()} disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Guardando…' : 'Crear materia'}
          </button>
        </>
      }
    >
      <p className="text-xs text-madera-500">
        Periodo <strong className="text-madera-700">{periodo}</strong>. Si la materia ya existe, se le agrega este grupo.
      </p>
      <form onSubmit={(event) => void guardar(event)} className="space-y-3">
        <div className="grid grid-cols-[1fr_5rem] gap-3">
          <label className="block">
            <span className="block text-xs font-semibold text-madera-600 mb-1">Código</span>
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="750047C"
              list="materias-catalogo"
              autoFocus
              autoComplete="off"
              className={`${SMALL_FIELD} w-full font-mono`}
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-madera-600 mb-1">Grupo</span>
            <input
              value={grupo}
              onChange={(e) => setGrupo(e.target.value.replace(/\D/g, ''))}
              placeholder="01"
              inputMode="numeric"
              maxLength={3}
              autoComplete="off"
              className={`${SMALL_FIELD} w-full font-mono`}
            />
          </label>
        </div>
        <datalist id="materias-catalogo">
          {Object.entries(materias).map(([each, name]) => (
            <option key={each} value={each}>
              {name}
            </option>
          ))}
        </datalist>
        <label className="block">
          <span className="block text-xs font-semibold text-madera-600 mb-1">Nombre</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={conocido || 'Nombre de la materia'} autoComplete="off" className={`${SMALL_FIELD} w-full`} />
          {conocido && !nombre && <span className="block text-xs text-madera-500 mt-1">Materia ya registrada: {conocido}.</span>}
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-madera-600 mb-1">Docente</span>
          <select value={docente} onChange={(e) => setDocente(e.target.value)} className={`${SMALL_FIELD} w-full`}>
            <option value="">Elige un docente…</option>
            {opciones.map((o) => (
              <option key={o.email} value={o.email}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        {/* Enter in any field submits. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      {error && <p className="text-xs text-carmesi">{error}</p>}
    </DialogShell>
  );
}

type AsignarDialogProps = {
  grupo: Grupo;
  // Name of the course and of the teacher, for the title.
  nombre: string;
  docente: string;
  periodo: string;
  // Every profile, to tell who already registered.
  registrados: AdminUserRecord[];
  onClose: () => void;
};

// Assigns students to a course group by email, as a Google Meet invitation: type them one by one (Enter, comma or space
// closes each) or paste a whole column or row from Excel at once; every Univalle email in it becomes a chip. Only
// emails are stored: whoever has not registered yet shows up as soon as they do.
function AsignarDialog({ grupo, nombre, docente, periodo, registrados, onClose }: AsignarDialogProps) {
  const asignados = grupo.estudiantes;
  const [texto, setTexto] = useState('');
  const [nuevos, setNuevos] = useState<string[]>([]);
  const [rechazados, setRechazados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buscar, setBuscar] = useState('');

  const nombres = useMemo(() => namesByEmail(registrados), [registrados]);
  const yaAsignados = useMemo(() => new Set(asignados), [asignados]);

  // Turns typed or pasted text into chips.
  const absorber = (text: string) => {
    if (!text.trim()) return;
    const { valid, invalid } = parseEmails(text);
    const sinArroba = text.includes('@') ? [] : [text.trim()];
    const repetidos = valid.filter((email) => yaAsignados.has(email));
    setNuevos((current) => [...new Set([...current, ...valid.filter((email) => !yaAsignados.has(email))])]);
    setRechazados((current) => [...new Set([...current, ...invalid, ...sinArroba])]);
    setAviso(repetidos.length ? `${repetidos.length} ${repetidos.length === 1 ? 'correo ya estaba' : 'correos ya estaban'} en este grupo.` : null);
    setTexto('');
  };

  const asignar = async () => {
    setBusy(true);
    setError(null);
    try {
      await assignStudents(periodo, grupo.id, nuevos);
      setAviso(`${nuevos.length} ${nuevos.length === 1 ? 'estudiante asignado' : 'estudiantes asignados'}.`);
      setNuevos([]);
    } catch (err) {
      console.error('Could not assign the students:', err);
      setError('No se pudieron asignar. Revisa la conexión y los permisos de administrador.');
    } finally {
      setBusy(false);
    }
  };

  const quitar = async (email: string) => {
    setError(null);
    try {
      await unassignStudent(periodo, grupo.id, email);
    } catch (err) {
      console.error('Could not unassign the student:', err);
      setError('No se pudo quitar la asignación.');
    }
  };

  const q = buscar.toLowerCase().trim();
  const lista = [...asignados].sort().filter((email) => !q || email.includes(q) || (nombres.get(email) ?? '').toLowerCase().includes(q));
  const registradosCount = asignados.filter((email) => nombres.has(email)).length;

  return (
    <DialogShell
      title={`${grupo.codigo}-${grupo.grupo}${nombre ? ` · ${nombre}` : ''}`}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Volver a las materias
          </button>
          <button onClick={() => void asignar()} disabled={busy || nuevos.length === 0} className={PRIMARY_BUTTON}>
            {busy ? 'Asignando…' : nuevos.length ? `Asignar ${plural(nuevos.length, 'estudiante', 'estudiantes')}` : 'Asignar'}
          </button>
        </>
      }
    >
      <p className="text-xs text-madera-500">
        Docente: <strong>{docente || 'sin docente'}</strong> · Grupo {grupo.grupo} · Periodo {periodo}
      </p>
      <p>
        Escribe los correos uno a uno o <strong>pega de una vez</strong> una columna o fila copiada de Excel, una lista separada por comas o los correos de una
        invitación: el panel reconoce todos. Solo se aceptan correos de Univalle (<em>@correounivalle.edu.co</em>).
      </p>

      <div
        className="min-h-[6rem] max-h-56 overflow-y-auto flex flex-wrap content-start gap-1.5 p-2.5 bg-papel-100 border border-papel-400 rounded-xl focus-within:ring-2 focus-within:ring-oro-600/30 focus-within:border-oro-600"
        onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}
      >
        {nuevos.map((email) => (
          <span key={email} className="flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-musgo-50 border border-musgo-200 text-musgo-700 text-xs font-semibold max-w-full">
            <span className="truncate">{email}</span>
            <button
              onClick={() => setNuevos((current) => current.filter((each) => each !== email))}
              aria-label={`Quitar ${email}`}
              className="w-5 h-5 rounded-full hover:bg-musgo-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              ✕
            </button>
          </span>
        ))}
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            absorber(`${texto} ${e.clipboardData.getData('text')}`);
          }}
          onKeyDown={(e) => {
            if (['Enter', ',', ';', ' ', 'Tab'].includes(e.key) && texto.trim()) {
              e.preventDefault();
              absorber(texto);
            } else if (e.key === 'Backspace' && !texto && nuevos.length) {
              setNuevos((current) => current.slice(0, -1));
            }
          }}
          onBlur={() => absorber(texto)}
          placeholder={nuevos.length ? '' : 'nombre.apellido@correounivalle.edu.co'}
          aria-label="Correos de los estudiantes"
          className="flex-1 min-w-[12rem] bg-transparent text-base sm:text-sm text-madera-800 placeholder-madera-300 focus:outline-none py-1 px-1"
          autoComplete="off"
        />
      </div>

      {rechazados.length > 0 && (
        <div className="rounded-xl border border-carmesi/40 bg-carmesi-claro p-2.5 text-xs text-carmesi">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-semibold">No se agregaron (no son correos de Univalle): {rechazados.length}</span>
            <button onClick={() => setRechazados([])} className="underline cursor-pointer">
              Ocultar
            </button>
          </div>
          <p className="break-all">{rechazados.join(', ')}</p>
        </div>
      )}
      {aviso && <p className="text-xs text-musgo-700 font-semibold">{aviso}</p>}
      {error && <p className="text-xs text-carmesi">{error}</p>}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h4 className={`${SECTION_TITLE} mb-0`}>
            Asignados: {asignados.length} · {registradosCount} registrados
          </h4>
          {asignados.length > 8 && (
            <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar" aria-label="Buscar entre los asignados" className={`${FIELD} py-2 w-40`} />
          )}
        </div>
        {asignados.length === 0 ? (
          <p className="text-xs text-madera-500">Este grupo aún no tiene estudiantes.</p>
        ) : (
          <ul className="space-y-1.5">
            {lista.map((email) => {
              const nombre = nombres.get(email);
              return (
                <li key={email} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-papel-300 bg-papel-100">
                  <div className="min-w-0">
                    {nombre && <p className="text-sm font-semibold text-madera-800 truncate">{nombre}</p>}
                    <p className="text-xs text-madera-500 break-all">{email}</p>
                  </div>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <RegistroChip registrado={nombre !== undefined} />
                    <button onClick={() => void quitar(email)} aria-label={`Quitar ${email}`} className="w-7 h-7 rounded-full text-carmesi hover:bg-carmesi-claro flex items-center justify-center cursor-pointer">
                      ✕
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DialogShell>
  );
}

function RegistroChip({ registrado }: { registrado: boolean }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${registrado ? 'bg-musgo-50 text-musgo-700' : 'bg-papel-200 text-madera-500'}`}>
      {registrado ? 'Registrado' : 'Sin registrar'}
    </span>
  );
}

// --- Teacher (read-only) ---

function DocenteMaterias() {
  const { periodo, grupos, materias, users } = useAdminData();
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  const nombres = useMemo(() => namesByEmail(users), [users]);
  const cursos = byCourse(grupos);
  const total = new Set(grupos.flatMap((g) => g.estudiantes)).size;

  const alternar = (id: string) =>
    setAbiertos((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="Mis materias"
        description={`Tus grupos del periodo ${periodo} y quiénes están en cada uno. Las materias y los estudiantes los asigna un administrador.`}
      />
      {grupos.length === 0 ? (
        <EmptyState title={`No tienes grupos en el periodo ${periodo}`}>Cuando un administrador te asigne una materia, aparecerá aquí.</EmptyState>
      ) : (
        <>
          <p className="text-xs text-madera-500 mb-3">
            {plural(cursos.length, 'materia', 'materias')} · {plural(grupos.length, 'grupo', 'grupos')} · {plural(total, 'estudiante', 'estudiantes')}
          </p>
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            {cursos.map(([codigo, delCurso]) => (
              <li key={codigo} className={`${CARD} overflow-hidden`}>
                <div className="px-4 pt-3.5 pb-3">
                  <h2 className="font-serif font-bold text-lg text-madera-800 leading-tight">{materias[codigo] || 'Materia sin nombre'}</h2>
                  <p className="text-xs text-madera-500 mt-0.5">
                    <span className="font-mono">{codigo}</span> · {plural(delCurso.length, 'grupo', 'grupos')}
                  </p>
                </div>
                <ul className="divide-y divide-papel-300 border-t border-papel-300">
                  {delCurso.map((g) => {
                    const abierto = abiertos.has(g.id);
                    const lista = [...g.estudiantes].sort((a, b) => (nombres.get(a) || a).localeCompare(nombres.get(b) || b, 'es'));
                    return (
                      <li key={g.id} className="bg-papel-100">
                        <button
                          onClick={() => alternar(g.id)}
                          aria-expanded={abierto}
                          aria-controls={`estudiantes-${g.id}`}
                          className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-papel-200 transition cursor-pointer"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-madera-800">Grupo {g.grupo}</span>
                            <span className="block text-xs text-madera-500">{plural(g.estudiantes.length, 'estudiante', 'estudiantes')}</span>
                          </span>
                          <span aria-hidden="true" className={`text-madera-500 text-xs transition-transform ${abierto ? 'rotate-180' : ''}`}>
                            ▼
                          </span>
                        </button>
                        {abierto && (
                          <div id={`estudiantes-${g.id}`} className="px-4 pb-3">
                            <Link to={`/admin/estudiantes?grupo=${encodeURIComponent(g.id)}`} className="inline-block mb-2.5 text-xs font-semibold text-madera-600 hover:text-madera-800 underline underline-offset-2">
                              Ver el avance de este grupo en el juego
                            </Link>
                            {lista.length === 0 ? (
                              <p className="text-xs text-madera-500">Este grupo aún no tiene estudiantes.</p>
                            ) : (
                              <ul className="space-y-1.5">
                                {lista.map((email) => {
                                  const nombre = nombres.get(email);
                                  return (
                                    <li key={email} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-papel-300 bg-papel-50">
                                      <div className="min-w-0">
                                        {nombre && <p className="text-sm font-semibold text-madera-800 truncate">{nombre}</p>}
                                        <p className="text-xs text-madera-500 break-all">{email}</p>
                                      </div>
                                      <RegistroChip registrado={nombre !== undefined} />
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
