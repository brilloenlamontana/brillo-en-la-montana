import { deleteField, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { isDevUser, useAuthStore } from '@/store/authStore';
import { useProgressStore, type GameProgress } from '@/store/progressStore';
import { db } from './firebase';

// Saves game progress: the store changes at once and Firestore (users/{uid}.progress) is written in the background, so
// the game never waits on the network. progressUpdatedAt lets the admin dashboard show each player's last activity.
export async function saveProgress(changes: Partial<GameProgress>) {
  useProgressStore.getState().setProgress(changes);

  const uid = useAuthStore.getState().user?.uid;
  if (!uid) {
    console.warn('saveProgress: no signed-in user yet', changes);
    return;
  }
  if (isDevUser(uid)) return;

  const userRef = doc(db, 'users', uid);
  const progressUpdatedAt = new Date().toISOString();
  // Dot notation updates only these fields inside the progress map; an undefined value removes the field (Firestore
  // rejects undefined).
  const fields = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`progress.${key}`, value === undefined ? deleteField() : value]));
  const defined = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
  try {
    await updateDoc(userRef, { ...fields, progressUpdatedAt });
  } catch {
    // The document may not exist yet: create it.
    try {
      await setDoc(userRef, { progress: defined, progressUpdatedAt }, { merge: true });
    } catch (error) {
      console.error('Could not save the progress:', error);
    }
  }
}

// An administrator may reset this player's progress from the dashboard (adminService.resetPlayersProgress), which
// stamps progressResetAt. While the session lasts this follows the player's own profile and, when that stamp changes,
// hands over the new progress. Returns the unsubscribe.
export function watchProgressReset(uid: string, onReset: (progress: Partial<GameProgress> | undefined) => void): () => void {
  if (isDevUser(uid)) return () => undefined;
  let seen: string | undefined | null = null;
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      // Own writes not yet on the server would be read twice: only what the server has counts.
      if (snapshot.metadata.hasPendingWrites) return;
      const data = snapshot.data();
      const resetAt: string | undefined = data?.progressResetAt;
      if (seen === null) {
        seen = resetAt;
        return;
      }
      if (resetAt === seen) return;
      seen = resetAt;
      onReset(data?.progress);
    },
    (error) => console.error('Could not follow the player profile:', error),
  );
}
