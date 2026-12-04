import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { emailKey, type AdminUserRecord } from '@/services/adminService';
import { assignStudents, isCodigoMateria, isGrupo, normalizeCodigo, parseEmails, removeGrupo, renameMateria, saveGrupo, setGrupoDocente, unassignStudent, type Grupo } from '@/services/periodoService';
import { useAdminData } from '../adminDataContext';
import { DANGER_BUTTON, FIELD, matchPeople, PRIMARY_BUTTON, ROW_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, SMALL_BUTTON, SMALL_FIELD, TABLE, TABLE_COUNT, TABLE_TOOLBAR, TABLE_WRAP, TH, TH_START, THEAD, TOOLBAR_FIELD } from '../format';
import { ActionMenu, DialogShell, PageHeader, SearchInput, SuggestionList, TableEmpty } from '../ui';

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
  const { isAdmin, user } = useAdminData();
  const [params] = useSearchParams();
  const mine = params.get('docente')?.toLowerCase() === user.email.trim().toLowerCase();
  return isAdmin && !mine ? <AdminMaterias /> : <DocenteMaterias />;
}

// --- Administrator ---

function AdminMaterias() {
  const { periodo, grupos, materias, docentes, admins, docenteName, users } = useAdminData();
  const [params, setParams] = useSearchParams();
  const docente = params.get('docente')?.toLowerCase() ?? '';
  const [buscar, setBuscar] = useState('');
  const [nueva, setNueva] = useState(false);
  // The group whose students are open (kept by id so the dialog follows live changes).
  const [abierto, setAbierto] = useState<string | null>(null);
  // The course being edited (its code).
  const [editando, setEditando] = useState<string | null>(null);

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
  // Who can teach a group: the active teachers and the administrators (an administrator may have their own groups),
  // plus anyone a group already names.
  const opciones = useMemo(() => {
    const adminEmails = new Set(admins.map((a) => a.email));
    const emails = new Set([
      ...docentes.filter((d) => d.activo !== false).map((d) => emailKey(d.email)),
      ...admins.map((a) => a.email),
      ...grupos.map((g) => g.docente).filter(Boolean),
    ]);
    return [...emails]
      .map((email) => ({ email, name: adminEmails.has(email) ? `${docenteName(email)} (administrador)` : docenteName(email) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [docentes, admins, grupos, docenteName]);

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
          <button onClick={() => setNueva(true)} className={PRIMARY_BUTTON}>
            <span aria-hidden="true">+</span> Nueva materia
          </button>
        }
      />

      <CourseTable
        toolbar={
          <>
            <SearchInput value={buscar} onChange={setBuscar} placeholder="Buscar por código o nombre" label="Buscar materia por código o nombre" />
            <select value={docente} onChange={(e) => setDocente(e.target.value)} aria-label="Filtrar por docente" className={`${TOOLBAR_FIELD} md:w-64`}>
              <option value="">Todos los docentes</option>
              {opciones.map((o) => (
                <option key={o.email} value={o.email}>
                  {o.name}
                </option>
              ))}
            </select>
            <p className={TABLE_COUNT}>
              {plural(todos.length, 'materia', 'materias')} · {plural(grupos.length, 'grupo', 'grupos')} · {plural(asignados, 'estudiante', 'estudiantes')}
            </p>
          </>
        }
        empty={
          grupos.length === 0 ? (
            <TableEmpty title={`El periodo ${periodo} aún no tiene materias`}>Créalas con «Nueva materia». El docente se puede asignar ahora o después.</TableEmpty>
          ) : (
            <TableEmpty title="Ninguna materia coincide con el filtro">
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
            </TableEmpty>
          )
        }
        cursos={cursos}
        grupos={grupos}
        materias={materias}
        opciones={opciones}
        docenteSugerido={docente}
        abrirTodo={filtrando}
        onOpen={(g) => setAbierto(g.id)}
        onEdit={setEditando}
      />

      {editando && <EditMateriaDialog key={editando} codigo={editando} opciones={opciones} onClose={() => setEditando(null)} />}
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

type CourseTableProps = {
  // Filters and counts of the toolbar, and what shows when no course matches.
  toolbar: ReactNode;
  empty: ReactNode;
  // A teacher (or an administrator in «Mis materias») only reads: no menus, no new groups.
  readOnly?: boolean;
  cursos: [string, Grupo[]][];
  // Every group of the period (a course's «+ Grupo» compares against all of them, not only the filtered ones).
  grupos: Grupo[];
  materias: Record<string, string>;
  opciones: Opcion[];
  docenteSugerido: string;
  // Open every course (while filtering, so what matched is in view).
  abrirTodo: boolean;
  onOpen: (grupo: Grupo) => void;
  onEdit: (codigo: string) => void;
};

// The courses of the period as a table: one row per course and, folded under it (accordion), the table of its groups.
function CourseTable({ toolbar, empty, readOnly = false, cursos, grupos, materias, opciones, docenteSugerido, abrirTodo, onOpen, onEdit }: CourseTableProps) {
  const { docenteName } = useAdminData();
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  const alternar = (codigo: string) =>
    setAbiertos((current) => {
      const next = new Set(current);
      if (next.has(codigo)) next.delete(codigo);
      else next.add(codigo);
      return next;
    });
  const todosAbiertos = cursos.every(([codigo]) => abrirTodo || abiertos.has(codigo));

  return (
    <section className={TABLE_WRAP} aria-label="Materias">
      <div className={TABLE_TOOLBAR}>
        {toolbar}
        {cursos.length > 0 && (
        <button
          onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(cursos.map(([codigo]) => codigo)))}
          className="text-xs font-semibold text-madera-600 hover:text-madera-800 underline underline-offset-2 cursor-pointer whitespace-nowrap"
        >
          {todosAbiertos ? 'Cerrar todos los grupos' : 'Ver todos los grupos'}
        </button>
        )}
      </div>
      {cursos.length === 0 ? (
        empty
      ) : (
      <table className={TABLE}>
        <colgroup>
          <col className="w-10" />
          <col />
          <col className="hidden md:table-column w-28" />
          <col className="w-20 sm:w-24" />
          <col className="hidden lg:table-column w-[28%]" />
          <col className="hidden sm:table-column w-28" />
          <col className="w-36 sm:w-40" />
        </colgroup>
        <thead className={THEAD}>
          <tr>
            <th className={`${TH} px-2`}>
              <span className="sr-only">Abrir los grupos</span>
            </th>
            <th className={`${TH_START} px-3`}>Materia</th>
            <th className={`${TH} px-3 hidden md:table-cell`}>Código</th>
            <th className={`${TH} px-3`}>Grupos</th>
            <th className={`${TH} px-3 hidden lg:table-cell`}>Docentes</th>
            <th className={`${TH} px-3 hidden sm:table-cell`}>Estudiantes</th>
            <th className={`${TH} px-2`}>
              <span className="sr-only">Opciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {cursos.map(([codigo, delCurso]) => {
            const abierto = abrirTodo || abiertos.has(codigo);
            const estudiantes = new Set(delCurso.flatMap((g) => g.estudiantes)).size;
            const docentes = [...new Set(delCurso.map((g) => g.docente))];
            const sinDocente = docentes.includes('');
            const nombres = docentes.filter(Boolean).map(docenteName);
            return (
              <CourseRows
                key={codigo}
                readOnly={readOnly}
                codigo={codigo}
                nombre={materias[codigo]}
                grupos={delCurso}
                todos={grupos.filter((g) => g.codigo === codigo)}
                opciones={opciones}
                docenteSugerido={docenteSugerido}
                abierto={abierto}
                onToggle={() => alternar(codigo)}
                onOpen={onOpen}
                onEdit={() => onEdit(codigo)}
                resumen={{ estudiantes, docentes: nombres, sinDocente }}
              />
            );
          })}
        </tbody>
      </table>
      )}
    </section>
  );
}

type CourseRowsProps = {
  readOnly: boolean;
  codigo: string;
  nombre?: string;
  // The groups shown (filtered) and every group of the course (for a repeated number).
  grupos: Grupo[];
  todos: Grupo[];
  opciones: Opcion[];
  docenteSugerido: string;
  abierto: boolean;
  onToggle: () => void;
  onOpen: (grupo: Grupo) => void;
  onEdit: () => void;
  resumen: { estudiantes: number; docentes: string[]; sinDocente: boolean };
};

// A course: its row and, when open, one row per group right under it, in the same columns (group in «Materia»,
// group code in «Código», its teacher in «Docentes», its students in «Estudiantes»), then a row to add a group.
function CourseRows({ readOnly, codigo, nombre, grupos, todos, opciones, docenteSugerido, abierto, onToggle, onOpen, onEdit, resumen }: CourseRowsProps) {
  const { periodo, docenteName } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [numero, setNumero] = useState('');
  const [docente, setDocente] = useState('');
  // The group whose teacher is being changed, and the one being removed (each in its dialog).
  const [docenteDe, setDocenteDe] = useState<Grupo | null>(null);
  const [quitando, setQuitando] = useState<Grupo | null>(null);
  const navigate = useNavigate();

  const abrirAgregar = () => {
    if (!abierto) onToggle();
    setAgregando(true);
    setNumero('');
    // The filtered teacher first, else the one who already teaches this course.
    setDocente(docenteSugerido || todos[todos.length - 1]?.docente || '');
    setError(null);
  };

  const agregar = async (event: FormEvent) => {
    event.preventDefault();
    if (!isGrupo(numero)) return setError('Escribe el número del grupo, por ejemplo 02.');
    if (todos.some((g) => Number(g.grupo) === Number(numero))) return setError(`El grupo ${numero.padStart(2, '0')} ya existe en esta materia.`);
    setBusy(true);
    setError(null);
    try {
      await saveGrupo(periodo, { codigo, nombre: '', grupo: numero, docente });
      setAgregando(false);
    } catch (err) {
      console.error('Could not add the group:', err);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  // Group rows sit a step in, on a lighter tone, with a line joining them to their course.
  const sub = 'bg-papel-100/70';
  return (
    <>
      <tr className={`border-b border-papel-300 transition-colors ${abierto ? 'bg-papel-200/50' : 'hover:bg-papel-100'}`}>
        <td className="py-3 px-2 text-center align-middle">
          <button
            onClick={onToggle}
            aria-expanded={abierto}
            aria-label={`${abierto ? 'Cerrar' : 'Ver'} los grupos de ${nombre || codigo}`}
            className="w-8 h-8 text-madera-600 hover:bg-papel-300 flex items-center justify-center cursor-pointer"
          >
            <svg className={`w-4 h-4 transition-transform ${abierto ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </td>
        <td className="py-3 px-3 align-middle">
          <button onClick={onToggle} className="text-left cursor-pointer min-w-0 w-full">
            <span className="block font-bold text-madera-800 leading-tight break-words">{nombre || 'Materia sin nombre'}</span>
            <span className="md:hidden block font-mono text-xs text-madera-500 mt-0.5">{codigo}</span>
          </button>
        </td>
        <td className="hidden md:table-cell py-3 px-3 text-center align-middle">
          <span className="font-mono text-xs font-semibold text-madera-800">{codigo}</span>
        </td>
        <td className="py-3 px-3 text-center align-middle font-semibold text-madera-800">{grupos.length}</td>
        <td className="hidden lg:table-cell py-3 px-3 text-center align-middle text-xs">
          {resumen.docentes.length > 0 && (
            <span className="block truncate" title={resumen.docentes.join(', ')}>
              {resumen.docentes.join(', ')}
            </span>
          )}
          {resumen.sinDocente && <span className="block font-semibold text-carmesi">Grupos sin docente</span>}
        </td>
        <td className="hidden sm:table-cell py-3 px-3 text-center align-middle font-semibold text-madera-800">{resumen.estudiantes}</td>
        <td className="py-3 px-2 text-right align-middle">
          {!readOnly && (
            <ActionMenu
              label={`Opciones de ${nombre || codigo}`}
              actions={[
                { label: 'Editar materia', onClick: onEdit },
                { label: 'Agregar grupo', onClick: abrirAgregar },
              ]}
            />
          )}
        </td>
      </tr>

      {abierto &&
        grupos.map((g, index) => (
          <tr key={g.id} className={`${sub} border-b border-papel-200 text-sm`}>
            <td className="relative px-2 align-middle" aria-hidden="true">
              {/* The line that hangs the groups from their course. */}
              <span className={`absolute left-1/2 top-0 w-px bg-papel-400 ${index === grupos.length - 1 && readOnly ? 'h-1/2' : 'h-full'}`} />
              <span className="absolute left-1/2 top-1/2 w-3 h-px bg-papel-400" />
            </td>
            <td className="py-2.5 px-3 align-middle">
              <span className="block font-semibold text-madera-800">Grupo {g.grupo}</span>
              {/* Under 1024 px there is no «Docentes» column: the teacher goes here. */}
              <span className="lg:hidden block text-xs mt-0.5">
                {g.docente ? <span className="text-madera-500">{docenteName(g.docente)}</span> : <span className="font-semibold text-carmesi">Sin docente</span>}
              </span>
            </td>
            <td className="hidden md:table-cell py-2.5 px-3 text-center align-middle font-mono text-xs text-madera-500">{g.id}</td>
            <td className="py-2.5 px-3" />
            <td className="hidden lg:table-cell py-2.5 px-3 text-center align-middle">
              {g.docente ? (
                <span className="block truncate text-madera-800" title={g.docente}>
                  {docenteName(g.docente)}
                </span>
              ) : readOnly ? (
                <span className="text-xs font-semibold text-carmesi">Sin docente</span>
              ) : (
                <button onClick={() => setDocenteDe(g)} className="text-xs font-semibold text-carmesi hover:underline underline-offset-2 cursor-pointer">
                  Sin docente · Asignar
                </button>
              )}
            </td>
            <td className="hidden sm:table-cell py-2.5 px-3 text-center align-middle font-semibold text-madera-800">{g.estudiantes.length}</td>
            <td className="py-2.5 px-2 align-middle">
              <span className="flex items-center justify-end gap-1">
                {readOnly ? (
                  <Link to={`/admin/estudiantes?grupo=${encodeURIComponent(g.id)}`} className={ROW_BUTTON} title="Ver los estudiantes del grupo y su avance en el juego">
                    Ver estudiantes
                  </Link>
                ) : (
                  <>
                <button onClick={() => onOpen(g)} className={ROW_BUTTON} title="Asignar o quitar los estudiantes del grupo">
                  Estudiantes
                </button>
                <ActionMenu
                  label={`Opciones del grupo ${g.grupo} de ${nombre || codigo}`}
                  actions={[
                    { label: 'Ver avance en el juego', onClick: () => navigate(`/admin/estudiantes?grupo=${encodeURIComponent(g.id)}`) },
                    { label: g.docente ? 'Cambiar docente' : 'Asignar docente', onClick: () => setDocenteDe(g) },
                    { label: 'Quitar grupo', onClick: () => setQuitando(g), danger: true },
                  ]}
                />
                  </>
                )}
              </span>
            </td>
          </tr>
        ))}

      {abierto && !readOnly && (
        <tr className={`${sub} border-b border-papel-300`}>
          <td className="relative px-2" aria-hidden="true">
            {grupos.length > 0 && <span className="absolute left-1/2 top-0 w-px h-1/2 bg-papel-400" />}
            {grupos.length > 0 && <span className="absolute left-1/2 top-1/2 w-3 h-px bg-papel-400" />}
          </td>
          <td colSpan={6} className="py-2 px-3">
            {agregando ? (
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
                  placeholder="02"
                  className={`${SMALL_FIELD} w-16 font-mono`}
                  autoComplete="off"
                />
                <select value={docente} onChange={(e) => setDocente(e.target.value)} aria-label="Docente del grupo" className={`${SMALL_FIELD} min-w-[12rem] max-w-xs`}>
                  <option value="">Sin docente por ahora</option>
                  {opciones.map((o) => (
                    <option key={o.email} value={o.email}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <button type="submit" disabled={busy} className={`${SMALL_BUTTON} bg-musgo-600 hover:bg-musgo-700 text-white`}>
                  Agregar
                </button>
                <button type="button" onClick={() => setAgregando(false)} disabled={busy} className={`${SMALL_BUTTON} text-madera-600 hover:bg-papel-200`}>
                  Cancelar
                </button>
                {error && <span className="basis-full text-xs text-carmesi">{error}</span>}
              </form>
            ) : (
              <button onClick={abrirAgregar} className="text-xs font-semibold text-madera-600 hover:text-madera-800 cursor-pointer">
                + Agregar grupo
              </button>
            )}
          </td>
        </tr>
      )}

      {docenteDe && <DocenteGrupoDialog grupo={docenteDe} nombre={nombre} opciones={opciones} onClose={() => setDocenteDe(null)} />}
      {quitando && <QuitarGrupoDialog grupo={quitando} nombre={nombre} onClose={() => setQuitando(null)} />}
    </>
  );
}

// Assigns, changes or removes the teacher of one group.
function DocenteGrupoDialog({ grupo, nombre, opciones, onClose }: { grupo: Grupo; nombre?: string; opciones: Opcion[]; onClose: () => void }) {
  const { periodo } = useAdminData();
  const [docente, setDocente] = useState(grupo.docente);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    setBusy(true);
    setError(null);
    try {
      if (docente !== grupo.docente) await setGrupoDocente(periodo, grupo.id, docente);
      onClose();
    } catch (err) {
      console.error('Could not set the group teacher:', err);
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title={grupo.docente ? 'Cambiar docente' : 'Asignar docente'}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void guardar()} disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <p className="text-sm">
        <strong className="text-madera-800">{nombre || grupo.codigo}</strong> · Grupo {grupo.grupo} · Periodo {periodo}
      </p>
      <label className="block">
        <span className="block text-xs font-semibold text-madera-600 mb-1">Docente</span>
        <select value={docente} onChange={(e) => setDocente(e.target.value)} autoFocus className={`${FIELD} w-full cursor-pointer`}>
          <option value="">Sin docente</option>
          {opciones.map((o) => (
            <option key={o.email} value={o.email}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-madera-500">Sus estudiantes no cambian. El docente elegido verá sus fichas desde «Mis estudiantes».</p>
      {error && <p className="text-xs text-carmesi">{error}</p>}
    </DialogShell>
  );
}

// Removes a group of the period, after confirming (its list of students goes with it; their profiles stay).
function QuitarGrupoDialog({ grupo, nombre, onClose }: { grupo: Grupo; nombre?: string; onClose: () => void }) {
  const { periodo } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quitar = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeGrupo(periodo, grupo.id);
      onClose();
    } catch (err) {
      console.error('Could not remove the group:', err);
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Quitar grupo"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void quitar()} disabled={busy} className={DANGER_BUTTON}>
            {busy ? 'Quitando…' : 'Quitar grupo'}
          </button>
        </>
      }
    >
      <p>
        Vas a quitar el <strong>grupo {grupo.grupo}</strong> de <strong>{nombre || grupo.codigo}</strong> en el periodo {periodo}.
      </p>
      <p className="text-xs text-madera-500">
        Se pierde su lista de {plural(grupo.estudiantes.length, 'estudiante asignado', 'estudiantes asignados')}. Los perfiles y el progreso de los estudiantes no
        cambian, y la materia sigue en el catálogo.
      </p>
      {error && <p className="text-xs text-carmesi">{error}</p>}
    </DialogShell>
  );
}

// Edits a course: its name (in the catalogue) and the teacher of each of its groups in the period. Its code
// identifies it and stays; to use another code, a new course is created.
function EditMateriaDialog({ codigo, opciones, onClose }: { codigo: string; opciones: Opcion[]; onClose: () => void }) {
  const { periodo, materias, grupos } = useAdminData();
  const delCurso = useMemo(() => grupos.filter((g) => g.codigo === codigo).sort((a, b) => a.id.localeCompare(b.id)), [grupos, codigo]);
  const [nombre, setNombre] = useState(materias[codigo] ?? '');
  const [docentes, setDocentes] = useState<Record<string, string>>(() => Object.fromEntries(delCurso.map((g) => [g.id, g.docente])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!nombre.trim()) return setError('Escribe el nombre de la materia.');
    setBusy(true);
    setError(null);
    try {
      if (nombre.trim() !== (materias[codigo] ?? '')) await renameMateria(codigo, nombre);
      for (const g of delCurso) {
        const elegido = docentes[g.id] ?? g.docente;
        if (elegido !== g.docente) await setGrupoDocente(periodo, g.id, elegido);
      }
      onClose();
    } catch (err) {
      console.error('Could not edit the course:', err);
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Editar materia"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void guardar()} disabled={busy} className={PRIMARY_BUTTON}>
            {busy ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      <form onSubmit={(event) => void guardar(event)} className="space-y-4">
        <div className="grid grid-cols-[7rem_1fr] gap-3">
          <label className="block">
            <span className="block text-xs font-semibold text-madera-600 mb-1">Código</span>
            <input value={codigo} readOnly disabled className={`${SMALL_FIELD} w-full font-mono opacity-70`} />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-madera-600 mb-1">Nombre</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus autoComplete="off" className={`${SMALL_FIELD} w-full`} />
          </label>
        </div>
        <p className="text-xs text-madera-500 -mt-2">El nombre cambia en todos los periodos. El código identifica la materia y no se cambia.</p>

        <div>
          <h4 className={SECTION_TITLE}>Docente de cada grupo · {periodo}</h4>
          {delCurso.length === 0 ? (
            <p className="text-xs text-madera-500">Esta materia no tiene grupos en el periodo {periodo}.</p>
          ) : (
            <ul className="space-y-2">
              {delCurso.map((g) => (
                <li key={g.id} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-sm font-semibold text-madera-800">Grupo {g.grupo}</span>
                  <select
                    value={docentes[g.id] ?? ''}
                    onChange={(e) => setDocentes((current) => ({ ...current, [g.id]: e.target.value }))}
                    aria-label={`Docente del grupo ${g.grupo}`}
                    className={`${SMALL_FIELD} flex-1 min-w-0`}
                  >
                    <option value="">Sin docente</option>
                    {opciones.map((o) => (
                      <option key={o.email} value={o.email}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      {error && <p className="text-xs text-carmesi">{error}</p>}
    </DialogShell>
  );
}

// A new course: its code, name, first group and teacher. A known code fills the name from the catalogue.
function NuevaMateriaDialog({ opciones, docenteSugerido, onClose }: { opciones: Opcion[]; docenteSugerido: string; onClose: () => void }) {
  const { periodo, materias, grupos } = useAdminData();
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [grupo, setGrupo] = useState('');
  const [docente, setDocente] = useState(docenteSugerido);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conocido = materias[normalizeCodigo(codigo)];

  // A course of the catalogue fills in its name, and typing the name of a known course fills in its code. The group
  // number is always typed by the administrator.
  const elegirCodigo = (value: string) => {
    const code = value.toUpperCase();
    setCodigo(code);
    const known = materias[normalizeCodigo(code)];
    if (known) {
      setNombre(known);
    }
  };
  const escribirNombre = (value: string) => {
    setNombre(value);
    const match = Object.entries(materias).find(([, name]) => name.trim().toLowerCase() === value.trim().toLowerCase());
    if (match && !codigo) {
      setCodigo(match[0]);
    }
  };

  const guardar = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!isCodigoMateria(codigo)) return setError('El código de la materia son seis dígitos y una letra, por ejemplo 750047C.');
    if (!nombre.trim() && !conocido) return setError('Escribe el nombre de la materia.');
    if (!isGrupo(grupo)) return setError('Escribe el número del grupo, por ejemplo 01.');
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
              onChange={(e) => elegirCodigo(e.target.value)}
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
              placeholder="Ej: 01"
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
          <input value={nombre} onChange={(e) => escribirNombre(e.target.value)} placeholder="Nombre de la materia" list="materias-nombres" autoComplete="off" className={`${SMALL_FIELD} w-full`} />
          <datalist id="materias-nombres">
            {Object.entries(materias).map(([each, name]) => (
              <option key={each} value={name}>
                {each}
              </option>
            ))}
          </datalist>
          {conocido && <span className="block text-xs text-madera-500 mt-1">Materia ya registrada: se le agrega un grupo nuevo.</span>}
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-madera-600 mb-1">
            Docente <span className="font-normal text-madera-400">(opcional: se puede asignar después)</span>
          </span>
          <select value={docente} onChange={(e) => setDocente(e.target.value)} className={`${SMALL_FIELD} w-full`}>
            <option value="">Sin docente por ahora</option>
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
  // People who already signed in, suggested while an email is typed (not those already in the group or on the list).
  const [activo, setActivo] = useState(0);
  const [enfocado, setEnfocado] = useState(false);
  const sugerencias = enfocado && !/[\s,;]/.test(texto.trim()) ? matchPeople(registrados, texto, new Set([...asignados, ...nuevos])) : [];
  const elegir = (person: AdminUserRecord) => {
    const email = person.email.trim().toLowerCase();
    setNuevos((current) => (current.includes(email) ? current : [...current, email]));
    setTexto('');
    setActivo(0);
  };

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
            <span className="truncate" title={email}>
              {nombres.get(email) || email}
            </span>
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
          onChange={(e) => {
            setTexto(e.target.value);
            setActivo(0);
          }}
          onFocus={() => setEnfocado(true)}
          onPaste={(e) => {
            e.preventDefault();
            absorber(`${texto} ${e.clipboardData.getData('text')}`);
          }}
          onKeyDown={(e) => {
            if (sugerencias.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault();
              setActivo((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + sugerencias.length) % sugerencias.length);
            } else if (sugerencias.length && (e.key === 'Enter' || e.key === 'Tab') && !texto.includes('@')) {
              // A name or code being typed: the highlighted person goes in.
              e.preventDefault();
              elegir(sugerencias[Math.min(activo, sugerencias.length - 1)]);
            } else if (sugerencias.length && e.key === 'Enter' && sugerencias.some((p) => p.email.toLowerCase().startsWith(texto.trim().toLowerCase())) && !parseEmails(texto).valid.length) {
              e.preventDefault();
              elegir(sugerencias[Math.min(activo, sugerencias.length - 1)]);
            } else if (['Enter', ',', ';', ' ', 'Tab'].includes(e.key) && texto.trim()) {
              e.preventDefault();
              absorber(texto);
            } else if (e.key === 'Backspace' && !texto && nuevos.length) {
              setNuevos((current) => current.slice(0, -1));
            }
          }}
          onBlur={() => {
            setEnfocado(false);
            absorber(texto);
          }}
          placeholder={nuevos.length ? '' : 'Correo, nombre o código; o pega una lista'}
          aria-label="Correos de los estudiantes"
          className="flex-1 min-w-[12rem] bg-transparent text-base sm:text-sm text-madera-800 placeholder-madera-300 focus:outline-none py-1 px-1"
          autoComplete="off"
        />
      </div>

      <SuggestionList items={sugerencias} active={activo} onPick={elegir} id={`sugerencias-${grupo.id}`} />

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

// What a teacher sees (and an administrator in «Mis materias»): their own groups of the period in the same table,
// read-only; each group opens its students in «Estudiantes».
function DocenteMaterias() {
  const { periodo, grupos: todos, materias, user, isAdmin } = useAdminData();
  const [buscar, setBuscar] = useState('');
  const me = user.email.trim().toLowerCase();
  // A teacher only receives their groups; an administrator receives every group, so theirs are picked out.
  const grupos = useMemo(() => (isAdmin ? todos.filter((g) => g.docente === me) : todos), [isAdmin, todos, me]);
  const q = buscar.trim().toLowerCase();
  const cursos = byCourse(grupos.filter((g) => !q || g.codigo.toLowerCase().includes(q) || (materias[g.codigo] ?? '').toLowerCase().includes(q)));
  const total = new Set(grupos.flatMap((g) => g.estudiantes)).size;

  return (
    <>
      <PageHeader title="Mis materias" description={`Tus grupos del periodo ${periodo} y sus estudiantes. Las materias y los estudiantes los asigna un administrador.`} />
      <CourseTable
        readOnly
        toolbar={
          <>
            <SearchInput value={buscar} onChange={setBuscar} placeholder="Buscar por código o nombre" label="Buscar materia por código o nombre" />
            <p className={TABLE_COUNT}>
              {plural(byCourse(grupos).length, 'materia', 'materias')} · {plural(grupos.length, 'grupo', 'grupos')} · {plural(total, 'estudiante', 'estudiantes')}
            </p>
          </>
        }
        empty={
          grupos.length === 0 ? (
            <TableEmpty title={`No tienes grupos en el periodo ${periodo}`}>Cuando te asignen una materia, aparecerá aquí.</TableEmpty>
          ) : (
            <TableEmpty title="Ninguna materia coincide con la búsqueda" />
          )
        }
        cursos={cursos}
        grupos={grupos}
        materias={materias}
        opciones={[]}
        docenteSugerido=""
        abrirTodo={Boolean(q)}
        onOpen={() => undefined}
        onEdit={() => undefined}
      />
    </>
  );
}
