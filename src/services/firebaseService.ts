import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { LanguageCode } from '../types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline or unreachable; local scheme cache remains active.');
    }
  }
}

void testConnection();

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User | null> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export interface PersistedPreferences {
  language: LanguageCode;
  speakSlowly: boolean;
  theme: 'light' | 'dark';
}

const VALID_LANGUAGES = new Set<string>(Object.values(LanguageCode));

export async function loadUserPreferences(uid: string): Promise<PersistedPreferences | null> {
  const path = `users/${uid}/preferences/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'settings'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      language: VALID_LANGUAGES.has(data.language) ? (data.language as LanguageCode) : LanguageCode.TA,
      speakSlowly: Boolean(data.speakSlowly),
      theme: data.theme === 'dark' ? 'dark' : 'light',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: PersistedPreferences
): Promise<void> {
  const path = `users/${uid}/preferences/settings`;
  const safeLanguage = VALID_LANGUAGES.has(prefs.language) ? prefs.language : LanguageCode.TA;
  const safeTheme = prefs.theme === 'dark' ? 'dark' : 'light';
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'settings'), {
      userId: uid,
      language: safeLanguage,
      speakSlowly: Boolean(prefs.speakSlowly),
      theme: safeTheme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSavedSchemeIds(uid: string): Promise<string[]> {
  const path = `users/${uid}/bookmarks`;
  try {
    const q = query(collection(db, 'users', uid, 'bookmarks'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().schemeId ?? d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSchemeBookmark(
  uid: string,
  schemeId: string,
  category: string
): Promise<void> {
  const cleanId = schemeId.trim().slice(0, 16);
  const cleanCategory = category.trim().slice(0, 64);
  if (!/^[A-Z][0-9]{1,3}$/.test(cleanId)) return;
  const path = `users/${uid}/bookmarks/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'bookmarks', cleanId), {
      userId: uid,
      schemeId: cleanId,
      category: cleanCategory,
      savedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeSchemeBookmark(uid: string, schemeId: string): Promise<void> {
  const cleanId = schemeId.trim().slice(0, 16);
  const path = `users/${uid}/bookmarks/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
