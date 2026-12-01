import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { playAsStudent } from '@/app/onboarding';
import { ManualButton } from '@/components/manual/UserManual';
import { formatFullName } from '@/data/univalle';
import { WorldBackdrop } from '@/components/WorldBackdrop';
import { useNoMusic } from '@/game/engine/audio/useMenuMusic';
import { claimFirstAdmin, hasAnyAdmin, staffRole, type StaffRole } from '@/services/adminService';
import { signOutUser } from '@/services/userService';
import { useAuthStore } from '@/store/authStore';
import { AdminDataProvider } from './AdminData';
import { useAdminData } from './adminDataContext';
import { FIELD } from './format';

// The admin dashboard (/admin/*): a left menu with the modules, grouped by what they are for, and the academic period on
// screen at the top (every module shows that period). It has no sign-in of its own: whoever is not signed in goes to the
// game's sign-in, which brings administrators and teachers back here. Administrators reach every module; a teacher
// (docente) only the summary, their students and their courses, read-only. Who sees what is decided here only for the
// interface; the data itself must be protected by the Firestore security rules (see README).

const ResumenModule = lazy(() => import('./modules/ResumenModule'));
const EstudiantesModule = lazy(() => import('./modules/EstudiantesModule'));
const DocentesModule = lazy(() => import('./modules/DocentesModule'));
const MateriasModule = lazy(() => import('./modules/MateriasModule'));
const PeriodosModule = lazy(() => import('./modules/PeriodosModule'));
const AdministradoresModule = lazy(() => import('./modules/AdministradoresModule'));
const JugarModule = lazy(() => import('./modules/JugarModule'));

// `mine` items are shortcuts to a module filtered to the signed-in administrator's own groups (an administrator may
// teach too): they add no route of their own.
type NavItem = { path: string; label: string; icon: string; roles: StaffRole[]; element: ReactNode; docenteLabel?: string; mine?: boolean };
type NavSection = { title: string; items: NavItem[] };

// Icons: 24×24 outline paths (stroke), like the rest of the dashboard.
const ICONS = {
  resumen: 'M4 13h6V4H4v9zm0 7h6v-5H4v5zm10 0h6v-9h-6v9zm0-16v5h6V4h-6z',
  estudiantes: 'M17 20h5v-2a3 3 0 00-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.28-.36-1.86M7 20H2v-2a3 3 0 015.36-1.86M7 20v-2c0-.66.13-1.28.36-1.86m0 0a5 5 0 019.28 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  docentes: 'M12 14l9-5-9-5-9 5 9 5zm0 0v6m-6.5-9.4V16c0 1.1 2.9 3 6.5 3s6.5-1.9 6.5-3v-5.4',
  materias: 'M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5s3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18s-3.33.48-4.5 1.25',
  periodos: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  administradores: 'M9 12l2 2 4-4m5.62-4.02A11.96 11.96 0 0112 2.94a11.96 11.96 0 01-8.62 3.04A12.02 12.02 0 003 9c0 5.59 3.82 10.29 9 11.62 5.18-1.33 9-6.03 9-11.62 0-1.04-.13-2.05-.38-3.02z',
  jugar: 'M14.75 11.17l-4.2-2.42A1 1 0 009 9.62v4.76a1 1 0 001.55.87l4.2-2.42a1 1 0 000-1.66zM21 12a9 9 0 11-18 0 9 9 0 0118 0z',
} as const;

const SECTIONS: NavSection[] = [
  { title: 'General', items: [{ path: '', label: 'Resumen', icon: ICONS.resumen, roles: ['admin', 'docente'], element: <ResumenModule /> }] },
  {
    title: 'Seguimiento',
    items: [{ path: 'estudiantes', label: 'Estudiantes', docenteLabel: 'Mis estudiantes', icon: ICONS.estudiantes, roles: ['admin', 'docente'], element: <EstudiantesModule /> }],
  },
  {
    title: 'Académico',
    items: [
      { path: 'docentes', label: 'Docentes', icon: ICONS.docentes, roles: ['admin'], element: <DocentesModule /> },
      { path: 'materias', label: 'Materias y grupos', docenteLabel: 'Mis materias', icon: ICONS.materias, roles: ['admin', 'docente'], element: <MateriasModule /> },
      { path: 'periodos', label: 'Periodos académicos', icon: ICONS.periodos, roles: ['admin'], element: <PeriodosModule /> },
    ],
  },
  { title: 'Sistema', items: [{ path: 'administradores', label: 'Administradores', icon: ICONS.administradores, roles: ['admin'], element: <AdministradoresModule /> }] },
  {
    title: 'Mi cuenta',
    items: [
      { path: 'materias', label: 'Mis materias', icon: ICONS.materias, roles: ['admin'], element: null, mine: true },
      { path: 'estudiantes', label: 'Mis estudiantes', icon: ICONS.estudiantes, roles: ['admin'], element: null, mine: true },
      { path: 'jugar', label: 'Jugar', icon: ICONS.jugar, roles: ['admin'], element: <JugarModule /> },
    ],
  },
];

function Icon({ d, className = 'w-5 h-5' }: { d: string; className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d={d} />
    </svg>
  );
}

export default function AdminPage() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  useNoMusic();

  // `access` is the answer for one account: while it belongs to another (or there is none yet) it is still being checked.
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [access, setAccess] = useState<{ uid: string; role: StaffRole | null; anyAdmin: boolean } | null>(null);
  const checked = user !== null && access?.uid === user.uid;
  const role = checked ? access.role : undefined;

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        const found = await staffRole(user);
        const anyAdmin = found === 'admin' || (await hasAnyAdmin());
        if (!alive) return;
        setAuthError(null);
        setAccess({ uid: user.uid, role: found, anyAdmin });
      } catch (error) {
        console.error('Could not verify the admin permissions:', error);
        if (!alive) return;
        setAuthError('Error al verificar permisos de administrador en la base de datos.');
        setAccess({ uid: user.uid, role: null, anyAdmin: true });
      }
    })();
    return () => {
      alive = false;
    };
  }, [user]);

  const handleClaimFirstAdmin = async () => {
    if (!user) return;
    setAuthLoading(true);
    try {
      await claimFirstAdmin(user);
      useAuthStore.getState().updateUser({ role: 'admin' });
      setAccess({ uid: user.uid, role: 'admin', anyAdmin: true });
      setAuthError(null);
    } catch (error) {
      console.error('Could not claim the admin role:', error);
      alert('Error al asignar rol de administrador inicial.');
    } finally {
      setAuthLoading(false);
    }
  };

  const goPlay = () => {
    playAsStudent();
    navigate('/mundo');
  };

  // 1. Not signed in: the one sign-in of the game (it brings administrators and teachers back here).
  if (!user) return <Navigate to="/login" replace />;

  // 2. Signed in, but neither administrator nor teacher: access denied (or claiming the first administrator).
  if (role === null) {
    return (
      <main className="h-dvh w-full bg-madera-900 flex items-center justify-center p-4 select-none overflow-y-auto relative">
        <WorldBackdrop />
        <div className="w-full max-w-lg bg-papel-50 rounded-3xl p-6 sm:p-8 shadow-2xl border-2 border-madera-600 text-center flex flex-col items-center z-10">
          <div className="w-16 h-16 rounded-full bg-oro-300 flex items-center justify-center text-madera-700 mb-4 shadow-inner">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="font-serif text-2xl font-bold text-madera-800 mb-2">Acceso Restringido</h2>
          <p className="text-sm text-madera-600 mb-4 break-words">
            Has iniciado sesión con la cuenta <strong>{user.email}</strong>, pero este usuario no tiene privilegios de <strong>Administrador</strong> ni de{' '}
            <strong>Docente</strong> en el sistema.
          </p>
          {authError && <p className="text-xs text-carmesi mb-4">{authError}</p>}
          {access?.anyAdmin === false && (
            <div className="w-full mb-5 p-4 rounded-2xl bg-papel-200 border border-papel-400 text-left text-xs text-madera-700">
              <p className="font-semibold text-madera-800 mb-1">Acceso inicial para el primer administrador</p>
              <p className="mb-3 text-madera-600">
                Aún no se ha asignado un administrador en el portal institucional. Como usuario de la Universidad del Valle, puedes activar tu cuenta como
                Administrador Principal.
              </p>
              <button
                onClick={handleClaimFirstAdmin}
                disabled={authLoading}
                className="w-full py-2.5 px-4 bg-musgo-600 hover:bg-musgo-700 text-white font-semibold rounded-xl text-sm transition cursor-pointer shadow-sm disabled:opacity-60"
              >
                {authLoading ? 'Activando...' : 'Activar mi cuenta como Administrador'}
              </button>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3 w-full mt-2">
            <button onClick={goPlay} className="flex-1 py-3 px-4 rounded-xl border border-madera-400 text-madera-700 font-semibold text-sm hover:bg-papel-200 transition cursor-pointer">
              Ir al Mundo de Juego
            </button>
            <button
              onClick={() => void signOutUser()}
              className="flex-1 py-3 px-4 rounded-xl bg-madera-600 hover:bg-madera-700 text-papel-100 font-semibold text-sm transition cursor-pointer"
            >
              Cerrar Sesión
            </button>
          </div>
        </div>
      </main>
    );
  }

  // 3. Still checking.
  if (role === undefined || authLoading) return <Loading text="Verificando credenciales de administrador..." />;

  // 4. The dashboard.
  return (
    <AdminDataProvider role={role}>
      <AdminLayout />
    </AdminDataProvider>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div className="h-full min-h-[50vh] w-full flex flex-col items-center justify-center gap-4 bg-madera-900 text-papel-100 first:h-dvh">
      <div className="w-12 h-12 border-4 border-oro-400/30 border-t-oro-400 rounded-full animate-spin" />
      <p className="text-sm font-medium text-papel-300">{text}</p>
    </div>
  );
}

function ModuleLoading() {
  return (
    <div className="py-24 flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-oro-600/25 border-t-oro-600 rounded-full animate-spin" />
    </div>
  );
}

// The frame of the dashboard: the menu (fixed on wide screens, a drawer on phones), the top bar with the period, and
// the module of the current address.
function AdminLayout() {
  const { role, isAdmin, user, periodos, periodo, choosePeriodo } = useAdminData();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const sections = SECTIONS.map((section) => ({ ...section, items: section.items.filter((item) => item.roles.includes(role)) })).filter((s) => s.items.length > 0);
  const items = sections.flatMap((section) => section.items).filter((item) => !item.mine);
  const myEmail = user.email.trim().toLowerCase();
  const current = items.find((item) => location.pathname.replace(/\/+$/, '') === `/admin${item.path ? `/${item.path}` : ''}`) ?? items[0];

  // The drawer closes when another module is opened.
  const [seenPath, setSeenPath] = useState(location.pathname);
  if (seenPath !== location.pathname) {
    setSeenPath(location.pathname);
    setMenuOpen(false);
  }

  const menu = (
    <nav className="flex flex-col h-full text-papel-100" aria-label="Módulos del panel">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <span className="shrink-0 rounded-lg bg-papel-50 p-1.5">
          <img src="/univalle.svg" alt="Univalle" className="w-8 h-auto object-contain" />
        </span>
        <div className="min-w-0">
          <p className="font-serif font-bold text-base leading-tight">Brillo en la Montaña</p>
          <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-oro-400 text-madera-900 text-[10px] font-bold uppercase tracking-wider">
            {isAdmin ? 'Administración' : 'Docente'}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="px-3 mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-papel-400">{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const to = item.path ? `/admin/${item.path}` : '/admin';
                // A «mine» shortcut is lit when its module is filtered to me; the plain module item, when it is not.
                const filteredToMe = new URLSearchParams(location.search).get('docente') === myEmail;
                const active = location.pathname.replace(/\/+$/, '') === to && (item.mine ? filteredToMe : !filteredToMe || !isAdmin);
                return (
                <li key={`${item.path}${item.mine ? '-mine' : ''}`}>
                  <NavLink
                    to={item.mine ? `${to}?docente=${encodeURIComponent(myEmail)}` : to}
                    end
                    className={() =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                        active ? 'bg-oro-400 text-madera-900 shadow-sm' : 'text-papel-200 hover:bg-madera-700 hover:text-papel-50'
                      }`
                    }
                  >
                    <Icon d={item.icon} />
                    <span>{!isAdmin && item.docenteLabel ? item.docenteLabel : item.label}</span>
                  </NavLink>
                </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-madera-600 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
        <div className="px-2 [&_button]:!text-papel-200 [&_button:hover]:!text-papel-50">
          <ManualButton variant="link" />
        </div>
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-madera-900/40">
          {user.photoURL ? (
            <img src={user.photoURL} alt="" className="w-9 h-9 rounded-full border-2 border-oro-600 object-cover shrink-0" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-oro-400 text-madera-900 flex items-center justify-center text-sm font-bold shrink-0">{user.name.charAt(0) || 'A'}</div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-tight truncate" title={formatFullName(user.name)}>
              {formatFullName(user.name)}
            </p>
            <p className="text-[11px] text-papel-300 truncate">{user.email}</p>
          </div>
          <button
            onClick={() => void signOutUser()}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="shrink-0 w-9 h-9 rounded-lg text-papel-200 hover:bg-madera-700 hover:text-papel-50 flex items-center justify-center cursor-pointer"
          >
            <Icon d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="h-dvh w-full bg-papel-100 text-madera-800 flex overflow-hidden font-sans">
      {/* Menu: fixed from 1024 px, a drawer below */}
      <aside className="hidden lg:block w-64 shrink-0 bg-madera-800 border-r-2 border-oro-600">{menu}</aside>
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-madera-900/70" onClick={() => setMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full bg-madera-800 border-r-2 border-oro-600 shadow-2xl">{menu}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar: the module and the academic period on screen */}
        <header className="shrink-0 bg-papel-50 border-b border-papel-400 px-3 sm:px-6 lg:px-8 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center gap-3">
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir el menú"
            className="lg:hidden shrink-0 w-10 h-10 rounded-xl border border-papel-400 text-madera-700 hover:bg-papel-200 flex items-center justify-center cursor-pointer"
          >
            <Icon d="M4 6h16M4 12h16M4 18h16" />
          </button>
          <p className="min-w-0 flex-1 text-sm text-madera-500 truncate">
            <span className="hidden sm:inline">{isAdmin ? 'Administración' : 'Panel docente'} / </span>
            <span className="font-semibold text-madera-800">{!isAdmin && current?.docenteLabel ? current.docenteLabel : current?.label}</span>
          </p>
          <label className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-xs font-bold uppercase tracking-wide text-madera-500">Periodo</span>
            <select value={periodo} onChange={(e) => choosePeriodo(e.target.value)} aria-label="Periodo académico" className={`${FIELD} py-2 font-semibold cursor-pointer`}>
              {periodos.periodos.map((p) => (
                <option key={p} value={p}>
                  {p}
                  {p === periodos.actual ? ' (actual)' : ''}
                </option>
              ))}
            </select>
          </label>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1600px] mx-auto p-3 sm:p-6 lg:p-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Suspense fallback={<ModuleLoading />}>
              <Routes>
                {items.map((item) => (item.path ? <Route key={item.path} path={item.path} element={item.element} /> : <Route key="index" index element={item.element} />))}
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
