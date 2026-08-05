import { getFirebaseApp, getFirebaseConfig, loadFirebaseModule } from "./firebase-core.js";

let servicesPromise = null;

async function loadAuthServices() {
  if (!servicesPromise) {
    servicesPromise = Promise.all([getFirebaseApp(), loadFirebaseModule("auth")])
      .then(([app, authModule]) => {
        const auth = authModule.getAuth(app);
        auth.languageCode = "ko";
        return { auth, authModule };
      })
      .catch((error) => {
        servicesPromise = null;
        throw error;
      });
  }

  return servicesPromise;
}

export async function isAuthAvailable() {
  return Boolean(await getFirebaseConfig());
}

export async function observeAuth(onChange) {
  if (!(await isAuthAvailable())) {
    return () => {};
  }

  const { auth, authModule } = await loadAuthServices();
  return authModule.onAuthStateChanged(auth, onChange);
}

export async function signInWithGoogle() {
  const { auth, authModule } = await loadAuthServices();
  await authModule.signInWithPopup(auth, new authModule.GoogleAuthProvider());
}

export async function signOutUser() {
  const { auth, authModule } = await loadAuthServices();
  await authModule.signOut(auth);
}

export async function requestGoogleAccessToken(scopes = []) {
  const { auth, authModule } = await loadAuthServices();
  const provider = new authModule.GoogleAuthProvider();
  for (const scope of scopes) {
    provider.addScope(scope);
  }
  const result = await authModule.signInWithPopup(auth, provider);
  const credential = authModule.GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error("Google 접근 토큰을 받지 못했습니다. 다시 시도해 주세요.");
  }
  return credential.accessToken;
}

export function isPopupClosedError(error) {
  return error?.code === "auth/popup-closed-by-user" || error?.code === "auth/cancelled-popup-request";
}
