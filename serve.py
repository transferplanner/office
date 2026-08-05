#!/usr/bin/env python3
"""캐시를 남기지 않는 개발용 정적 서버. 코드 수정이 새로고침만으로 반영됩니다."""
import http.server

CONDITIONAL_HEADERS = ("If-Modified-Since", "If-None-Match")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        # OAuth 리디렉션 경로에는 파일이 없다. 앱 화면을 그대로 돌려준다.
        if self.path.split("?")[0].rstrip("/") == "/callback":
            self.path = "/index.html"
        # 조건부 요청 헤더를 지워 304(변경 없음) 대신 항상 새 파일을 보낸다.
        for header in CONDITIONAL_HEADERS:
            while header in self.headers:
                del self.headers[header]
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    http.server.test(HandlerClass=NoCacheHandler, port=4173)
