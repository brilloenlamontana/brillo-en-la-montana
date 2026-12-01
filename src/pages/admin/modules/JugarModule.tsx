import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { playAsStudent } from '@/app/onboarding';
import { getMissionSummary } from '@/game/challenges/desafio1/mission';
import { getDesafio2Summary } from '@/game/challenges/desafio2/mission';
import { getDesafio3Summary } from '@/game/challenges/desafio3/mission';
import { forgetHeardNarrations } from '@/game/hud/heardNarrations';
import { resetOwnProgress, type AdminUserRecord } from '@/services/adminService';
import { STARS, useProgressStore } from '@/store/progressStore';
import { useAdminData } from '../adminDataContext';
import { CARD, DANGER_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION_TITLE } from '../format';
import { DialogShell, EmptyState, PageHeader } from '../ui';

// Where the administrator's own game stands, in one line.
function ownGameSummary(progress: AdminUserRecord['progress']): { started: boolean; where: string } {
  const mission = getMissionSummary(progress);
  const started = mission.done > 0 || progress.introVista || progress.mision1Completada;
  if (progress.juegoCompletado) return { started, where: 'Juego completado (cáliz recuperado)' };
  if (progress.mision3Completada) return { started, where: 'Relato de cierre: la Cumbre y el Santuario' };
  if (progress.mision2Completada) return { started, where: `Misión 3 · Túneles (${getDesafio3Summary(progress).percent}%)` };
  if (progress.mision1Completada) return { started, where: `Misión 2 · Bosque (${getDesafio2Summary(progress).percent}%)` };
  return { started, where: `Misión 1 · Pantano (${mission.percent}%)` };
}

// What «Jugar desde cero» erases, listed so the administrator knows before confirming.
const ERASED = [
  'El video introductorio y el tutorial de controles',
  'Las tres misiones y el relato de cierre',
  'Los dos bonos y sus estrellas extra',
  `Las estrellas (vuelves a tener ${STARS}) y los objetos de la mochila`,
];

// The administrator plays as a student with their own game: going on where they left it or starting over.
export default function JugarModule() {
  const { isAdmin } = useAdminData();
  const navigate = useNavigate();
  const progress = useProgressStore((state) => state.progress);
  const { started, where } = ownGameSummary(progress);
  const stars = progress.estrellas + progress.vidasExtra;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Playing as a student lasts the rest of the visit (registration and character, like any student).
  const play = useCallback(() => {
    playAsStudent();
    navigate('/mundo');
  }, [navigate]);

  const fromScratch = async () => {
    setBusy(true);
    setError(null);
    try {
      await resetOwnProgress();
      forgetHeardNarrations();
      play();
    } catch (err) {
      console.error('Could not start the game over:', err);
      setError('No se pudo reiniciar tu partida. Revisa la conexión e inténtalo de nuevo.');
      setBusy(false);
    }
  };

  // The dialog cannot be closed halfway through the reset.
  const closeConfirm = useCallback(() => {
    if (busy) return;
    setConfirming(false);
    setError(null);
  }, [busy]);

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Jugar" />
        <EmptyState title="Solo para administradores">Esta sección es para que un administrador juegue con su propia partida.</EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Jugar" description="Entra al mundo como un estudiante más, con tu propia partida. Los estudiantes no se ven afectados." />

      <div className="grid gap-4 lg:grid-cols-2 max-w-4xl">
        <section className={`${CARD} p-4 sm:p-5 flex flex-col ring-1 ring-inset ring-musgo-500/50`} aria-labelledby="jugar-continuar">
          <h2 id="jugar-continuar" className={SECTION_TITLE}>
            {started ? 'Continuar partida' : 'Empezar a jugar'}
          </h2>
          {started ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-madera-500">Vas en</dt>
              <dd className="font-semibold text-madera-800 min-w-0 break-words">{where}</dd>
              <dt className="text-madera-500">Estrellas</dt>
              <dd className="font-semibold text-madera-800">
                <span aria-hidden="true" className="text-oro-600 mr-1">
                  {'★'.repeat(Math.max(0, stars))}
                </span>
                {stars}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-madera-600">Aún no has jugado: empiezas con el video introductorio en la puerta de Villa de Boj.</p>
          )}
          <div className="mt-auto pt-5 flex">
            <button type="button" onClick={play} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
              {started ? 'Continuar partida' : 'Empezar a jugar'}
            </button>
          </div>
        </section>

        <section className={`${CARD} p-4 sm:p-5 flex flex-col`} aria-labelledby="jugar-cero">
          <h2 id="jugar-cero" className={SECTION_TITLE}>
            Jugar desde cero
          </h2>
          <p className="text-sm text-madera-600">
            Borra tu avance y empieza la historia desde el video introductorio. Tu registro y tu personaje se conservan; los estudiantes no se ven afectados.
          </p>
          {!started && <p className="text-xs text-madera-400 mt-2">Disponible cuando hayas empezado tu partida.</p>}
          <div className="mt-auto pt-5 flex">
            <button type="button" onClick={() => setConfirming(true)} disabled={!started} className={`${SECONDARY_BUTTON} w-full sm:w-auto disabled:cursor-not-allowed`}>
              Jugar desde cero
            </button>
          </div>
        </section>
      </div>

      {confirming && (
        <DialogShell
          title="¿Jugar desde cero?"
          onClose={closeConfirm}
          footer={
            <>
              <button type="button" onClick={closeConfirm} disabled={busy} className={SECONDARY_BUTTON}>
                Volver
              </button>
              <button type="button" onClick={fromScratch} disabled={busy} className={DANGER_BUTTON}>
                {busy ? 'Reiniciando…' : 'Sí, empezar desde cero'}
              </button>
            </>
          }
        >
          <p>Tu partida empezará desde el principio. Se borra:</p>
          <ul className="list-disc pl-5 space-y-1">
            {ERASED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>Tu registro y tu personaje se conservan. Los estudiantes no se ven afectados.</p>
          <p className="text-carmesi font-semibold">Esto no se puede deshacer.</p>
          {error && (
            <p role="alert" className="text-carmesi text-xs font-semibold">
              {error}
            </p>
          )}
        </DialogShell>
      )}
    </>
  );
}
