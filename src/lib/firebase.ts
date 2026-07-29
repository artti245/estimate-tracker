import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

// Конфиг Firebase берётся только из переменных окружения (см. .env.example).
// Значения с префиксом VITE_ попадают в клиентский бандл — для Firebase Web API key
// это штатно: он идентифицирует проект, но ничего не авторизует. Защита строится
// на Firebase Auth и проверке роли на сервере, а не на секретности этого ключа.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const missing = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length > 0) {
  throw new Error(
    `Не заданы переменные окружения Firebase: ${missing.join(', ')}. ` +
      'Скопируйте .env.example в .env.local и заполните значения из консоли Firebase.'
  );
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
