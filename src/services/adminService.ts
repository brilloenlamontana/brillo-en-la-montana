import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getBonosSummary } from '@/game/challenges/bonos';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { countDerrotas, getCierreSummary } from '@/game/challenges/relatoCierre/mission';
import { isDevUser, useAuthStore, type UserData } from '@/store/authStore';
import { newGameProgress, normalizeProgress, STARS, useProgressStore, type GameProgress } from '@/store/progressStore';
import { raceOfAvatar } from '@/data/characters';
import { formatFullName } from '@/data/univalle';
import { db } from './firebase';
import { nicknameKey } from './userService';
import { PERIODO_BASE } from './periodoService';

// Admin dashboard data. NOTE: these checks only shape the interface; any signed-in browser can call Firestore, so the
// security rules must allow writing roles, other players' progress and the docentes collection only to admins, and
// reading every user to admins and docentes (see README, «Reglas de Firestore»).

export interface AdminUserRecord {
  uid: string;
  name?: string;
  nombresApellidos?: string;
  email: string;
  photoURL?: string;
  codigoEstudiantil?: string;
  sedeCodigo?: string;
  sedeNombre?: string;
  facultadCodigo?: string;
  facultadNombre?: string;
  programaCodigo?: string;
  programaNombre?: string;
  acceptedLaw1581?: boolean;
  acceptedLaw1581Date?: string;
  isRegistrationComplete?: boolean;
  nickname?: string;
  avatarName?: string;
  // Characters lost to a third bajo (they cannot be chosen again).
  lostCharacters?: string[];
  gender?: string;
  // As stored on the profile; teachers are told apart by the docentes collection (the dashboard's roleOf).
  role: 'admin' | 'student';
  progress: GameProgress;
  // Last time the player progressed in the game (written by saveProgress).
  progressUpdatedAt?: string;
  // Academic period of the registration (missing = PERIODO_BASE, see periodoService).
  periodo?: string;
}

// Accounts listed in VITE_ADMIN_EMAILS (comma separated) are admins from their first sign-in.
const configuredAdminEmails = (): string[] =>
  String(import.meta.env.VITE_ADMIN_EMAILS ?? '')
    .replace(/^["']|["']$/g, '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

const isConfiguredAdmin = (email: string) => configuredAdminEmails().includes(email.trim().toLowerCase());

const userRef = (uid: string) => doc(db, 'users', uid);

const grantAdminRole = (uid: string, extra: Partial<UserData> = {}) =>
  setDoc(userRef(uid), { ...extra, role: 'admin', isAdmin: true }, { merge: true });

// Who may open the dashboard: administrators run it; teachers (docentes) only read the students' records.
export type StaffRole = 'admin' | 'docente';

// Teachers are kept by email in the docentes collection (docentes/{email}), so an administrator can create one before
// that person ever signs in.
export interface DocenteRecord {
  email: string;
  name?: string;
  // false while deactivated: the teacher keeps their groups but cannot open the dashboard (missing = active).
  activo?: boolean;
  // The name was taken from their Univalle account when they signed in (syncStaffName).
  nameFromAccount?: boolean;
  createdAt?: string;
  createdBy?: string;
}

export const emailKey = (email: string) => email.trim().toLowerCase();
const docenteRef = (email: string) => doc(db, 'docentes', emailKey(email));

async function isDocenteAccount(user: UserData): Promise<boolean> {
  if (isDevUser(user.uid)) return user.role === 'docente';
  if (!user.email) return false;
  try {
    const snapshot = await getDoc(docenteRef(user.email));
    return snapshot.exists() && snapshot.data().activo !== false;
  } catch {
    return false;
  }
}

// The dashboard role of this account, or null when it may not open it.
export async function staffRole(user: UserData): Promise<StaffRole | null> {
  if (await isAdminAccount(user)) return 'admin';
  return (await isDocenteAccount(user)) ? 'docente' : null;
}

// Role as stored now (not the one cached in the session): it may have been granted a moment ago.
// In development, only accounts listed in VITE_ADMIN_EMAILS count as admins so an admin in Firestore can test as a student.
export async function isAdminAccount(user: UserData): Promise<boolean> {
  if (isDevUser(user.uid)) return user.role === 'admin';
  if (isConfiguredAdmin(user.email)) return true;
  if (import.meta.env.DEV) return false;
  const data = (await getDoc(userRef(user.uid))).data();
  return data?.role === 'admin' || data?.isAdmin === true || (await isPanelAdmin(user.email));
}

// Whether any admin exists yet (otherwise the first institutional account may claim the role).
export async function hasAnyAdmin(): Promise<boolean> {
  if (isDevUser(useAuthStore.getState().user?.uid)) return true;
  const users = collection(db, 'users');
  try {
    const [byRole, byFlag, created] = await Promise.all([
      getDocs(query(users, where('role', '==', 'admin'), limit(1))),
      getDocs(query(users, where('isAdmin', '==', true), limit(1))),
      getDocs(query(collection(db, 'administradores'), limit(1))).catch(() => null),
    ]);
    return !byRole.empty || !byFlag.empty || Boolean(created && !created.empty);
  } catch {
    return false;
  }
}

// Called when a session opens: whether this account is an administrator. The accounts listed in VITE_ADMIN_EMAILS are,
// from their first sign-in, and get the role written on their profile (merged, nothing else is touched) so the
// dashboard lists them as such. In development, accounts not in VITE_ADMIN_EMAILS enter as students in memory without
// touching their Firestore role.
export function withAdminRole(user: UserData): UserData {
  if (isDevUser(user.uid)) return user;
  if (import.meta.env.DEV && !isConfiguredAdmin(user.email)) return { ...user, role: 'student' };
  if (user.role === 'admin' || !isConfiguredAdmin(user.email)) return user;
  grantAdminRole(user.uid).catch((error) => console.error('Could not write the admin role:', error));
  return { ...user, role: 'admin' };
}

// The admin role first (the .env, the profile, or created from the dashboard) and then, for everybody else, whether an
// administrator made this account a teacher.
export async function withStaffRole(user: UserData): Promise<UserData> {
  const withAdmin = withAdminRole(user);
  if (withAdmin.role === 'admin') return withAdmin;
  if (!isDevUser(user.uid) && !import.meta.env.DEV && (await isPanelAdmin(user.email))) return { ...withAdmin, role: 'admin' };
  return (await isDocenteAccount(withAdmin)) ? { ...withAdmin, role: 'docente' } : withAdmin;
}

export const claimFirstAdmin = (user: UserData) =>
  isDevUser(user.uid) ? Promise.resolve() : grantAdminRole(user.uid, { email: user.email, name: user.name });

// Sandbox (?dev=...): what the dashboard changes lives in memory only.
const DEV_STUDENT = 'dev-student-danna';
const devProgress = new Map<string, GameProgress>();
const devLostCharacters = new Map<string, string[]>();
// The sandbox teacher (the ?dev=docente identity), who follows the test student in 2026-2 (periodoService).
const devDocentes = new Map<string, DocenteRecord>([
  ['fabian.cordoba@correounivalle.edu.co', { email: 'fabian.cordoba@correounivalle.edu.co', name: 'Fabian Stiven Valencia Cordoba' }],
]);
// Administrators created from the dashboard in the sandbox.
const devAdmins = new Map<string, Partial<AdminAccount>>();
// Students edited or deleted from the dashboard in the sandbox.
const devEdits = new Map<string, StudentEdit>();
const devDeleted = new Set<string>();
const devListeners = new Set<() => void>();
const devChanged = () => devListeners.forEach((listener) => listener());

const devAdminRecords = (): AdminUserRecord[] => {
  const user = useAuthStore.getState().user;
  if (!user) return [];
  const studentProgress = devProgress.get(DEV_STUDENT) ?? useProgressStore.getState().progress;
  const student: AdminUserRecord = {
    uid: DEV_STUDENT,
    name: 'Danna Guerrero Vargas',
    nombresApellidos: 'Danna Guerrero Vargas',
    email: 'danna.guerrero@correounivalle.edu.co',
    photoURL: '/sprites-2d/woman/Elfa.png',
    codigoEstudiantil: '202427615',
    sedeCodigo: '00',
    sedeNombre: 'Cali (Meléndez)',
    facultadCodigo: '05',
    facultadNombre: 'Facultad de Ingeniería',
    programaCodigo: '3743',
    programaNombre: 'Ingeniería de Sistemas',
    acceptedLaw1581: true,
    acceptedLaw1581Date: '2026-10-12T19:10:00.000Z',
    isRegistrationComplete: true,
    nickname: 'Danna',
    avatarName: 'Elfa',
    gender: 'female',
    lostCharacters: devLostCharacters.get(DEV_STUDENT),
    role: 'student',
    progress: studentProgress,
    progressUpdatedAt: '2026-11-11T18:30:00.000Z',
  };
  const admin: AdminUserRecord = {
    ...user,
    role: 'admin',
    progress: normalizeProgress(undefined),
    progressUpdatedAt: '2026-11-17T15:00:00.000Z',
  };
  return [{ ...student, ...devEdits.get(DEV_STUDENT) }, admin].filter((each) => !devDeleted.has(each.uid));
};

const toRecord = (snapshot: QueryDocumentSnapshot): AdminUserRecord => {
  const data = snapshot.data();
  return {
    ...data,
    uid: snapshot.id,
    email: data.email || '',
    // Same defaults as in the game, so a player without progress shows as "pending".
    progress: normalizeProgress(data.progress),
    role: data.role === 'admin' || data.isAdmin ? 'admin' : 'student',
  };
};

const byName = (a: AdminUserRecord, b: AdminUserRecord) =>
  (a.nombresApellidos || a.name || a.email).toLowerCase().localeCompare((b.nombresApellidos || b.name || b.email).toLowerCase());

// Follows the users collection live: the dashboard updates whenever a player advances. Returns the unsubscribe.
export const subscribeToUsers = (onChange: (users: AdminUserRecord[]) => void, onError: (error: Error) => void): (() => void) => {
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const send = () => onChange(devAdminRecords());
    send();
    devListeners.add(send);
    const stop = useProgressStore.subscribe(send);
    return () => {
      devListeners.delete(send);
      stop();
    };
  }
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => onChange(snapshot.docs.map(toRecord).sort(byName)),
    (error) => {
      console.error('Could not follow the users collection:', error);
      onError(error);
    },
  );
};

// Follows only the profiles with these emails (a teacher's students): Firestore takes up to 30 values per «in» query,
// so the list goes in groups. Emails nobody registered with yet simply match nothing. Returns the unsubscribe.
export const subscribeToUsersByEmail = (
  emails: string[],
  onChange: (users: AdminUserRecord[]) => void,
  onError: (error: Error) => void,
): (() => void) => {
  const wanted = [...new Set(emails.map(emailKey))];
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const send = () => onChange(devAdminRecords().filter((u) => wanted.includes(emailKey(u.email))));
    send();
    devListeners.add(send);
    const stop = useProgressStore.subscribe(send);
    return () => {
      devListeners.delete(send);
      stop();
    };
  }
  if (wanted.length === 0) {
    onChange([]);
    return () => undefined;
  }
  const groups: AdminUserRecord[][] = [];
  let answered = 0;
  const stops: (() => void)[] = [];
  for (let start = 0, index = 0; start < wanted.length; start += 30, index++) {
    const group = wanted.slice(start, start + 30);
    let first = true;
    stops.push(
      onSnapshot(
        query(collection(db, 'users'), where('email', 'in', group)),
        (snapshot) => {
          groups[index] = snapshot.docs.map(toRecord);
          if (first) {
            first = false;
            answered++;
          }
          if (answered === Math.ceil(wanted.length / 30)) onChange(groups.flat().sort(byName));
        },
        (error) => {
          console.error('Could not follow the assigned students:', error);
          onError(error);
        },
      ),
    );
  }
  return () => stops.forEach((stop) => stop());
};

export async function fetchAllUsers(): Promise<AdminUserRecord[]> {
  if (isDevUser(useAuthStore.getState().user?.uid)) return devAdminRecords();
  const snapshot = await getDocs(collection(db, 'users'));
  return snapshot.docs.map(toRecord).sort(byName);
}

// --- Administrators ---

// Where an account's administrator role comes from: created from the dashboard (administradores/{email}), written on
// its profile (role: 'admin', e.g. the first administrator or an older one) or listed in VITE_ADMIN_EMAILS (.env, cannot
// be removed from the dashboard).
export type AdminSource = 'panel' | 'perfil' | 'configuracion';

export interface AdminAccount {
  email: string;
  name?: string;
  // The profile, when the person already signed in.
  uid?: string;
  photoURL?: string;
  sources: AdminSource[];
  createdAt?: string;
  createdBy?: string;
}

const adminRef = (email: string) => doc(db, 'administradores', emailKey(email));

// Whether an administrator created this account from the dashboard.
async function isPanelAdmin(email: string | undefined): Promise<boolean> {
  if (!email) return false;
  try {
    return (await getDoc(adminRef(email))).exists();
  } catch {
    return false;
  }
}

// Every administrator: those created from the dashboard, those with the role on their profile and those of the .env,
// merged by email. Returns the unsubscribe.
export const subscribeToAdmins = (onChange: (admins: AdminAccount[]) => void, onError: (error: Error) => void): (() => void) => {
  const merge = (created: Partial<AdminAccount>[], profiles: AdminUserRecord[]) => {
    const byEmail = new Map<string, AdminAccount>();
    const add = (email: string, source: AdminSource, extra: Partial<AdminAccount> = {}) => {
      const key = emailKey(email);
      if (!key) return;
      const current = byEmail.get(key) ?? { email: key, sources: [] };
      byEmail.set(key, {
        ...current,
        ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined && value !== '')),
        email: key,
        sources: current.sources.includes(source) ? current.sources : [...current.sources, source],
      });
    };
    for (const each of configuredAdminEmails()) add(each, 'configuracion');
    for (const each of created) add(each.email ?? '', 'panel', { name: each.name, createdAt: each.createdAt, createdBy: each.createdBy });
    for (const profile of profiles) {
      const extra = { uid: profile.uid, name: profile.nombresApellidos || profile.name, photoURL: profile.photoURL };
      if (profile.role === 'admin') add(profile.email, 'perfil', extra);
      else {
        // A profile without the role only completes an entry that exists for another reason (its name and picture).
        const current = byEmail.get(emailKey(profile.email));
        if (current) byEmail.set(current.email, { ...current, ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value)) });
      }
    }
    return [...byEmail.values()].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'es'));
  };

  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const send = () => onChange(merge([...devAdmins.values()], devAdminRecords()));
    send();
    devListeners.add(send);
    return () => {
      devListeners.delete(send);
    };
  }

  let created: Partial<AdminAccount>[] = [];
  let profiles: AdminUserRecord[] = [];
  let createdEmails = new Set<string>();
  const send = () => onChange(merge(created, profiles.filter((p) => p.role === 'admin' || createdEmails.has(emailKey(p.email)))));
  const stopCreated = onSnapshot(
    collection(db, 'administradores'),
    (snapshot) => {
      created = snapshot.docs.map((each) => ({ ...(each.data() as Partial<AdminAccount>), email: each.id }));
      createdEmails = new Set(created.map((each) => emailKey(each.email ?? '')));
      send();
    },
    (error) => {
      console.error('Could not follow the administradores collection:', error);
      onError(error);
    },
  );
  const stopProfiles = onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      profiles = snapshot.docs.map(toRecord);
      send();
    },
    (error) => {
      console.error('Could not follow the administrators profiles:', error);
      onError(error);
    },
  );
  return () => {
    stopCreated();
    stopProfiles();
  };
};

// Makes an account an administrator by its email (it may not have signed in yet). Only administradores/{email} is
// written: the person's profile is not touched.
export async function addAdmin(email: string, name: string): Promise<void> {
  const by = useAuthStore.getState().user;
  const record = {
    email: emailKey(email),
    ...(name.trim() ? { name: name.trim() } : {}),
    createdAt: new Date().toISOString(),
    ...(by?.email ? { createdBy: by.email } : {}),
  };
  if (isDevUser(by?.uid)) {
    devAdmins.set(record.email, record);
    devChanged();
    return;
  }
  await setDoc(adminRef(email), record, { merge: true });
}

// Takes the administrator role away: its administradores/{email} document goes and, when the profile carries the role,
// it is written back as a student (merged: nothing else of the profile changes). The .env administrators and the
// signed-in account itself cannot be removed (the dashboard does not offer it).
export async function removeAdmin(admin: AdminAccount): Promise<void> {
  const me = useAuthStore.getState().user;
  if (admin.sources.includes('configuracion')) throw new Error('Administrators of VITE_ADMIN_EMAILS are removed from the .env file.');
  if (me && emailKey(me.email) === admin.email) throw new Error('An administrator cannot remove themself.');
  if (isDevUser(me?.uid)) {
    devAdmins.delete(admin.email);
    devChanged();
    return;
  }
  if (admin.sources.includes('panel')) await deleteDoc(adminRef(admin.email));
  if (admin.uid && admin.sources.includes('perfil')) await setDoc(userRef(admin.uid), { role: 'student', isAdmin: false }, { merge: true });
}

// --- Editing and deleting ---

// What an administrator may correct in a student's registration (the email is their Google account: it cannot change).
export type StudentEdit = Partial<
  Pick<AdminUserRecord, 'nombresApellidos' | 'codigoEstudiantil' | 'sedeCodigo' | 'sedeNombre' | 'facultadCodigo' | 'facultadNombre' | 'programaCodigo' | 'programaNombre' | 'nickname'>
>;

// Corrects a student's registration (merged: progress, consent and everything else stay). A new alias keeps its
// search key (nicknameKey) next to it, as the character selection does.
export async function updateStudent(uid: string, changes: StudentEdit): Promise<void> {
  const clean = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as StudentEdit;
  if (clean.nombresApellidos) clean.nombresApellidos = formatFullName(clean.nombresApellidos);
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    devEdits.set(uid, { ...devEdits.get(uid), ...clean });
    devChanged();
    return;
  }
  await setDoc(userRef(uid), { ...clean, ...(clean.nickname ? { nicknameKey: nicknameKey(clean.nickname) } : {}) }, { merge: true });
}

// Deletes a student's profile (users/{uid}): registration, Ley 1581 consent, character and progress. Their Google
// account is not touched (only Firebase can delete it): if they sign in again they register from the start. Their
// email stays in the groups it was assigned to, as «sin registrar».
export async function deleteStudent(uid: string): Promise<void> {
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    devDeleted.add(uid);
    devChanged();
    return;
  }
  await deleteDoc(userRef(uid));
}

// Renames a teacher (the email is the key of the role: to change it, the teacher is deleted and created again).
export async function renameDocente(email: string, name: string): Promise<void> {
  const value = formatFullName(name);
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const current = devDocentes.get(emailKey(email));
    if (current) devDocentes.set(emailKey(email), { ...current, name: value });
    devChanged();
    return;
  }
  await setDoc(docenteRef(email), { name: value }, { merge: true });
}

// Renames an administrator created from the dashboard.
export async function renameAdmin(email: string, name: string): Promise<void> {
  const value = formatFullName(name);
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const current = devAdmins.get(emailKey(email));
    if (current) devAdmins.set(emailKey(email), { ...current, name: value });
    devChanged();
    return;
  }
  await setDoc(adminRef(email), { name: value }, { merge: true });
}

// When a teacher or an administrator created from the dashboard signs in, the name an administrator typed (or left
// empty) is replaced by the real one of their Univalle account, written «Nombre Apellido» (formatFullName). Only that
// field of their own docentes/administradores document is written, and only when it differs.
export async function syncStaffName(user: UserData): Promise<void> {
  if (isDevUser(user.uid) || !user.email || !user.name || user.name === 'Sin nombre') return;
  const name = formatFullName(user.name);
  const refs = [user.role === 'docente' ? docenteRef(user.email) : null, user.role === 'admin' ? adminRef(user.email) : null].filter(
    (ref): ref is NonNullable<typeof ref> => ref !== null,
  );
  for (const ref of refs) {
    const snapshot = await getDoc(ref);
    if (snapshot.exists() && snapshot.data().name !== name) await setDoc(ref, { name, nameFromAccount: true }, { merge: true });
  }
}

// --- Teachers (docentes) ---

// Follows the teachers created by administrators. Returns the unsubscribe.
export const subscribeToDocentes = (onChange: (docentes: DocenteRecord[]) => void, onError: (error: Error) => void): (() => void) => {
  const sorted = (list: DocenteRecord[]) => [...list].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'es'));
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const send = () => onChange(sorted([...devDocentes.values()]));
    send();
    devListeners.add(send);
    return () => {
      devListeners.delete(send);
    };
  }
  return onSnapshot(
    collection(db, 'docentes'),
    (snapshot) => onChange(sorted(snapshot.docs.map((each) => ({ ...(each.data() as Partial<DocenteRecord>), email: each.id })))),
    (error) => {
      console.error('Could not follow the docentes collection:', error);
      onError(error);
    },
  );
};

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// Creates (or renames) a teacher. Only docentes/{email} is written: the person's profile is not touched.
export async function addDocente(email: string, name: string): Promise<void> {
  const by = useAuthStore.getState().user;
  const record: DocenteRecord = {
    email: emailKey(email),
    ...(name.trim() ? { name: name.trim() } : {}),
    createdAt: new Date().toISOString(),
    ...(by?.email ? { createdBy: by.email } : {}),
  };
  if (isDevUser(by?.uid)) {
    devDocentes.set(record.email, record);
    devChanged();
    return;
  }
  await setDoc(docenteRef(email), record, { merge: true });
}

// Deactivates a teacher (they cannot open the dashboard, their groups stay as they are) or activates them again.
export async function setDocenteActivo(email: string, activo: boolean): Promise<void> {
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    const current = devDocentes.get(emailKey(email));
    if (current) devDocentes.set(emailKey(email), { ...current, activo });
    devChanged();
    return;
  }
  await setDoc(docenteRef(email), { activo }, { merge: true });
}

// Deletes a teacher: only docentes/{email} goes; the person's profile and progress stay, and their groups keep their
// email (if the teacher is created again with it, they get them back).
export async function removeDocente(email: string): Promise<void> {
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    devDocentes.delete(emailKey(email));
    devChanged();
    return;
  }
  await deleteDoc(docenteRef(email));
}

// --- Resetting progress ---

export interface ResetOptions {
  // Also give back the characters lost to a third bajo, so they can be chosen again.
  restoreCharacters?: boolean;
  // Keep the introduction video and the tutorial of the controls as seen (true for students).
  seenIntro?: boolean;
}

// Firestore rejects undefined values: the dates of what is not done yet are left out.
const withoutUndefined = (progress: GameProgress) => Object.fromEntries(Object.entries(progress).filter(([, value]) => value !== undefined));

// What a reset writes on a profile. The whole progress map is replaced (update, not merge), so nothing of the old game
// is kept; the registration, the consent and the chosen character are untouched. progressResetAt tells that player's
// open game to start over (watchProgressReset in progressService).
function resetFields(options: ResetOptions) {
  const now = new Date().toISOString();
  return {
    progress: withoutUndefined(newGameProgress(options.seenIntro ?? true)),
    progressUpdatedAt: now,
    progressResetAt: now,
    ...(options.restoreCharacters ? { lostCharacters: [] } : {}),
  };
}

// Sends these players back to the start of the game: missions, bonuses, stars, defeats and items. Writes in batches.
export async function resetPlayersProgress(uids: string[], options: ResetOptions = {}): Promise<void> {
  if (uids.length === 0) return;
  if (isDevUser(useAuthStore.getState().user?.uid)) {
    for (const uid of uids) {
      devProgress.set(uid, newGameProgress(options.seenIntro ?? true));
      if (options.restoreCharacters) devLostCharacters.set(uid, []);
    }
    devChanged();
    return;
  }
  for (let start = 0; start < uids.length; start += 400) {
    const batch = writeBatch(db);
    for (const uid of uids.slice(start, start + 400)) batch.update(userRef(uid), resetFields(options));
    await batch.commit();
  }
}

// The administrator's own game from the very beginning (introduction video and tutorial included), loaded at once.
export async function resetOwnProgress(): Promise<void> {
  const user = useAuthStore.getState().user;
  if (!user) return;
  if (!isDevUser(user.uid)) {
    const fields = resetFields({ seenIntro: false });
    try {
      await updateDoc(userRef(user.uid), fields);
    } catch {
      // The profile may not exist yet: create it (merged, nothing else is touched).
      await setDoc(userRef(user.uid), fields, { merge: true });
    }
  }
  useProgressStore.getState().loadProgress(newGameProgress(false));
}

/**
 * Exports the list of users and their game progress into a downloadable UTF-8 CSV.
 */
export const exportUsersToCSV = (users: AdminUserRecord[], docenteEmails?: Set<string>): void => {
  if (!users || users.length === 0) {
    alert('No hay registros de usuarios para exportar.');
    return;
  }

  const headers = [
    'Código Estudiantil',
    'Nombres y Apellidos',
    'Correo Institucional',
    'Sede',
    'Facultad',
    'Programa Académico',
    'Personaje en el Juego',
    'Raza del Personaje',
    'Cualidades de la Raza',
    'Nombre del Personaje',
    'Misión 1 (Avance)',
    'Misión 1 (Completada)',
    'Anuncio del Alcalde (Leído)',
    'Ayuda de la Aldeana',
    'Ayuda de Imeri',
    'Gema',
    'Soga',
    'Pociones',
    'Zumbadores Derrotados',
    'Golem Desactivado',
    'Estrellas',
    'Estrellas Extra (Bonos)',
    'Estrellas Extra Perdidas',
    'Derrotas Totales',
    'Personajes Perdidos',
    'Derrotas (Misión 1)',
    'Derrotas (Misión 2)',
    'Segundos Bajos',
    'Terceros Bajos',
    'Misión 2 (Avance)',
    'Misión 2 (Completada)',
    'Ayuda del Elfo',
    'Herramientas del Elfo',
    'Duendes Derrotados',
    'Frutas Buenas Comidas',
    'Sendero Oculto (Mapa)',
    'Misión 3 (Avance)',
    'Misión 3 (Completada)',
    'Ayuda de Hedrig',
    'Objetos de Hedrig',
    'Espectro Calmado (Muñeca)',
    'Ogro Vencido (Guante)',
    'Derrotas (Misión 3)',
    'Dríada Escuchada',
    'Cáliz Tomado',
    'Juego Completado',
    'Bono 1 (Anillo de Oro)',
    'Bono 2 (Amuleto del Hada)',
    'Última Actividad',
    'Autorización de Datos',
    'Fecha de Autorización',
    'Tipo de Usuario',
    'Periodo de Registro',
  ];

  const escapeCSV = (val: unknown): string => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const missionColumns = (u: AdminUserRecord) => {
    const { steps, percent, completed } = getMissionSummary(u.progress);
    const desafio2 = getDesafio2Summary(u.progress);
    const desafio3 = getDesafio3Summary(u.progress);
    const cierre = getCierreSummary(u.progress);
    const bonos = getBonosSummary(u.progress);
    const done3 = (id: string) => desafio3.steps.find((s) => s.id === id)?.done ?? false;
    const when = (iso: string | undefined) => (iso ? new Date(iso).toLocaleString('es-CO') : 'sin fecha');
    const step = (id: string) => steps.find((s) => s.id === id)!;
    const yesNo = (done: boolean) => (done ? 'Sí' : 'No');
    return [
      escapeCSV(`${percent}%`),
      escapeCSV(completed ? `Sí (${u.progress?.mision1CompletadaEn ? new Date(u.progress.mision1CompletadaEn).toLocaleString('es-CO') : 'sin fecha'})` : 'No'),
      escapeCSV(yesNo(step('carta').done)),
      escapeCSV(step('aldeana').status),
      escapeCSV(step('imeri').status),
      escapeCSV(yesNo(step('gema').done)),
      escapeCSV(yesNo(step('soga').done)),
      escapeCSV(step('insecticida').status),
      escapeCSV(step('zumbadores').status),
      escapeCSV(yesNo(step('golem').done)),
      escapeCSV(`${u.progress.estrellas} de ${STARS}`),
      escapeCSV(u.progress.vidasExtra),
      escapeCSV(u.progress.vidasExtraPerdidas),
      escapeCSV(countDerrotas(u.progress)),
      escapeCSV((u.lostCharacters ?? []).join(', ') || 'Ninguno'),
      escapeCSV(u.progress.derrotas.desafio1 ?? 0),
      escapeCSV(u.progress.derrotas.desafio2 ?? 0),
      escapeCSV(u.progress.reinicios.segundoBajo ?? 0),
      escapeCSV(u.progress.reinicios.tercerBajo ?? 0),
      escapeCSV(desafio2.unlocked ? `${desafio2.percent}%` : 'Bloqueada'),
      escapeCSV(desafio2.completed ? `Sí (${u.progress?.mision2CompletadaEn ? new Date(u.progress.mision2CompletadaEn).toLocaleString('es-CO') : 'sin fecha'})` : 'No'),
      escapeCSV(desafio2.unlocked ? desafio2.steps[0].status : 'Bloqueada'),
      escapeCSV(`${desafio2.steps.filter((s) => s.id.startsWith('recoger') && s.done).length} de 3`),
      escapeCSV(desafio2.steps.find((s) => s.id === 'duendes')!.status),
      escapeCSV(desafio2.steps.find((s) => s.id === 'frutos')!.status),
      escapeCSV(yesNo(desafio2.steps.find((s) => s.id === 'mapa')?.done ?? false)),
      escapeCSV(desafio3.unlocked ? `${desafio3.percent}%` : 'Bloqueada'),
      escapeCSV(desafio3.completed ? `Sí (${when(u.progress?.mision3CompletadaEn)})` : 'No'),
      escapeCSV(desafio3.unlocked ? desafio3.steps.find((s) => s.id === 'hedrig')!.status : 'Bloqueada'),
      escapeCSV(`${desafio3.steps.filter((s) => s.id.startsWith('recoger') && s.done).length} de 3`),
      escapeCSV(yesNo(done3('espectro'))),
      escapeCSV(yesNo(done3('ogro'))),
      escapeCSV(u.progress.derrotas.desafio3 ?? 0),
      escapeCSV(yesNo(cierre.steps.find((s) => s.id === 'driada')?.done ?? false)),
      escapeCSV(yesNo(cierre.steps.find((s) => s.id === 'caliz')?.done ?? false)),
      escapeCSV(cierre.completed ? `Sí (${when(u.progress?.juegoCompletadoEn)})` : 'No'),
      escapeCSV(yesNo(bonos.steps.find((s) => s.id === 'anillo')?.done ?? false)),
      escapeCSV(yesNo(bonos.steps.find((s) => s.id === 'amuleto')?.done ?? false)),
      escapeCSV(u.progressUpdatedAt ? new Date(u.progressUpdatedAt).toLocaleString('es-CO') : 'Sin actividad'),
    ];
  };

  const rows = users.map((u) => [
    escapeCSV(u.codigoEstudiantil || 'Pendiente'),
    escapeCSV(u.nombresApellidos || u.name || 'Sin especificar'),
    escapeCSV(u.email),
    escapeCSV(u.sedeNombre || u.sedeCodigo || 'No especificada'),
    escapeCSV(u.facultadNombre || u.facultadCodigo || 'No especificada'),
    escapeCSV(u.programaNombre || u.programaCodigo || 'No especificado'),
    escapeCSV(u.avatarName || 'Pendiente'),
    escapeCSV(raceOfAvatar(u.avatarName)?.name ?? 'Pendiente'),
    escapeCSV(raceOfAvatar(u.avatarName)?.traits.join(', ') ?? 'Pendiente'),
    escapeCSV(u.nickname || 'Sin alias'),
    ...missionColumns(u),
    escapeCSV(u.acceptedLaw1581 ? 'Autorizado' : 'Pendiente'),
    escapeCSV(u.acceptedLaw1581Date ? new Date(u.acceptedLaw1581Date).toLocaleString('es-CO') : 'Sin fecha'),
    escapeCSV(u.role === 'admin' ? 'Administrador' : docenteEmails?.has(emailKey(u.email)) ? 'Docente' : 'Estudiante'),
    escapeCSV(u.periodo || PERIODO_BASE),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  // Prefix with UTF-8 BOM so Excel opens accents and special characters properly
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  const timestamp = new Date().toISOString().slice(0, 10);
  link.setAttribute('href', url);
  link.setAttribute('download', `brillo_en_la_montana_usuarios_${timestamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
