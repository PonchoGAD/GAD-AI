// Stubs for Firestore storage. Replace with Firebase Admin SDK if needed.
export async function saveFamilyMemory(userId: string, payload: unknown) {
  // TODO: implement Firestore write: profiles/{userId}/memory
  return { ok: true };
}

export async function readFamilyMemory(userId: string) {
  // TODO: implement Firestore read
  return { ok: true, data: [] as any[] };
}
