import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyD3RKOfvUyfnhoisnmaxlJF2EFEVByyZsE',
  authDomain: 'video-builder-hub.firebaseapp.com',
  projectId: 'video-builder-hub',
  storageBucket: 'video-builder-hub.firebasestorage.app',
  messagingSenderId: '1021836183219',
  appId: '1:1021836183219:web:26ef10757e1edcc38512c6',
  measurementId: 'G-P823NKV86D',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, type User };
