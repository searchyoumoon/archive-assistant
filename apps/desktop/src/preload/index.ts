import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopApi", {
  archiveFile: (payload: unknown) => ipcRenderer.invoke("archive:archiveFile", payload),
  loadArchiveRecords: (rule: unknown) => ipcRenderer.invoke("archive:loadRecords", rule),
  openPath: (pathValue: string) => ipcRenderer.invoke("archive:openPath", pathValue),
  selectArchiveDirectory: () => ipcRenderer.invoke("archive:selectDirectory"),
  selectArchiveFile: () => ipcRenderer.invoke("archive:selectFile")
});
