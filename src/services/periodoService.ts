import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { isDevUser, useAuthStore } from '@/store/authStore';
import { db } from './firebase';

// Academic periods (2026-2, 2027-1, 2027-2…), the courses taught in them by group, and the students of each group.
//
// Firestore, without copying any student data:
//   config/periodos                              { actual: '2026-2' }  the period new registrations belong to
//   periodos/{periodo}                           { createdAt, createdBy }
//   materias/{codigo}                            { nombre }            the course catalogue (750047C), once for all periods
//   periodos/{periodo}/grupos/{codigo}-{grupo}   { codigo, grupo, docente: email, estudiantes: [emails] }
//   users/{uid}.periodo                          stamped once, at registration (missing = PERIODO_BASE)
// A group only points at its teacher and its students by their institutional emails: it holds whether or not they
// registered yet, and the dashboard matches it against users/{uid}.email.

// Everything before periods existed belongs to the first one.
export const PERIODO_BASE = '2026-2';

export const isPeriodoId = (id: string) => /^\d{4}-[12]$/.test(id.trim());
export const nextPeriodo = (id: string) => {
  const [year, term] = id.split('-');
  return term === '1' ? `${year}-2` : `${Number(year) + 1}-1`;
};
const byPeriodo = (a: string, b: string) => a.localeCompare(b);

// Only Univalle accounts can be assigned (students use @correounivalle.edu.co; @univalle.edu.co is also accepted).
const UNIVALLE_EMAIL = /^[a-z0-9._%+-]+@(correounivalle|univalle)\.edu\.co$/;
export const isUnivalleEmail = (email: string) => UNIVALLE_EMAIL.test(email.trim().toLowerCase());

// Reads every email in pasted text, as a Google Meet invitation does: one per line, separated by commas, semicolons,
// tabs (an Excel column or row) or spaces, or written as «Nombre <correo>». Returns the Univalle ones (lowercase,
// without repeats) and whatever looked like an email but is not from Univalle.
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const tokens = text
    .split(/[\s,;<>()[\]"'|]+/)
    .map((token) => token.trim().toLowerCase().replace(/^mailto:/, '').replace(/[.:]+$/, ''))
    .filter((token) => token.includes('@'));
  const valid = new Set<string>();
  const invalid = new Set<string>();
  for (const token of tokens) (isUnivalleEmail(token) ? valid : invalid).add(token);
  return { valid: [...valid], invalid: [...invalid] };
}

export interface PeriodosState {
  periodos: string[];
  actual: string;
}

// Sandbox (?dev=...): periods, courses and groups live in memory. The test teacher has the test student in one group.
const DEV_STUDENT_EMAIL = 'danna.guerrero@correounivalle.edu.co';
const DEV_TEACHER_EMAIL = 'fabian.cordoba@correounivalle.edu.co';
const DEV_GRUPO = { id: '750047C-01', codigo: '750047C', grupo: '01', docente: DEV_TEACHER_EMAIL, estudiantes: [DEV_STUDENT_EMAIL] };
const dev = {
  periodos: new Set([PERIODO_BASE]),
  actual: PERIODO_BASE,
  sinBase: false,
  materias: new Map([['750047C', 'Materia de prueba']]),
  grupos: new Map<string, Map<string, { id: string; codigo: string; grupo: string; docente: string; estudiantes: string[] }>>([
    [PERIODO_BASE, new Map([[DEV_GRUPO.id, DEV_GRUPO]])],
  ]),
  listeners: new Set<() => void>(),
};
const devChanged = () => dev.listeners.forEach((listener) => listener());
const isDev = () => isDevUser(useAuthStore.getState().user?.uid);
const devListen = (send: () => void) => {
  send();
  dev.listeners.add(send);
  return () => {
    dev.listeners.delete(send);
  };
};

const configRef = () => doc(db, 'config', 'periodos');
const periodoRef = (periodo: string) => doc(db, 'periodos', periodo);

// The period a new registration belongs to (the base one when it cannot be read).
export async function currentPeriodo(): Promise<string> {
  if (isDev()) return dev.actual;
  try {
    const actual = (await getDoc(configRef())).data()?.actual;
    return typeof actual === 'string' && isPeriodoId(actual) ? actual : PERIODO_BASE;
  } catch {
    return PERIODO_BASE;
  }
}

// Follows the periods and which one is current. The base period is always listed. Returns the unsubscribe.
export function subscribeToPeriodos(onChange: (state: PeriodosState) => void): () => void {
  if (isDev()) return devListen(() => onChange({ periodos: [...dev.periodos].sort(byPeriodo), actual: dev.actual }));
  let periodos: string[] = [];
  let actual = PERIODO_BASE;
  // Once the base period was renamed (renamePeriodo), it is no longer listed by itself.
  let sinBase = false;
  const send = () => onChange({ periodos: [...new Set([...(sinBase ? [] : [PERIODO_BASE]), actual, ...periodos])].sort(byPeriodo), actual });
  const stopList = onSnapshot(
    collection(db, 'periodos'),
    (snapshot) => {
      periodos = snapshot.docs.map((each) => each.id).filter(isPeriodoId);
      send();
    },
    (error) => console.error('Could not follow the periods:', error),
  );
  const stopConfig = onSnapshot(
    configRef(),
    (snapshot) => {
      const saved = snapshot.data()?.actual;
      actual = typeof saved === 'string' && isPeriodoId(saved) ? saved : PERIODO_BASE;
      sinBase = snapshot.data()?.sinBase === true;
      send();
    },
    (error) => console.error('Could not read the current period:', error),
  );
  send();
  return () => {
    stopList();
    stopConfig();
  };
}

const stamp = () => {
  const by = useAuthStore.getState().user?.email;
  return { updatedAt: new Date().toISOString(), ...(by ? { updatedBy: by } : {}) };
};

export async function addPeriodo(periodo: string): Promise<void> {
  const id = periodo.trim();
  if (!isPeriodoId(id)) throw new Error(`Invalid period: ${periodo}`);
  if (isDev()) {
    dev.periodos.add(id);
    devChanged();
    return;
  }
  const by = useAuthStore.getState().user?.email;
  await setDoc(periodoRef(id), { createdAt: new Date().toISOString(), ...(by ? { createdBy: by } : {}) }, { merge: true });
}

// Corrects a period's name (2026-2 → 2027-1) everywhere: its course groups move to the new name, the students
// registered in it are stamped with it (`uids`: the caller knows them, including those registered before periods
// existed, who carry no period at all) and, if it was the current one, the new name becomes current. Writes in
// batches of up to 400 operations.
export async function renamePeriodo(anterior: string, nuevo: string, uids: string[]): Promise<void> {
  const id = nuevo.trim();
  if (!isPeriodoId(id) || id === anterior) throw new Error(`Invalid period: ${nuevo}`);
  if (isDev()) {
    dev.periodos.delete(anterior);
    dev.periodos.add(id);
    const grupos = dev.grupos.get(anterior);
    dev.grupos.delete(anterior);
    if (grupos) dev.grupos.set(id, grupos);
    if (dev.actual === anterior) dev.actual = id;
    if (anterior === PERIODO_BASE) dev.sinBase = true;
    devChanged();
    return;
  }
  const by = useAuthStore.getState().user?.email;
  const config = (await getDoc(configRef())).data();
  const actual = typeof config?.actual === 'string' ? config.actual : PERIODO_BASE;
  const grupos = await getDocs(collection(db, 'periodos', anterior, 'grupos'));

  type Op = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: Op[] = [
    (b) => b.set(periodoRef(id), { createdAt: new Date().toISOString(), ...(by ? { createdBy: by } : {}), renombradoDe: anterior }, { merge: true }),
    ...grupos.docs.map((each): Op => (b) => b.set(grupoRef(id, each.id), each.data())),
    ...grupos.docs.map((each): Op => (b) => b.delete(each.ref)),
    ...uids.map((uid): Op => (b) => b.update(doc(db, 'users', uid), { periodo: id })),
    (b) => b.delete(periodoRef(anterior)),
    (b) =>
      b.set(
        configRef(),
        { ...(actual === anterior ? { actual: id } : {}), ...(anterior === PERIODO_BASE ? { sinBase: true } : {}), ...stamp() },
        { merge: true },
      ),
  ];
  for (let start = 0; start < ops.length; start += 400) {
    const batch = writeBatch(db);
    for (const op of ops.slice(start, start + 400)) op(batch);
    await batch.commit();
  }
}

// The period new registrations belong to from now on.
export async function setPeriodoActual(periodo: string): Promise<void> {
  if (isDev()) {
    dev.periodos.add(periodo);
    dev.actual = periodo;
    devChanged();
    return;
  }
  await setDoc(periodoRef(periodo), {}, { merge: true });
  await setDoc(configRef(), { actual: periodo, ...stamp() }, { merge: true });
}

// --- Courses (materias) and their groups ---

// A course of the catalogue, kept once for every period (materias/{codigo}).
export interface Materia {
  codigo: string;
  nombre: string;
}

// A group of a course in a period: its teacher and its students' emails (periodos/{periodo}/grupos/{codigo}-{grupo}).
export interface Grupo {
  id: string;
  codigo: string;
  grupo: string;
  docente: string;
  estudiantes: string[];
}

// Univalle course codes are six digits and a letter (750047C); the letter is optional for the odd older code.
export const normalizeCodigo = (codigo: string) => codigo.trim().toUpperCase();
export const isCodigoMateria = (codigo: string) => /^\d{6}[A-Z]{0,2}$/.test(normalizeCodigo(codigo));
// Groups are numbered (01, 02, 50…): kept with two digits at least.
export const normalizeGrupo = (grupo: string) => grupo.trim().padStart(2, '0');
export const isGrupo = (grupo: string) => /^\d{1,3}$/.test(grupo.trim());
export const grupoId = (codigo: string, grupo: string) => `${normalizeCodigo(codigo)}-${normalizeGrupo(grupo)}`;

const materiaRef = (codigo: string) => doc(db, 'materias', normalizeCodigo(codigo));
const grupoRef = (periodo: string, id: string) => doc(db, 'periodos', periodo, 'grupos', id);
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string') : []);

const toGrupo = (id: string, data: Record<string, unknown> | undefined): Grupo => ({
  id,
  codigo: typeof data?.codigo === 'string' ? data.codigo : id.split('-')[0],
  grupo: typeof data?.grupo === 'string' ? data.grupo : (id.split('-')[1] ?? ''),
  docente: typeof data?.docente === 'string' ? data.docente : '',
  estudiantes: list(data?.estudiantes),
});
const byGrupo = (a: Grupo, b: Grupo) => a.id.localeCompare(b.id);

// The catalogue of courses (codigo → nombre).
export function subscribeToMaterias(onChange: (materias: Record<string, string>) => void): () => void {
  if (isDev()) return devListen(() => onChange(Object.fromEntries(dev.materias)));
  return onSnapshot(
    collection(db, 'materias'),
    (snapshot) => onChange(Object.fromEntries(snapshot.docs.map((each) => [each.id, String(each.data().nombre ?? '')]))),
    (error) => {
      console.error('Could not follow the courses:', error);
      onChange({});
    },
  );
}

// The groups of a period: all of them (administrators) or only one teacher's (what a teacher reads about themself).
export function subscribeToGrupos(periodo: string, onChange: (grupos: Grupo[]) => void, docente?: string): () => void {
  const teacher = docente?.trim().toLowerCase();
  if (isDev()) {
    return devListen(() => onChange([...(dev.grupos.get(periodo)?.values() ?? [])].filter((g) => !teacher || g.docente === teacher).sort(byGrupo)));
  }
  const groups = collection(db, 'periodos', periodo, 'grupos');
  return onSnapshot(
    teacher ? query(groups, where('docente', '==', teacher)) : groups,
    (snapshot) => onChange(snapshot.docs.map((each) => toGrupo(each.id, each.data())).sort(byGrupo)),
    (error) => {
      console.error('Could not follow the groups:', error);
      onChange([]);
    },
  );
}

// Creates a group of a course for a teacher in a period (or gives an existing one to that teacher); the course name
// goes to the catalogue. The students of an existing group are kept.
export async function saveGrupo(periodo: string, entry: { codigo: string; nombre: string; grupo: string; docente: string }): Promise<void> {
  const codigo = normalizeCodigo(entry.codigo);
  const grupo = normalizeGrupo(entry.grupo);
  const docente = entry.docente.trim().toLowerCase();
  const nombre = entry.nombre.trim();
  if (!isCodigoMateria(codigo) || !isGrupo(grupo)) throw new Error(`Invalid course or group: ${codigo}-${grupo}`);
  const id = grupoId(codigo, grupo);
  if (isDev()) {
    if (nombre) dev.materias.set(codigo, nombre);
    const byId = dev.grupos.get(periodo) ?? new Map<string, Grupo>();
    byId.set(id, { id, codigo, grupo, docente, estudiantes: byId.get(id)?.estudiantes ?? [] });
    dev.grupos.set(periodo, byId);
    dev.periodos.add(periodo);
    devChanged();
    return;
  }
  if (nombre) await setDoc(materiaRef(codigo), { nombre, ...stamp() }, { merge: true });
  await setDoc(grupoRef(periodo, id), { codigo, grupo, docente, ...stamp() }, { merge: true });
}

// Renames a course in the catalogue (every period shows the new name; its code, which identifies it, stays).
export async function renameMateria(codigo: string, nombre: string): Promise<void> {
  const code = normalizeCodigo(codigo);
  const name = nombre.trim();
  if (!name) throw new Error('A course needs a name.');
  if (isDev()) {
    dev.materias.set(code, name);
    devChanged();
    return;
  }
  await setDoc(materiaRef(code), { nombre: name, ...stamp() }, { merge: true });
}

// Gives a group its teacher, changes it, or leaves the group without one ('').
export async function setGrupoDocente(periodo: string, id: string, docente: string): Promise<void> {
  const email = docente.trim().toLowerCase();
  if (isDev()) {
    const grupo = dev.grupos.get(periodo)?.get(id);
    if (grupo) grupo.docente = email;
    devChanged();
    return;
  }
  await updateDoc(grupoRef(periodo, id), { docente: email, ...stamp() });
}

// Deletes a group of a period (its list of students goes with it; the students' profiles are not touched).
export async function removeGrupo(periodo: string, id: string): Promise<void> {
  if (isDev()) {
    dev.grupos.get(periodo)?.delete(id);
    devChanged();
    return;
  }
  await deleteDoc(grupoRef(periodo, id));
}

// Adds students (by email, registered or not) to a group. Emails already there are kept once.
export async function assignStudents(periodo: string, id: string, emails: string[]): Promise<void> {
  const clean = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(isUnivalleEmail))];
  if (clean.length === 0) return;
  if (isDev()) {
    const grupo = dev.grupos.get(periodo)?.get(id);
    if (grupo) grupo.estudiantes = [...new Set([...grupo.estudiantes, ...clean])];
    devChanged();
    return;
  }
  await updateDoc(grupoRef(periodo, id), { estudiantes: arrayUnion(...clean), ...stamp() });
}

export async function unassignStudent(periodo: string, id: string, email: string): Promise<void> {
  if (isDev()) {
    const grupo = dev.grupos.get(periodo)?.get(id);
    if (grupo) grupo.estudiantes = grupo.estudiantes.filter((each) => each !== email);
    devChanged();
    return;
  }
  await updateDoc(grupoRef(periodo, id), { estudiantes: arrayRemove(email), ...stamp() });
}
