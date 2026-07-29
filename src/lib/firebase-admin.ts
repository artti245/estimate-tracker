import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID;

if (!projectId) {
  throw new Error('FIREBASE_PROJECT_ID must be set in environment variables.');
}

if (!getApps().length) {
  // Сервисные учётные данные подтягиваются из GOOGLE_APPLICATION_CREDENTIALS
  // либо из метаданных среды исполнения (Cloud Run / GCE).
  initializeApp({ projectId });
}

export const adminAuth = getAuth();
