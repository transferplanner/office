// 실제 값은 git에서 제외되는 integrations-config.local.js에 둡니다.
// integrations-config.example.js를 복사해 integrations-config.local.js를 만들고 값을 채우세요.
import { importLocalModule } from "./local-module.js";

export function isValidCanvaConfig(config) {
  return typeof config?.clientId === "string" && config.clientId.length > 0;
}

export async function loadIntegrationsConfig() {
  try {
    const module = await importLocalModule("./integrations-config.local.js");
    const canva = isValidCanvaConfig(module.canvaConfig)
      ? {
        clientId: module.canvaConfig.clientId,
        clientSecret: module.canvaConfig.clientSecret ?? "",
      }
      : null;
    return { canva };
  } catch {
    return { canva: null };
  }
}
