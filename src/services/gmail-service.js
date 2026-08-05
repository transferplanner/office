const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

const defaultFetch = (...args) => fetch(...args);

export async function sendGmailMessage(accessToken, raw, fetchImpl = defaultFetch) {
  let response;
  try {
    response = await fetchImpl(GMAIL_SEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    });
  } catch {
    throw new Error("네트워크 요청에 실패했습니다. 연결 상태를 확인해 주세요.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Gmail 전송 권한이 없습니다. 팝업에서 메일 보내기 권한을 허용해 주세요.");
    }
    throw new Error(`메일 전송에 실패했습니다. (HTTP ${response.status})`);
  }
  return response.json();
}
