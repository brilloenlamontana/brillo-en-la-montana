import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  emailKey,
  fetchAllUsers,
  subscribeToAdmins,
  subscribeToDocentes,
  subscribeToUsers,
  subscribeToUsersByEmail,
  type AdminAccount,
  type AdminUserRecord,
  type DocenteRecord,
  type StaffRole,
} from '@/services/adminService';
import { PERIODO_BASE, subscribeToGrupos, subscribeToMaterias, subscribeToPeriodos, type Grupo, type PeriodosState } from '@/services/periodoService';
import { useAuthStore, type UserRole } from '@/store/authStore';
import { AdminDataContext, type AdminData } from './adminDataContext';

// Everything the dashboard's modules read, followed live once for the whole dashboard: the players, the teachers, the
// administrators, the academic periods with the one on screen, the course catalogue and the groups of that period.
// An administrator follows every player; a teacher only the students of their own groups.

export function AdminDataProvider({ role, children }: { role: StaffRole; children: ReactNode }) {
  const user = useAuthStore((state) => state.user)!;
  const isAdmin = role === 'admin';

  const [docentes, setDocentes] = useState<DocenteRecord[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [periodos, setPeriodos] = useState<PeriodosState>({ periodos: [PERIODO_BASE], actual: PERIODO_BASE });
  const [periodoElegido, setPeriodoElegido] = useState<string | null>(null);
  const periodo = periodoElegido ?? periodos.actual;
  const [materias, setMaterias] = useState<Record<string, string>>({});
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  useEffect(() => subscribeToPeriodos(setPeriodos), []);
  useEffect(() => subscribeToMaterias(setMaterias), []);
  useEffect(() => subscribeToDocentes(setDocentes, () => setDocentes([])), []);
  useEffect(() => (isAdmin ? subscribeToAdmins(setAdmins, () => setAdmins([])) : undefined), [isAdmin]);
  useEffect(() => subscribeToGrupos(periodo, setGrupos, isAdmin ? undefined : user.email), [periodo, isAdmin, user.email]);

  const gruposDe = useMemo(() => {
    const byStudent = new Map<string, Grupo[]>();
    for (const grupo of grupos) for (const email of grupo.estudiantes) byStudent.set(email, [...(byStudent.get(email) ?? []), grupo]);
    return byStudent;
  }, [grupos]);
  const estudiantesKey = useMemo(() => [...gruposDe.keys()].sort().join(','), [gruposDe]);

  // An administrator follows every profile; a teacher only those of the students of their groups.
  useEffect(() => {
    if (!isAdmin) return;
    return subscribeToUsers(
      (list) => {
        setUsers(list);
        setLoadingUsers(false);
      },
      () => setLoadingUsers(false),
    );
  }, [isAdmin]);
  useEffect(() => {
    if (isAdmin) return;
    return subscribeToUsersByEmail(
      estudiantesKey ? estudiantesKey.split(',') : [],
      (list) => {
        setUsers(list);
        setLoadingUsers(false);
      },
      () => setLoadingUsers(false),
    );
  }, [isAdmin, estudiantesKey]);

  const refresh = useCallback(async () => {
    if (!isAdmin) return;
    setUsers(await fetchAllUsers());
  }, [isAdmin]);

  const docenteEmails = useMemo(() => new Set(docentes.map((d) => emailKey(d.email))), [docentes]);
  const adminEmails = useMemo(() => new Set(admins.map((a) => a.email)), [admins]);
  const roleOf = useCallback(
    (record: AdminUserRecord): UserRole =>
      record.role === 'admin' || adminEmails.has(emailKey(record.email)) ? 'admin' : docenteEmails.has(emailKey(record.email)) ? 'docente' : 'student',
    [docenteEmails, adminEmails],
  );
  // A group's teacher may be a teacher or an administrator who also teaches.
  const docenteName = useCallback(
    (email: string) => docentes.find((d) => emailKey(d.email) === email)?.name || admins.find((a) => a.email === email)?.name || email,
    [docentes, admins],
  );
  const grupoLabel = useCallback((g: Grupo) => `${g.codigo}-${g.grupo}${materias[g.codigo] ? ` · ${materias[g.codigo]}` : ''}`, [materias]);

  const estudiantes = useMemo(
    () => users.filter((u) => roleOf(u) === 'student' && ((u.periodo || PERIODO_BASE) === periodo || gruposDe.has(emailKey(u.email)))),
    [users, roleOf, periodo, gruposDe],
  );
  const pendientes = useMemo(() => {
    const registered = new Set(users.map((u) => emailKey(u.email)));
    return [...gruposDe.keys()].filter((email) => !registered.has(email)).sort();
  }, [users, gruposDe]);

  const value = useMemo<AdminData>(
    () => ({
      user,
      role,
      isAdmin,
      users,
      loadingUsers,
      refresh,
      docentes,
      admins,
      periodos,
      periodo,
      choosePeriodo: setPeriodoElegido,
      materias,
      grupos,
      gruposDe,
      roleOf,
      docenteName,
      grupoLabel,
      estudiantes,
      pendientes,
    }),
    [user, role, isAdmin, users, loadingUsers, refresh, docentes, admins, periodos, periodo, materias, grupos, gruposDe, roleOf, docenteName, grupoLabel, estudiantes, pendientes],
  );
  return <AdminDataContext.Provider value={value}>{children}</AdminDataContext.Provider>;
}
