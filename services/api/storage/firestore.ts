import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { getAuth, Auth } from "firebase-admin/auth";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID;
const CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL;
// В .env ключ хранится с \n — превращаем их в реальные переносы:
const PRIVATE_KEY = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

if (!PROJECT_ID || !CLIENT_EMAIL || !PRIVATE_KEY) {
  // Не падаем, но дадим подсказку в лог
  console.warn(
    "[firebase] Missing env vars. Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY"
  );
}

const app =
  getApps()[0] ||
  initializeApp({
    credential: cert({
      projectId: PROJECT_ID,
      clientEmail: CLIENT_EMAIL,
      privateKey: PRIVATE_KEY,
    }),
  });

export const db: Firestore = getFirestore(app);
export const auth: Auth = getAuth(app);

// === Примеры функций ===
export async function saveFamilyMemory(userId: string, payload: unknown) {
  const col = db.collection("profiles").doc(userId).collection("memory");
  const doc = await col.add({ payload, ts: Date.now() });
  return { ok: true, id: doc.id };
}

export async function readFamilyMemory(userId: string) {
  const snap = await db
    .collection("profiles")
    .doc(userId)
    .collection("memory")
    .orderBy("ts", "desc")
    .limit(20)
    .get();
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return { ok: true, data };
}
