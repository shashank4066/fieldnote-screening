let database;

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("fieldnote-screening", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("projects", { keyPath: "id" });
      const files = request.result.createObjectStore("files", { keyPath: "id" });
      files.createIndex("projectId", "projectId");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}

async function transaction(stores, mode, run) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    tx.onabort = () => reject(tx.error ?? new Error("The storage operation was cancelled."));
    let result;
    try { result = run(tx); }
    catch (error) { tx.abort(); reject(error); }
    tx.oncomplete = () => resolve(result?.result);
  });
}

export const getProjects = () => transaction(["projects"], "readonly", tx => tx.objectStore("projects").getAll());
export const getProject = (id) => transaction(["projects"], "readonly", tx => tx.objectStore("projects").get(id));
export const getFile = (id) => transaction(["files"], "readonly", tx => tx.objectStore("files").get(id));
export const getFiles = (projectId) => transaction(["files"], "readonly", tx => tx.objectStore("files").index("projectId").getAll(projectId));

export function saveProject(project, newFiles = [], removedIds = []) {
  return transaction(["projects", "files"], "readwrite", tx => {
    tx.objectStore("projects").put(project);
    const files = tx.objectStore("files");
    removedIds.forEach(id => files.delete(id));
    newFiles.forEach(file => files.put({ ...file, projectId: project.id }));
  });
}

export function deleteProject(projectId) {
  return transaction(["projects", "files"], "readwrite", tx => {
    tx.objectStore("projects").delete(projectId);
    const cursor = tx.objectStore("files").index("projectId").openCursor(projectId);
    cursor.onsuccess = () => {
      if (cursor.result) {
        cursor.result.delete();
        cursor.result.continue();
      }
    };
  });
}
