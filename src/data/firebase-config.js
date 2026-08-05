// 실제 설정값은 git에서 제외되는 firebase-config.local.js에 둡니다.
// firebase-config.example.js를 복사해 firebase-config.local.js를 만들고 값을 채우세요.
import { importLocalModule } from "./local-module.js";

const REQUIRED_FIELDS = ["apiKey", "authDomain", "projectId", "appId"];

export function isValidFirebaseConfig(config) {
  return REQUIRED_FIELDS.every(
    (field) => typeof config?.[field] === "string" && config[field].length > 0,
  );
}

export async function loadFirebaseConfig() {
  try {
    const module = await importLocalModule("./firebase-config.local.js");
    return isValidFirebaseConfig(module.firebaseConfig) ? module.firebaseConfig : null;
  } catch {
    return null;
  }
}
