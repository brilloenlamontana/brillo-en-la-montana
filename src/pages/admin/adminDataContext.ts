import { createContext, useContext } from 'react';
import type { AdminAccount, AdminUserRecord, DocenteRecord, StaffRole } from '@/services/adminService';
import type { Grupo, PeriodosState } from '@/services/periodoService';
import type { UserData, UserRole } from '@/store/authStore';

// What every module of the dashboard reads (AdminDataProvider in AdminData.tsx fills it, live).

export interface AdminData {
  user: UserData;
  role: StaffRole;
  isAdmin: boolean;

  // Players (administrators: every profile; a teacher: the students of their groups in the period).
  users: AdminUserRecord[];
  loadingUsers: boolean;
  refresh: () => Promise<void>;

  docentes: DocenteRecord[];
  // Administrators (empty for a teacher).
  admins: AdminAccount[];

  // Academic periods and the one on screen (shared by every module).
  periodos: PeriodosState;
  periodo: string;
  choosePeriodo: (periodo: string) => void;

  // Course catalogue (codigo → nombre) and the groups of the period (a teacher: only theirs).
  materias: Record<string, string>;
  grupos: Grupo[];

  // Derived helpers.
  // A student's email → their groups in the period.
  gruposDe: Map<string, Grupo[]>;
  roleOf: (record: AdminUserRecord) => UserRole;
  docenteName: (email: string) => string;
  grupoLabel: (grupo: Grupo) => string;
  // The students of the period: registered in it or in one of its groups (never administrators or teachers).
  estudiantes: AdminUserRecord[];
  // Emails in the period's groups that no profile has yet (students who have not registered).
  pendientes: string[];
}

export const AdminDataContext = createContext<AdminData | null>(null);

export function useAdminData(): AdminData {
  const data = useContext(AdminDataContext);
  if (!data) throw new Error('useAdminData must be used inside <AdminDataProvider>');
  return data;
}

