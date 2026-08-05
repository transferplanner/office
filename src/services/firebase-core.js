import { loadFirebaseConfig } from "../data/firebase-config.js";

const FIREBASE_VERSION = "12.14.0";
const sdkUrl = (name) => `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-${name}.js`;

let configPromise = null;
let appPromise = null;

export function getFirebaseConfig() {
  configPromise ??= loadFirebaseConfig();
  return configPromise;
}

export function loadFirebaseModule(name) {
  return import(sdkUrl(name));
}

export async function getFirebaseApp() {
  const config = await getFirebaseConfig();
  if (!config) {
    throw new Error("Firebase 설정 파일(firebase-config.local.js)이 없습니다.");
  }

  if (!appPromise) {
    appPromise = loadFirebaseModule("app")
      .then(({ initializeApp }) => initializeApp(config))
      .catch((error) => {
        appPromise = null;
        throw error;
      });
  }

  return appPromise;
}
