import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { raceOfAvatar } from '@/data/characters';
import { FACULTADES_SORTED, programasOf, SEDES, SEDES_SORTED } from '@/data/univalle';
import { getBonosSummary } from '@/game/challenges/bonos';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { countDerrotas, getCierreSummary } from '@/game/challenges/relatoCierre/mission';
import { deleteStudent, emailKey, exportUsersToCSV, resetPlayersProgress, updateStudent, type AdminUserRecord } from '@/services/adminService';
import { isNicknameTaken } from '@/services/userService';
import { PERIODO_BASE } from '@/services/periodoService';
import { STARS } from '@/store/progressStore';
import { useAdminData } from '../adminDataContext';
import { DANGER_BUTTON, FIELD, OPEN_BUTTON, PRIMARY_BUTTON, ROW_BUTTON, SECONDARY_BUTTON, SECTION_TITLE, TABLE, TABLE_COUNT, TABLE_TOOLBAR, TABLE_WRAP, TD, TD_ACTIONS, TD_START, TH, TH_START, THEAD, TOOLBAR_FIELD, TR, userMissions } from '../format';
import { ActionMenu, ConsentChip, DialogShell, Fact, GruposChips, MissionBar, MissionSection, PageHeader, RoleChip, SearchInput, TableEmpty, UserBonuses, UserPhoto } from '../ui';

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
  const mine = isAdmin && docenteFilter === user.email.trim().toLowerCase();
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
  const [editTarget, setEditTarget] = useState<AdminUserRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  // The ⋮ menu of a student: their record and correcting their data, then (apart, in red) resetting and deleting.
  const studentActions = (u: AdminUserRecord) => [
    { label: 'Ver ficha', onClick: () => setSelectedUser(u) },
    { label: 'Editar datos', onClick: () => setEditTarget(u) },
    { label: 'Restablecer niveles', onClick: () => setResetTarget(u), danger: true },
    { label: 'Eliminar estudiante', onClick: () => setDeleteTarget(u), danger: true },
  ];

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
  const hayFiltros = Boolean(searchQuery) || sedeFilter !== 'ALL' || (docenteFilter !== 'ALL' && !mine) || grupoFilter !== 'ALL';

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
        title={isAdmin && !mine ? 'Estudiantes' : 'Mis estudiantes'}
        description={
          isAdmin && !mine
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
        {/* The students: one table at every width (columns step aside on narrow screens), with its search and filters on top. */}
        <section className={TABLE_WRAP} aria-label="Estudiantes">
          <div className={TABLE_TOOLBAR}>
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Buscar estudiante, código, correo o programa" label="Buscar estudiante" />
            {isAdmin && !mine && (
              <select
                value={docenteFilter}
                onChange={(e) => setFilter({ docente: e.target.value, grupo: 'ALL' })}
                aria-label="Filtrar por docente"
                className={`${TOOLBAR_FIELD} md:w-52`}
              >
                <option value="ALL">Todos los docentes</option>
                {docentesConGrupos.map((email) => (
                  <option key={email} value={email}>
                    {docenteName(email)}
                  </option>
                ))}
              </select>
            )}
            <select value={grupoFilter} onChange={(e) => setFilter({ grupo: e.target.value })} aria-label="Filtrar por materia y grupo" className={`${TOOLBAR_FIELD} md:w-56`}>
              <option value="ALL">{isAdmin && docenteFilter === 'ALL' ? 'Todas las materias' : 'Todos los grupos'}</option>
              {gruposDelFiltro.map((g) => (
                <option key={g.id} value={g.id}>
                  {grupoLabel(g)}
                </option>
              ))}
            </select>
            <select value={sedeFilter} onChange={(e) => setSedeFilter(e.target.value)} aria-label="Filtrar por sede" className={`${TOOLBAR_FIELD} md:w-44`}>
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
                  setParams(mine ? { docente: docenteFilter } : {}, { replace: true });
                  setSedeFilter('ALL');
                }}
                className="text-xs font-semibold text-madera-600 hover:text-madera-800 underline underline-offset-2 cursor-pointer self-start md:self-auto"
              >
                Quitar filtros
              </button>
            )}
            <p className={TABLE_COUNT}>
              {loadingUsers ? 'Cargando…' : `${filteredUsers.length} ${filteredUsers.length === 1 ? 'estudiante' : 'estudiantes'}`}
            </p>
          </div>

          {filteredUsers.length === 0 ? (
            <TableEmpty title={loadingUsers ? 'Cargando estudiantes…' : 'No se encontraron estudiantes'}>{!loadingUsers && 'Prueba cambiando los filtros o la búsqueda.'}</TableEmpty>
          ) : (
            <table className={TABLE}>
              <colgroup>
                <col />
                <col className="hidden lg:table-column w-[18%]" />
                <col className="hidden 2xl:table-column w-[10%]" />
                <col className="hidden sm:table-column w-[22%] xl:w-[13%]" />
                <col className="hidden xl:table-column w-[12%]" />
                <col className="hidden xl:table-column w-[12%]" />
                <col className="hidden 2xl:table-column w-[11%]" />
                <col className={isAdmin ? 'w-[8.5rem]' : 'w-[6.5rem]'} />
              </colgroup>
              <thead className={THEAD}>
                <tr>
                  <th className={TH_START}>Estudiante</th>
                  <th className={`${TH} hidden lg:table-cell`}>Sede y programa</th>
                  <th className={`${TH} hidden 2xl:table-cell`}>Personaje</th>
                  <th className={`${TH} hidden sm:table-cell`}>Misión 1</th>
                  <th className={`${TH} hidden xl:table-cell`}>Misión 2</th>
                  <th className={`${TH} hidden xl:table-cell`}>Misión 3 y cierre</th>
                  <th className={`${TH} hidden 2xl:table-cell`}>Bonos</th>
                  <th className={TH}>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const misiones = userMissions(u);
                  return (
                    <tr key={u.uid} className={TR}>
                      <td className={TD_START}>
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
                            </div>
                            {/* Without their columns: the groups under the name (and Mission 1 on phones). */}
                            {gruposDe.has(emailKey(u.email)) && (
                              <div className="lg:hidden mt-1.5">
                                <GruposChips grupos={gruposDe.get(emailKey(u.email))!} />
                              </div>
                            )}
                            <div className="sm:hidden mt-2">
                              <MissionBar mission={misiones[0]} titled />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className={`${TD} hidden lg:table-cell`}>
                        <p className="font-bold text-madera-800 text-sm leading-tight">{u.sedeNombre || u.sedeCodigo || 'No asignada'}</p>
                        <p className="text-xs text-madera-500 mt-0.5 break-words" title={u.programaNombre}>
                          {u.programaNombre || u.programaCodigo || 'Sin programa'}
                        </p>
                        {gruposDe.has(emailKey(u.email)) && (
                          <div className="mt-1.5">
                            <GruposChips grupos={gruposDe.get(emailKey(u.email))!} center />
                          </div>
                        )}
                      </td>
                      <td className={`${TD} hidden 2xl:table-cell`}>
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
                      <td className={`${TD} hidden sm:table-cell`}>
                        <MissionBar mission={misiones[0]} />
                      </td>
                      <td className={`${TD} hidden xl:table-cell`}>
                        <MissionBar mission={misiones[1]} />
                      </td>
                      <td className={`${TD} hidden xl:table-cell`}>
                        <MissionBar mission={misiones[2]} />
                      </td>
                      <td className={`${TD} hidden 2xl:table-cell`}>
                        <UserBonuses record={u} />
                      </td>
                      <td className={TD_ACTIONS}>
                        <span className="flex items-center justify-end gap-1">
                          <button onClick={() => setSelectedUser(u)} className={ROW_BUTTON}>
                            Ver ficha
                          </button>
                          {isAdmin && <ActionMenu label={`Opciones de ${u.nombresApellidos || u.name || u.email}`} actions={studentActions(u)} />}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {pendientes.length > 0 && (
          <section className={TABLE_WRAP} aria-label="Asignados sin registrarse">
            <div className={TABLE_TOOLBAR}>
              <div>
                <h2 className="font-serif font-bold text-madera-800 text-base">Asignados sin registrarse</h2>
                <p className="text-xs text-madera-500">Correos de los grupos del periodo {periodo} que aún no ingresan al juego. Aparecen en la lista de arriba apenas se registran.</p>
              </div>
              <p className={TABLE_COUNT}>
                {pendientes.length} {pendientes.length === 1 ? 'correo' : 'correos'}
              </p>
            </div>
            <table className={TABLE}>
              <colgroup>
                <col />
                <col className="hidden sm:table-column w-[40%]" />
                {isAdmin && <col className="hidden lg:table-column w-[28%]" />}
              </colgroup>
              <thead className={THEAD}>
                <tr>
                  <th className={TH_START}>Correo</th>
                  <th className={`${TH} hidden sm:table-cell`}>Materias</th>
                  {isAdmin && <th className={`${TH} hidden lg:table-cell`}>Docente</th>}
                </tr>
              </thead>
              <tbody>
                {pendientes.map((email) => {
                  const suyos = gruposDe.get(email) ?? [];
                  return (
                    <tr key={email} className={TR}>
                      <td className={`${TD_START} font-semibold text-madera-800 break-all`}>
                        {email}
                        <span className="sm:hidden block mt-1">
                          <GruposChips grupos={suyos} />
                        </span>
                      </td>
                      <td className={`${TD} hidden sm:table-cell`}>
                        <GruposChips grupos={suyos} center />
                      </td>
                      {isAdmin && (
                        <td className={`${TD} hidden lg:table-cell text-xs text-madera-600`}>
                          {[...new Set(suyos.map((g) => (g.docente ? docenteName(g.docente) : 'Sin docente')))].join(', ')}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
                  {raceOfAvatar(selectedUser.avatarName) && (
                    <Fact label="Raza y cualidades" wide>
                      {raceOfAvatar(selectedUser.avatarName)!.name}
                      <span className="font-normal text-madera-500"> · {raceOfAvatar(selectedUser.avatarName)!.traits.join(', ')}</span>
                    </Fact>
                  )}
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
                <>
                <button
                  onClick={() => setEditTarget(selectedUser)}
                  className="w-full sm:w-auto py-3 sm:py-2.5 px-5 rounded-xl border border-madera-400 text-madera-700 hover:bg-papel-300 text-sm font-semibold transition cursor-pointer"
                >
                  Editar datos
                </button>
                <button
                  onClick={() => setResetTarget(selectedUser)}
                  className="w-full sm:w-auto py-3 sm:py-2.5 px-5 rounded-xl border border-carmesi text-carmesi hover:bg-carmesi-claro text-sm font-semibold transition cursor-pointer"
                >
                  Restablecer niveles
                </button>
                </>
              )}
              <button onClick={() => setSelectedUser(null)} className={`${OPEN_BUTTON} w-full sm:w-auto py-3 sm:py-2.5 px-6`}>
                Cerrar ficha
              </button>
            </div>
          </div>
        </div>
      )}
      {isAdmin && resetTarget && <ResetDialog target={resetTarget} onClose={() => setResetTarget(null)} />}
      {isAdmin && editTarget && <EditStudentDialog key={editTarget.uid} target={editTarget} onClose={() => setEditTarget(null)} />}
      {isAdmin && deleteTarget && (
        <DeleteStudentDialog
          target={deleteTarget}
          onClose={() => {
            if (selectedUserId === deleteTarget.uid) setSelectedUserId(null);
            setDeleteTarget(null);
          }}
        />
      )}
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

// Corrects a student's registration: name, student code, sede, faculty, programme and alias. The email is their
// Google account and cannot change here.
function EditStudentDialog({ target, onClose }: { target: AdminUserRecord; onClose: () => void }) {
  const [nombre, setNombre] = useState(target.nombresApellidos || target.name || '');
  const [digitos, setDigitos] = useState((target.codigoEstudiantil ?? '').replace(/^20/, ''));
  const [sede, setSede] = useState(target.sedeCodigo ?? '');
  const [facultad, setFacultad] = useState(target.facultadCodigo ?? '');
  const [programa, setPrograma] = useState(target.programaCodigo ?? '');
  const [alias, setAlias] = useState(target.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const programas = useMemo(() => (sede && facultad ? programasOf(sede, facultad) : []), [sede, facultad]);

  const guardar = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!nombre.trim()) return setError('Escribe los nombres y apellidos.');
    if (!/^\d{7}$/.test(digitos)) return setError('El código estudiantil son 20 y 7 dígitos más (9 en total).');
    const sedeObj = SEDES_SORTED.find((s) => s.codigo === sede);
    const facObj = FACULTADES_SORTED.find((f) => f.codigo === facultad);
    const progObj = programas.find((p) => p.codigo === programa);
    if (!sedeObj || !facObj || !progObj) return setError('Elige la sede, la facultad y el programa académico.');
    const nuevoAlias = alias.trim();
    setBusy(true);
    setError(null);
    try {
      if (nuevoAlias && nuevoAlias !== (target.nickname ?? '') && (await isNicknameTaken(target.uid, nuevoAlias))) {
        setError(`El alias «${nuevoAlias}» ya lo usa otro jugador.`);
        setBusy(false);
        return;
      }
      await updateStudent(target.uid, {
        nombresApellidos: nombre,
        codigoEstudiantil: `20${digitos}`,
        sedeCodigo: sedeObj.codigo,
        sedeNombre: sedeObj.nombre,
        facultadCodigo: facObj.codigo,
        facultadNombre: facObj.nombre,
        programaCodigo: progObj.codigo,
        programaNombre: progObj.nombre,
        ...(nuevoAlias ? { nickname: nuevoAlias } : {}),
      });
      onClose();
    } catch (err) {
      console.error('Could not update the student:', err);
      setError('No se pudieron guardar los cambios. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  const label = 'block text-xs font-semibold text-madera-600 mb-1';
  return (
    <DialogShell
      title="Editar estudiante"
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
      <form onSubmit={(event) => void guardar(event)} className="space-y-3">
        <p className="text-xs text-madera-500">
          Correo: <strong className="text-madera-700 break-all">{target.email}</strong> (es su cuenta de Google y no se cambia aquí). Su progreso no cambia.
        </p>
        <label className="block">
          <span className={label}>Nombres y apellidos</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={`${FIELD} w-full`} autoComplete="off" autoFocus />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className={label}>Código estudiantil</span>
            <span className={`${FIELD} flex items-center gap-0.5 py-0 pr-1`}>
              <span className="font-mono text-madera-500">20</span>
              <input
                value={digitos}
                onChange={(e) => setDigitos(e.target.value.replace(/\D/g, '').slice(0, 7))}
                inputMode="numeric"
                maxLength={7}
                aria-label="Siete dígitos del código estudiantil"
                className="flex-1 min-w-0 py-3 bg-transparent font-mono focus:outline-none"
                autoComplete="off"
              />
            </span>
          </label>
          <label className="block">
            <span className={label}>Alias en el juego</span>
            <input value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={24} className={`${FIELD} w-full`} autoComplete="off" />
          </label>
        </div>
        <label className="block">
          <span className={label}>Sede</span>
          <select
            value={sede}
            onChange={(e) => {
              setSede(e.target.value);
              setPrograma('');
            }}
            className={`${FIELD} w-full cursor-pointer`}
          >
            <option value="">Elige una sede…</option>
            {SEDES_SORTED.map((s) => (
              <option key={s.codigo} value={s.codigo}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>Facultad</span>
          <select
            value={facultad}
            onChange={(e) => {
              setFacultad(e.target.value);
              setPrograma('');
            }}
            className={`${FIELD} w-full cursor-pointer`}
          >
            <option value="">Elige una facultad…</option>
            {FACULTADES_SORTED.map((f) => (
              <option key={f.codigo} value={f.codigo}>
                {f.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>Programa académico</span>
          <select value={programa} onChange={(e) => setPrograma(e.target.value)} disabled={programas.length === 0} className={`${FIELD} w-full cursor-pointer disabled:opacity-60`}>
            <option value="">{programas.length ? 'Elige un programa…' : 'Primero elige sede y facultad'}</option>
            {programas.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      {error && (
        <p role="alert" className="text-xs text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}

// The word typed to confirm deleting a student.
const CONFIRM_DELETE = 'ELIMINAR';

// Deletes one student's profile, after typing ELIMINAR: it cannot be undone.
function DeleteStudentDialog({ target, onClose }: { target: AdminUserRecord; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = target.nombresApellidos || target.name || target.email;

  const eliminar = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteStudent(target.uid);
      onClose();
    } catch (err) {
      console.error('Could not delete the student:', err);
      setError('No se pudo eliminar. Revisa la conexión y los permisos de administrador.');
      setBusy(false);
    }
  };

  return (
    <DialogShell
      title="Eliminar estudiante"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button onClick={onClose} disabled={busy} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button onClick={() => void eliminar()} disabled={busy || typed.trim().toUpperCase() !== CONFIRM_DELETE} className={DANGER_BUTTON}>
            {busy ? 'Eliminando…' : 'Eliminar estudiante'}
          </button>
        </>
      }
    >
      <div className="flex items-center gap-3 p-3 rounded-2xl border border-papel-300 bg-papel-100">
        <UserPhoto record={target} />
        <div className="min-w-0">
          <p className="font-bold text-madera-800 leading-tight break-words">{name}</p>
          <p className="text-xs text-madera-500 break-all">
            {target.codigoEstudiantil ? `${target.codigoEstudiantil} · ` : ''}
            {target.email}
          </p>
        </div>
      </div>
      <ul className="list-disc pl-5 space-y-1 text-xs text-madera-600">
        <li>Se borran su registro, la autorización de la Ley 1581, su personaje y todo su progreso en el juego.</li>
        <li>Su cuenta de Google no se toca: si vuelve a ingresar, empieza desde el registro.</li>
        <li>Su correo sigue en los grupos donde estaba asignado y aparece como «sin registrar».</li>
      </ul>
      <label className="block">
        <span className="block text-xs font-semibold text-madera-600 mb-1">
          Escribe <strong className="font-mono">{CONFIRM_DELETE}</strong> para confirmar
        </span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} className={`${FIELD} w-full font-mono`} autoComplete="off" autoFocus />
      </label>
      <p className="text-carmesi font-semibold">Esto no se puede deshacer.</p>
      {error && (
        <p role="alert" className="text-xs text-carmesi">
          {error}
        </p>
      )}
    </DialogShell>
  );
}
