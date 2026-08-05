export function toAuthUser(firebaseUser) {
  if (!firebaseUser) {
    return null;
  }

  return {
    uid: firebaseUser.uid,
    name: firebaseUser.displayName ?? firebaseUser.email ?? "이름 없음",
    email: firebaseUser.email ?? null,
    photoUrl: firebaseUser.photoURL ?? null,
  };
}
