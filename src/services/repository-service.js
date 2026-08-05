import { getFirebaseApp, loadFirebaseModule } from "./firebase-core.js";

const MAX_LISTED_FILES = 100;
const defaultFetch = (...args) => fetch(...args);
const teamFolder = (teamId, subTeamId = null) => (subTeamId
  ? `team-repositories/${teamId}/sub/${subTeamId}`
  : `team-repositories/${teamId}`);

let storagePromise = null;

async function loadStorageServices() {
  if (!storagePromise) {
    storagePromise = Promise.all([getFirebaseApp(), loadFirebaseModule("storage")])
      .then(([app, storageModule]) => ({ storage: storageModule.getStorage(app), storageModule }))
      .catch((error) => {
        storagePromise = null;
        throw error;
      });
  }

  return storagePromise;
}

// 하위 폴더까지 훑는다. 이름에는 저장소 기준 상대 경로가 담긴다.
// 팀 최상단의 sub 폴더는 세부 팀 저장소이므로 건너뛴다.
async function collectItems(storageModule, folderRef, prefix, collected) {
  const { listAll } = storageModule;
  const { items, prefixes } = await listAll(folderRef);

  for (const item of items) {
    if (collected.length >= MAX_LISTED_FILES) return;
    collected.push({ item, relativeName: prefix ? `${prefix}/${item.name}` : item.name });
  }
  for (const child of prefixes) {
    if (collected.length >= MAX_LISTED_FILES) return;
    if (prefix === "" && child.name === "sub") continue;
    await collectItems(storageModule, child, prefix ? `${prefix}/${child.name}` : child.name, collected);
  }
}

export async function listTeamFiles(teamId, subTeamId = null) {
  const { storage, storageModule } = await loadStorageServices();
  const { getDownloadURL, getMetadata, ref } = storageModule;

  const collected = [];
  await collectItems(storageModule, ref(storage, teamFolder(teamId, subTeamId)), "", collected);

  return Promise.all(collected.map(async ({ item, relativeName }) => {
    const [metadata, downloadUrl] = await Promise.all([getMetadata(item), getDownloadURL(item)]);
    return {
      name: relativeName,
      path: item.fullPath,
      size: metadata.size,
      contentType: metadata.contentType ?? "application/octet-stream",
      updatedAt: metadata.updated,
      uploadedBy: metadata.customMetadata?.uploadedBy ?? null,
      downloadUrl,
    };
  }));
}

export async function uploadTeamFile(teamId, subTeamId, file, uploadedBy, relativePath = null) {
  const { storage, storageModule } = await loadStorageServices();
  const { ref, uploadBytes } = storageModule;
  const target = relativePath || file.name;

  await uploadBytes(ref(storage, `${teamFolder(teamId, subTeamId)}/${target}`), file, {
    contentType: file.type || "application/octet-stream",
    customMetadata: uploadedBy ? { uploadedBy } : {},
  });
}

export async function saveTeamLink(teamId, subTeamId, fileName, payload, addedBy) {
  const { storage, storageModule } = await loadStorageServices();
  const { ref, uploadBytes } = storageModule;
  const body = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });

  await uploadBytes(ref(storage, `${teamFolder(teamId, subTeamId)}/${fileName}`), body, {
    contentType: "application/json",
    customMetadata: addedBy ? { uploadedBy: addedBy } : {},
  });
}

export async function deleteTeamFile(path) {
  const { storage, storageModule } = await loadStorageServices();
  await storageModule.deleteObject(storageModule.ref(storage, path));
}

// 요청이 통째로 막히면 브라우저마다 "Load failed", "Failed to fetch"처럼 알맹이 없는 말만 준다.
// 무엇을 해야 하는지 알 수 있게 바꿔서 올린다.
function describeFetchFailure(error) {
  const detail = error instanceof Error ? error.message : "";
  return new Error(
    "저장소 파일을 브라우저가 받지 못했습니다. Firebase Storage의 CORS 설정에 이 앱 주소를 넣어야 합니다."
    + `${detail ? ` (${detail})` : ""}`,
  );
}

export async function fetchFileText(downloadUrl, fetchImpl = defaultFetch) {
  let response;
  try {
    response = await fetchImpl(downloadUrl);
  } catch (error) {
    // 한 번은 놓칠 수 있으니 다시 받아 본다.
    try {
      response = await fetchImpl(downloadUrl);
    } catch (retryError) {
      throw describeFetchFailure(retryError);
    }
  }

  if (!response.ok) {
    if (response.status === 403 || response.status === 401) {
      throw new Error("파일을 읽을 권한이 없습니다. Firebase Storage 보안 규칙을 확인해 주세요.");
    }
    if (response.status === 404) {
      throw new Error("파일이 저장소에 없습니다. 목록을 새로 불러와 주세요.");
    }
    throw new Error(`파일 내용을 불러오지 못했습니다. (HTTP ${response.status})`);
  }
  return response.text();
}
