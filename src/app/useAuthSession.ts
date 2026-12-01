import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/services/firebase';
import { syncStaffName, withStaffRole } from '@/services/adminService';
import { watchProgressReset } from '@/services/progressService';
import { basicProfile, fetchProfile } from '@/services/userService';
import { useAuthStore } from '@/store/authStore';
import { useProgressStore } from '@/store/progressStore';

// The one place that follows the Firebase session: on sign-in it loads the profile and the saved progress into the
// stores (and settles whether the account is an administrator or a teacher); on sign-out it clears them. Pages only
// call signInWithGoogle / signOutUser and react to the store.
export function useAuthSession() {
  useEffect(() => {
    // Dev-only sandbox session (?dev=<preset>): skips Firebase Auth and Firestore completely (see devSession.ts).
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('dev')) {
      void import('./devSession').then(({ applyDevSession }) => applyDevSession());
      return;
    }

    // While signed in, an administrator's reset of this player's progress reaches the open game: the new progress is
    // loaded and, inside the world, the page reloads so the story starts over from the gate of Villa de Boj.
    let stopWatching: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      stopWatching?.();
      stopWatching = undefined;
      const { setSession } = useAuthStore.getState();
      const { loadProgress, resetProgress } = useProgressStore.getState();
      if (!firebaseUser) {
        resetProgress();
        setSession(null);
        return;
      }
      try {
        const { user, progress } = await fetchProfile(firebaseUser);
        loadProgress(progress);
        const withRole = await withStaffRole(user);
        setSession(withRole);
        // A teacher or administrator created by email gets the real name of their account.
        syncStaffName(withRole).catch((error) => console.error('Could not update the staff name:', error));
      } catch (error) {
        console.error('Could not read the player profile:', error);
        resetProgress();
        setSession(await withStaffRole(basicProfile(firebaseUser)));
      }
      if (auth.currentUser?.uid !== firebaseUser.uid) return;
      stopWatching = watchProgressReset(firebaseUser.uid, (progress) => {
        useProgressStore.getState().loadProgress(progress);
        if (window.location.pathname === '/mundo') window.location.reload();
      });
    });
    return () => {
      stopWatching?.();
      stopAuth();
    };
  }, []);
}
