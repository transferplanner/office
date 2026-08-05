// 브라우저는 모듈 불러오기에 한 번 실패하면 그 결과를 붙들고 재시도하지 않는다.
// 개발 서버가 요청 하나를 놓치면 새로고침 전까지 설정이 영영 안 읽히므로, 주소를 바꿔 다시 받는다.
const RETRY_COUNT = 2;

export async function importLocalModule(url) {
  try {
    return await import(/* @vite-ignore */ url);
  } catch (firstError) {
    for (let attempt = 1; attempt <= RETRY_COUNT; attempt += 1) {
      try {
        return await import(/* @vite-ignore */ `${url}?retry=${attempt}-${Date.now()}`);
      } catch {
        // 다음 시도로 넘어간다.
      }
    }
    throw firstError;
  }
}
