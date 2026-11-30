import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export type Identity = { uid: string; email: string | null; emailVerified: boolean; name: string | null };
export type VerifyToken = (token: string) => Promise<Identity>;

export function firebaseAuth() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('FIREBASE_PROJECT_ID is required');
  if (process.env.NODE_ENV === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Firebase Auth Emulator cannot be used in production');
  }
  const auth = getAuth(initializeApp({ projectId }));
  const verify: VerifyToken = async token => {
    const claims = await auth.verifyIdToken(token);
    return { uid: claims.uid, email: claims.email ?? null, emailVerified: claims.email_verified === true, name: typeof claims.name === 'string' ? claims.name : null };
  };
  return { auth, verify };
}
