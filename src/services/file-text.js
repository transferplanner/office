// 붙인 파일에서 글자를 뽑는다. 브라우저 안에서만 처리하고 서버로 보내지 않는다.
//
// docx는 압축 파일이다. 안에 있는 word/document.xml 하나만 풀어서 본문을 꺼낸다.
// 별도 라이브러리 없이 브라우저의 압축 해제 기능(DecompressionStream)을 쓴다.

import { attachmentKind } from "../domain/company-attachments.js";

const ZIP_LOCAL_HEADER = 0x04034b50;
const ZIP_CENTRAL_HEADER = 0x02014b50;
const ZIP_END_HEADER = 0x06054b50;

// 압축 파일 안에서 이름이 맞는 항목 하나를 찾아 그 자리를 알려준다.
// 앞에서부터 순서대로 훑으면 크기가 뒤에 적히는 문서에서 길을 잃는다.
// 그래서 파일 끝에 있는 목차(중앙 디렉터리)를 먼저 읽는다.
function findEntry(buffer, wantedName) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();

  // 파일 끝에서 목차의 시작 위치를 찾는다.
  let endOffset = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i -= 1) {
    if (view.getUint32(i, true) === ZIP_END_HEADER) { endOffset = i; break; }
  }
  if (endOffset === -1) return null;

  const entryCount = view.getUint16(endOffset + 10, true);
  let offset = view.getUint32(endOffset + 16, true);

  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== ZIP_CENTRAL_HEADER) return null;

    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));

    if (name === wantedName) {
      // 본문 자리는 로컬 머리말 뒤에 있다. 이름과 여분 길이는 여기서 다시 읽는다.
      if (view.getUint32(localOffset, true) !== ZIP_LOCAL_HEADER) return null;
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      return { method, data: bytes.subarray(dataStart, dataStart + compressedSize) };
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).arrayBuffer();
}

// 워드 문서의 본문 XML에서 글자만 남긴다.
function stripWordXml(xml) {
  return xml
    // 문단이 끝나는 자리를 줄바꿈으로 바꾼다.
    .replace(/<\/w:p>/g, "\n")
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function readDocx(file) {
  const buffer = await file.arrayBuffer();
  const entry = findEntry(buffer, "word/document.xml");
  if (!entry) {
    throw new Error("워드 문서에서 본문을 찾지 못했습니다.");
  }

  // 0은 압축 안 함, 8은 deflate.
  const raw = entry.method === 0
    ? entry.data.buffer.slice(entry.data.byteOffset, entry.data.byteOffset + entry.data.byteLength)
    : await inflateRaw(entry.data);

  return stripWordXml(new TextDecoder().decode(raw));
}

export async function extractFileText(file) {
  const kind = attachmentKind(file?.name);
  if (kind === "unsupported") {
    throw new Error("이 형식은 아직 읽지 못합니다. 글자 파일이나 워드 문서를 올려 주세요.");
  }
  if (kind === "docx") return readDocx(file);
  return file.text();
}
