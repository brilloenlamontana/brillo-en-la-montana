import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SEDES } from '@/data/univalle';
import { getBonosSummary } from '@/game/challenges/bonos';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { countDerrotas, getCierreSummary } from '@/game/challenges/relatoCierre/mission';
import { emailKey, exportUsersToCSV, resetPlayersProgress, type AdminUserRecord } from '@/services/adminService';
import { PERIODO_BASE } from '@/services/periodoService';
import { STARS } from '@/store/progressStore';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, FIELD, OPEN_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, userMissions } from '../format';
import { ConsentChip, DialogShell, Fact, GruposChips, MissionBar, MissionSection, PageHeader, PlayerMenu, RoleChip, UserBonuses, UserPhoto } from '../ui';

// Students (/admin/estudiantes): the students of the period on screen with their progress, live. An administrator
// sees them all, narrows them by teacher, course group, sede or a search, opens each one's record, resets one
// student's levels at a time (their ⋮ menu or their record: never a whole list) and exports the list; a teacher sees
// only the students of their own groups, read-only. The address can carry the filters: ?q= (search), ?docente=
// (a teacher's email) and ?grupo= (a group id), so other modules link straight to a list.
export default function EstudiantesModule() {
  const { user, isAdmin, estudiantes, users, loadingUsers, refresh, docentes, grupos, gruposDe, pendientes: sinRegistrar, periodo, roleOf, docenteName, grupoLabel } = useAdminData();
  const [params, setParams] = useSearchParams();

  // The filters live in the address, so a link from another module opens the list already narrowed.
  const searchQuery = params.get('q') ?? '';
  const docenteFilter = (isAdmin && params.get('docente')) || 'ALL';
  const grupoFilter = params.get('grupo') ?? 'ALL';
  const setFilter = (changes: Record<string, string>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (!value || value === 'ALL') next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  const setSearchQuery = (value: string) => setFilter({ q: value });
  const [sedeFilter, setSedeFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);

  // The uid rather than the record: the open sheet follows the student's live progress.
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const selectedUser = useMemo(() => users.find((u) => u.uid === selectedUserId) ?? null, [users, selectedUserId]);
  const setSelectedUser = (record: AdminUserRecord | null) => setSelectedUserId(record?.uid ?? null);
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);

  // The teachers with groups in the period (the teacher filter), and the groups the group filter offers.
  const docentesConGrupos = useMemo(
    () => [...new Set(grupos.map((g) => g.docente))].sort((a, b) => docenteName(a).localeCompare(docenteName(b), 'es')),
    [grupos, docenteName],
  );
  const gruposDelFiltro = useMemo(() => (docenteFilter === 'ALL' ? grupos : grupos.filter((g) => g.docente === docenteFilter)), [grupos, docenteFilter]);
  // The student emails the teacher and group filters leave (null = no such filter).
  const enFiltro = useMemo(() => {
    if (grupoFilter !== 'ALL') return new Set(grupos.find((g) => g.id === grupoFilter)?.estudiantes ?? []);
    if (docenteFilter !== 'ALL') return new Set(gruposDelFiltro.flatMap((g) => g.estudiantes));
    return null;
  }, [grupoFilter, docenteFilter, grupos, gruposDelFiltro]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return estudiantes.filter((u) => {
      if (enFiltro && !enFiltro.has(emailKey(u.email))) return false;
      if (q) {
        const fields = [u.nombresApellidos || u.name || '', u.email || '', u.codigoEstudiantil || '', u.programaNombre || u.programaCodigo || '', u.nickname || ''];
        if (!fields.some((field) => field.toLowerCase().includes(q))) return false;
      }
      if (sedeFilter !== 'ALL' && u.sedeCodigo !== sedeFilter && u.sedeNombre !== sedeFilter) return false;
      return true;
    });
  }, [estudiantes, searchQuery, sedeFilter, enFiltro]);

  // Emails of the period's groups (within the teacher and group filters) that nobody registered with yet.
  const pendientes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return sinRegistrar.filter((email) => (!enFiltro || enFiltro.has(email)) && (!q || email.includes(q)));
  }, [sinRegistrar, enFiltro, searchQuery]);

  const docenteEmails = useMemo(() => new Set(docentes.map((d) => emailKey(d.email))), [docentes]);
  const hayFiltros = Boolean(searchQuery) || sedeFilter !== 'ALL' || docenteFilter !== 'ALL' || grupoFilter !== 'ALL';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } catch (error) {
      console.error('Could not load the students:', error);
      alert('Error al cargar la lista de estudiantes.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Estudiantes' : 'Mis estudiantes'}
        description={
          isAdmin
            ? `Registro y avance en el juego de los estudiantes del periodo ${periodo}, en tiempo real.`
            : `Avance en el juego de los estudiantes de tus grupos en el periodo ${periodo} (solo lectura).`
        }
        actions={
          isAdmin && (
            <>
              <button onClick={handleRefresh} disabled={refreshing || loadingUsers} className={`${SECONDARY_BUTTON} !py-2.5 !px-4`} title="Volver a leer la lista">
                {refreshing ? 'Actualizando…' : 'Recargar'}
              </button>
              <button
                onClick={() => exportUsersToCSV(filteredUsers, docenteEmails)}
                disabled={filteredUsers.length === 0}
                className={PRIMARY_BUTTON}
                title="Descargar la lista filtrada en formato Excel / CSV"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Exportar CSV
              </button>
            </>
          )
        }
      />

      <div className="space-y-4 sm:space-y-6">
        {/* Search and filters */}
        <section className={`${CARD} p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center gap-3`}>
          <div className="relative w-full xl:flex-1 xl:max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-madera-400">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar estudiante, código, correo o programa"
              aria-label="Buscar estudiante"
              className={`${FIELD} w-full pl-11 pr-9`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Borrar la búsqueda"
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-madera-400 hover:text-madera-700 cursor-pointer text-sm"
              >
                ✕
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 xl:flex xl:flex-wrap items-center gap-2.5 xl:ml-auto">
            {isAdmin && (
              <select
                value={docenteFilter}
                onChange={(e) => setFilter({ docente: e.target.value, grupo: 'ALL' })}
                aria-label="Filtrar por docente"
                className={`${FIELD} min-w-0 xl:max-w-[16rem] font-medium cursor-pointer`}
              >
                <option value="ALL">Todos los docentes</option>
                {docentesConGrupos.map((email) => (
                  <option key={email} value={email}>
                    {docenteName(email)}
                  </option>
                ))}
              </select>
            )}

            <select
              value={grupoFilter}
              onChange={(e) => setFilter({ grupo: e.target.value })}
              aria-label="Filtrar por materia y grupo"
              className={`${FIELD} min-w-0 xl:max-w-[18rem] font-medium cursor-pointer`}
            >
              <option value="ALL">{isAdmin && docenteFilter === 'ALL' ? 'Todas las materias' : isAdmin ? 'Todos sus grupos' : 'Todos mis grupos'}</option>
              {gruposDelFiltro.map((g) => (
                <option key={g.id} value={g.id}>
                  {grupoLabel(g)}
                </option>
              ))}
            </select>

            <select value={sedeFilter} onChange={(e) => setSedeFilter(e.target.value)} aria-label="Filtrar por sede" className={`${FIELD} min-w-0 font-medium cursor-pointer`}>
              <option value="ALL">Todas las sedes</option>
              {SEDES.map((s) => (
                <option key={s.codigo} value={s.codigo}>
                  {s.nombre}
                </option>
              ))}
            </select>

            {hayFiltros && (
              <button
                onClick={() => {
                  setParams({}, { replace: true });
                  setSedeFilter('ALL');
                }}
                className="text-sm font-semibold text-madera-600 hover:text-madera-800 underline underline-offset-4 cursor-pointer justify-self-start"
              >
                Quitar filtros
              </button>
            )}
          </div>
        </section>

        {/* Players: cards on phones and tablets, a table on wide screens */}
        <section>
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3 px-1">
            <div className="flex items-center gap-2.5">
              <h2 className="font-serif font-bold text-madera-800 text-lg">Lista</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-papel-300 text-madera-700 text-xs font-bold">
                {filteredUsers.length} {filteredUsers.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
            {loadingUsers && (
              <span className="text-sm text-carmesi flex items-center gap-2 font-medium animate-pulse">
                <span className="w-2.5 h-2.5 rounded-full bg-carmesi" />
                Cargando...
              </span>
            )}
          </div>

          {filteredUsers.length === 0 ? (
            <div className={`${CARD} py-12 px-4 text-center`}>
              <p className="font-serif font-bold text-base text-madera-700">No se encontraron estudiantes</p>
              <p className="text-sm text-madera-400 mt-1">Prueba cambiando los filtros o la búsqueda.</p>
            </div>
          ) : (
            <>
              {/* Cards (under 1536 px: the menu takes 256 px of the screen) */}
              <ul className="2xl:hidden grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredUsers.map((u) => (
                  <li key={u.uid} className={`${CARD} p-3.5 flex flex-col gap-3`}>
                    <div className="flex items-start gap-3">
                      <UserPhoto record={u} />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-madera-800 leading-tight break-words">{u.nombresApellidos || u.name || 'Sin especificar'}</p>
                        <p className="text-xs text-madera-500 break-all mt-0.5">{u.email}</p>
                      </div>
                      {isAdmin && <PlayerMenu record={u} onOpen={() => setSelectedUser(u)} onReset={() => setResetTarget(u)} />}
                    </div>
                    {gruposDe.has(emailKey(u.email)) && <GruposChips grupos={gruposDe.get(emailKey(u.email))!} />}

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <Fact label="Código">{u.codigoEstudiantil ? <span className="font-mono font-semibold">{u.codigoEstudiantil}</span> : <span className="text-carmesi font-medium">Pendiente</span>}</Fact>
                      <Fact label="Sede">{u.sedeNombre || u.sedeCodigo || 'No asignada'}</Fact>
                      <Fact label="Programa" wide>
                        {u.programaNombre || u.programaCodigo || 'Sin programa'}
                      </Fact>
                      <Fact label="Personaje" wide>
                        {u.avatarName ? `${u.nickname || 'Sin alias'} · ${u.avatarName} (${u.gender === 'male' ? 'M' : 'F'})` : <span className="italic text-madera-400">No seleccionado</span>}
                      </Fact>
                    </dl>

                    <div className="space-y-2.5 rounded-xl bg-papel-100 border border-papel-300 p-3">
                      {userMissions(u).map((mission) => (
                        <MissionBar key={mission.title} mission={mission} titled />
                      ))}
                    </div>

                    <UserBonuses record={u} row />

                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <span className="flex items-center gap-2 text-xs text-madera-500">
                        Ley 1581
                        <ConsentChip signed={Boolean(u.acceptedLaw1581)} />
                      </span>
                      <button onClick={() => setSelectedUser(u)} className={`${OPEN_BUTTON} px-5 py-2.5`}>
                        Ver ficha
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Table (1536 px and up). Fixed layout: the columns share the width of the screen, so it never scrolls
                  sideways; the student's code and consent go under their name, the course groups under the programme. */}
              <div className={`${CARD} hidden 2xl:block overflow-hidden`}>
                <table className="w-full table-fixed text-left text-sm text-madera-700 border-collapse">
                  <colgroup>
                    <col className="w-[23%]" />
                    <col className="w-[17%]" />
                    <col className="w-[11%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                    <col className="w-[13%]" />
                    <col className="w-[8.5rem]" />
                  </colgroup>
                  <thead className="bg-papel-200 text-madera-600 font-bold border-b border-papel-300 uppercase tracking-wider text-xs">
                    <tr>
                      <th className="py-3.5 px-3">Estudiante</th>
                      <th className="py-3.5 px-3">Sede y programa</th>
                      <th className="py-3.5 px-3">Personaje</th>
                      <th className="py-3.5 px-3">Misión 1: Pantano</th>
                      <th className="py-3.5 px-3">Misión 2: Bosque</th>
                      <th className="py-3.5 px-3">Misión 3 y cierre</th>
                      <th className="py-3.5 px-3">Bonos</th>
                      <th className="py-3.5 px-3 text-right">Ficha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-papel-300">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-papel-100 transition-colors align-top">
                        <td className="py-3.5 px-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <UserPhoto record={u} />
                            <div className="min-w-0">
                              <p className="font-bold text-madera-800 leading-tight break-words">{u.nombresApellidos || u.name || 'Sin especificar'}</p>
                              <p className="text-xs text-madera-500 truncate mt-0.5" title={u.email}>
                                {u.email}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                {u.codigoEstudiantil ? (
                                  <span className="font-mono px-2 py-0.5 bg-papel-200 text-madera-800 rounded-md font-semibold text-xs" title="Código estudiantil">
                                    {u.codigoEstudiantil}
                                  </span>
                                ) : (
                                  <span className="text-xs text-carmesi bg-carmesi-claro px-2 py-0.5 rounded-md font-medium">Código pendiente</span>
                                )}
                                <span title="Autorización de datos (Ley 1581)">
                                  <ConsentChip signed={Boolean(u.acceptedLaw1581)} />
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-madera-800 text-sm leading-tight">{u.sedeNombre || u.sedeCodigo || 'No asignada'}</p>
                          <p className="text-xs text-madera-500 mt-0.5 break-words" title={u.programaNombre}>
                            {u.programaNombre || u.programaCodigo || 'Sin programa'}
                          </p>
                          {gruposDe.has(emailKey(u.email)) && (
                            <div className="mt-1.5">
                              <GruposChips grupos={gruposDe.get(emailKey(u.email))!} />
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {u.avatarName ? (
                            <div className="min-w-0">
                              <p className="font-bold text-madera-800 text-sm truncate">{u.nickname || 'Sin alias'}</p>
                              <p className="text-xs text-madera-500 mt-0.5 break-words">
                                {u.avatarName} ({u.gender === 'male' ? 'M' : 'F'})
                              </p>
                            </div>
                          ) : (
                            <span className="text-sm text-madera-400 italic">No seleccionado</span>
                          )}
                        </td>
                        {userMissions(u).map((mission) => (
                          <td key={mission.title} className="py-3.5 px-3">
                            <MissionBar mission={mission} />
                          </td>
                        ))}
                        <td className="py-3.5 px-3">
                          <UserBonuses record={u} />
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <span className="inline-flex items-center gap-1">
                            <button onClick={() => setSelectedUser(u)} className={`${OPEN_BUTTON} px-3 py-2 whitespace-nowrap`}>
                              Ver ficha
                            </button>
                            {isAdmin && <PlayerMenu record={u} onOpen={() => setSelectedUser(u)} onReset={() => setResetTarget(u)} />}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {pendientes.length > 0 && (
          <section>
            <div className="flex items-center gap-2.5 mb-2.5 sm:mb-3 px-1">
              <h2 className="font-serif font-bold text-madera-800 text-lg">Asignados sin registrarse</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-papel-300 text-madera-700 text-xs font-bold">{pendientes.length}</span>
            </div>
            <div className={`${CARD} p-3 sm:p-4`}>
              <p className="text-xs text-madera-500 mb-2.5">
                Correos asignados en el periodo {periodo} que todavía no han iniciado sesión ni se han registrado. Aparecerán en la lista apenas lo hagan.
              </p>
              <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {pendientes.map((email) => (
                  <li key={email} className="px-3 py-2 rounded-xl border border-papel-300 bg-papel-100 min-w-0">
                    <p className="text-sm font-semibold text-madera-800 break-all">{email}</p>
                    <p className="text-[11px] text-madera-500 mt-0.5 truncate">
                      {(gruposDe.get(email) ?? []).map((g) => (isAdmin ? `${g.codigo}-${g.grupo} · ${docenteName(g.docente)}` : `${g.codigo}-${g.grupo}`)).join(' · ')}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>

      {/* Player record: a sheet from the bottom on phones, a centred window on wide screens */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-madera-900/70 flex items-end sm:items-center justify-center sm:p-4" onClick={() => setSelectedUser(null)}>
          <div
            className="bg-papel-50 w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border-2 border-madera-600 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Ficha del estudiante"
          >
            <div className="p-4 sm:p-6 border-b border-papel-300 flex items-start justify-between gap-3 bg-papel-200">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <UserPhoto record={selectedUser} large />
                <div className="min-w-0">
                  <h3 className="font-serif font-bold text-madera-800 text-lg sm:text-xl leading-tight break-words">{selectedUser.nombresApellidos || selectedUser.name}</h3>
                  <p className="text-xs sm:text-sm text-madera-500 mt-0.5 break-all">{selectedUser.email}</p>
                  <div className="mt-1.5">
                    <RoleChip role={roleOf(selectedUser)} />
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                aria-label="Cerrar la ficha"
                className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full border-2 border-madera-600 text-madera-600 hover:bg-madera-600 hover:text-papel-100 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-sm text-madera-700">
              <div>
                <h4 className={SECTION_TITLE}>Datos académicos · Universidad del Valle</h4>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-papel-100 p-4 sm:p-5 rounded-2xl border border-papel-300">
                  <Fact label="Código estudiantil">
                    <span className="font-mono font-bold text-base">{selectedUser.codigoEstudiantil || 'No diligenciado'}</span>
                  </Fact>
                  <Fact label="Sede">{selectedUser.sedeNombre || selectedUser.sedeCodigo || 'No especificada'}</Fact>
                  <Fact label="Facultad">{selectedUser.facultadNombre || selectedUser.facultadCodigo || 'No especificada'}</Fact>
                  <Fact label="Programa académico">{selectedUser.programaNombre || selectedUser.programaCodigo || 'No especificado'}</Fact>
                  <Fact label="Periodo de registro">{selectedUser.periodo || PERIODO_BASE}</Fact>
                  <Fact label={`Materias en ${periodo}`} wide>
                    {(gruposDe.get(emailKey(selectedUser.email)) ?? []).length === 0 ? (
                      'Sin asignar'
                    ) : (
                      <ul className="space-y-0.5">
                        {(gruposDe.get(emailKey(selectedUser.email)) ?? []).map((g) => (
                          <li key={g.id}>
                            {grupoLabel(g)}
                            {isAdmin && <span className="font-normal text-madera-500"> · {docenteName(g.docente)}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Fact>
                </dl>
              </div>

              <div>
                <h4 className={SECTION_TITLE}>Personaje en el videojuego</h4>
                <dl className="grid grid-cols-3 gap-3.5 bg-papel-100 p-4 sm:p-5 rounded-2xl border border-papel-300">
                  <Fact label="Alias">{selectedUser.nickname || 'Sin alias'}</Fact>
                  <Fact label="Avatar 3D">{selectedUser.avatarName || 'No seleccionado'}</Fact>
                  <Fact label="Género">{selectedUser.gender === 'male' ? 'Masculino' : selectedUser.gender === 'female' ? 'Femenino' : 'No definido'}</Fact>
                </dl>
              </div>

              <div>
                <h4 className={SECTION_TITLE}>Vidas y derrotas</h4>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 bg-papel-100 p-4 sm:p-5 rounded-2xl border border-papel-300">
                  <Fact label="Estrellas">
                    {selectedUser.progress.estrellas} de {STARS}
                  </Fact>
                  <Fact label="Estrellas extra">{selectedUser.progress.vidasExtra}</Fact>
                  <Fact label="Extra perdidas">{selectedUser.progress.vidasExtraPerdidas}</Fact>
                  <Fact label="Vidas disponibles">{selectedUser.progress.estrellas + selectedUser.progress.vidasExtra}</Fact>
                  <Fact label="Derrotas totales">{countDerrotas(selectedUser.progress)}</Fact>
                  <Fact label="En el pantano">{selectedUser.progress.derrotas.desafio1 ?? 0}</Fact>
                  <Fact label="En el bosque">{selectedUser.progress.derrotas.desafio2 ?? 0}</Fact>
                  <Fact label="En la cumbre">{selectedUser.progress.derrotas.desafio3 ?? 0}</Fact>
                  <Fact label="Segundos bajos">{selectedUser.progress.reinicios.segundoBajo ?? 0}</Fact>
                  <Fact label="Terceros bajos">{selectedUser.progress.reinicios.tercerBajo ?? 0}</Fact>
                  <Fact label="Personajes perdidos" wide>
                    {(selectedUser.lostCharacters ?? []).join(', ') || 'Ninguno'}
                  </Fact>
                </dl>
              </div>

              {/* The three missions, the closing story and the bonuses (live) */}
              {(() => {
                const record = selectedUser;
                const mission = getMissionSummary(record.progress);
                const desafio2 = getDesafio2Summary(record.progress);
                const desafio3 = getDesafio3Summary(record.progress);
                const cierre = getCierreSummary(record.progress);
                const bonos = getBonosSummary(record.progress);
                const date = (iso: string | undefined) => (iso ? new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' }) : 'sin fecha');
                return (
                  <>
                    <MissionSection
                      title="Misión 1: El Pantano de la Tristeza"
                      summary={mission}
                      unlocked
                      note={
                        mission.completed && record.progress?.mision1CompletadaEn
                          ? `Completada el ${date(record.progress.mision1CompletadaEn)}`
                          : record.progressUpdatedAt
                            ? `Última actividad: ${date(record.progressUpdatedAt)}`
                            : 'Todavía no ha jugado.'
                      }
                      locked=""
                    />
                    <MissionSection
                      title="Misión 2: El Bosque de la Oscuridad"
                      summary={desafio2}
                      unlocked={desafio2.unlocked}
                      note={
                        desafio2.completed && record.progress?.mision2CompletadaEn
                          ? `Completada el ${date(record.progress.mision2CompletadaEn)}`
                          : `Herramientas élficas recogidas: ${desafio2.steps.filter((s) => s.id.startsWith('recoger-') && s.done).length} de 3 · Sendero oculto: ${desafio2.steps.find((s) => s.id === 'mapa')?.done ? 'despejado con el mapa' : 'cerrado por el muro de roca'}`
                      }
                      locked="Se habilita al completar la Misión 1 (Pantano de la Tristeza): el elfo espera al pie del gran árbol al otro lado del pantano."
                    />
                    <MissionSection
                      title="Misión 3: Los Túneles de la Cumbre"
                      summary={desafio3}
                      unlocked={desafio3.unlocked}
                      note={desafio3.completed ? `Completada el ${date(record.progress?.mision3CompletadaEn)}` : 'Brújula para el laberinto, muñeca para el espectro y guante para el ogro'}
                      locked="Se habilita al completar la Misión 2 (Bosque de la Oscuridad): Hedrig espera junto a la fogata de su casa, al pie de la cumbre."
                    />
                    <MissionSection
                      title="Relato de cierre: El Santuario y el Cáliz"
                      summary={cierre}
                      unlocked={cierre.unlocked}
                      note={cierre.completed ? `Juego completado el ${date(record.progress?.juegoCompletadoEn)}` : 'La dríada abre el santuario; el cáliz está sobre el altar'}
                      locked="Se habilita al llegar a la Cumbre de la Desesperación (Misión 3 completada)."
                    />
                    <MissionSection title="Bonos: La Estatua y el Hada" summary={bonos} unlocked note={`${bonos.bonos} de ${bonos.totalBonos} bonos obtenidos (opcionales)`} locked="" />
                  </>
                );
              })()}

              <div>
                <h4 className={SECTION_TITLE}>Tratamiento de datos (Ley 1581)</h4>
                <div className="bg-papel-100 p-4 sm:p-5 rounded-2xl border border-papel-300 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-madera-800">{selectedUser.acceptedLaw1581 ? 'Autorización otorgada' : 'Pendiente por autorizar'}</p>
                    <p className="text-xs sm:text-sm text-madera-500 mt-0.5">
                      Fecha:{' '}
                      {selectedUser.acceptedLaw1581Date
                        ? new Date(selectedUser.acceptedLaw1581Date).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : 'Sin registro'}
                    </p>
                  </div>
                  <ConsentChip signed={Boolean(selectedUser.acceptedLaw1581)} />
                </div>
              </div>
            </div>

            <div className="p-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-papel-300 bg-papel-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              {isAdmin && selectedUser.uid !== user.uid && (
                <button
                  onClick={() => setResetTarget(selectedUser)}
                  className="w-full sm:w-auto py-3 sm:py-2.5 px-5 rounded-xl border border-carmesi text-carmesi hover:bg-carmesi-claro text-sm font-semibold transition cursor-pointer"
                >
                  Restablecer niveles
                </button>
              )}
              <button onClick={() => setSelectedUser(null)} className={`${OPEN_BUTTON} w-full sm:w-auto py-3 sm:py-2.5 px-6`}>
                Cerrar ficha
              </button>
            </div>
          </div>
        </div>
      )}
      {isAdmin && resetTarget && <ResetDialog target={resetTarget} onClose={() => setResetTarget(null)} />}
    </>
  );
}

// Sends one student back to the start of the game, after confirming. It is only reached from that student (their ⋮
// menu or their record): there is no reset of a whole list.
function ResetDialog({ target, onClose }: { target: AdminUserRecord; onClose: () => void }) {
  const hasLost = (target.lostCharacters ?? []).length > 0;
  const [restoreCharacters, setRestoreCharacters] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const name = target.nombresApellidos || target.name || target.email;

  const reset = async () => {
    setState('busy');
    try {
      await resetPlayersProgress([target.uid], { restoreCharacters, seenIntro: true });
      setState('done');
    } catch (error) {
      console.error('Could not reset the progress:', error);
      setState('error');
    }
  };

  return (
    <DialogShell
      title="Restablecer niveles"
      onClose={state === 'busy' ? () => undefined : onClose}
      footer={
        state === 'done' ? (
          <button onClick={onClose} className={`${OPEN_BUTTON} py-3 sm:py-2.5 px-6`}>
            Listo
          </button>
        ) : (
          <>
            <button onClick={onClose} disabled={state === 'busy'} className={SECONDARY_BUTTON}>
              Cancelar
            </button>
            <button onClick={reset} disabled={state === 'busy'} className={DANGER_BUTTON}>
              {state === 'busy' ? 'Restableciendo…' : 'Restablecer niveles'}
            </button>
          </>
        )
      }
    >
      {state === 'done' ? (
        <p className="font-semibold text-musgo-700">{name} vuelve al inicio del juego. Si está jugando ahora, su partida se reinicia sola.</p>
      ) : (
        <>
          <div className="flex items-center gap-3 p-3 rounded-2xl border border-papel-300 bg-papel-100">
            <UserPhoto record={target} />
            <div className="min-w-0">
              <p className="font-bold text-madera-800 leading-tight break-words">{name}</p>
              <p className="text-xs text-madera-500 break-all">{target.codigoEstudiantil ? `${target.codigoEstudiantil} · ` : ''}{target.email}</p>
            </div>
          </div>
          <p>Vas a devolver a este estudiante al inicio del juego.</p>
          <ul className="list-disc pl-5 space-y-1 text-xs text-madera-600">
            <li>Se borran las tres misiones, el relato de cierre, los bonos, los objetos recogidos y las derrotas.</li>
            <li>Las estrellas vuelven a {STARS} y las estrellas extra a 0.</li>
            <li>Se conservan el registro, la autorización de la Ley 1581 y el personaje elegido. No vuelve a ver el video ni el tutorial.</li>
          </ul>
          {hasLost && (
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" checked={restoreCharacters} onChange={(e) => setRestoreCharacters(e.target.checked)} className="mt-0.5 w-4 h-4 accent-madera-600" />
              <span>Devolver también los personajes perdidos por un tercer bajo ({(target.lostCharacters ?? []).join(', ')}).</span>
            </label>
          )}
          <p className="text-carmesi font-semibold">Esto no se puede deshacer.</p>
          {state === 'error' && <p className="text-carmesi text-xs">No se pudo restablecer. Revisa la conexión y los permisos de administrador e inténtalo de nuevo.</p>}
        </>
      )}
    </DialogShell>
  );
}
