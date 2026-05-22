import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopApi", {
  archiveFile: (payload: unknown) => ipcRenderer.invoke("archive:archiveFile", payload),
  checkArchivePreflight: (payload: unknown) => ipcRenderer.invoke("archive:preflight", payload),
  loadArchiveConfig: () => ipcRenderer.invoke("config:loadArchiveConfig"),
  loadArchiveRecords: (rule: unknown) => ipcRenderer.invoke("archive:loadRecords", rule),
  openPath: (pathValue: string) => ipcRenderer.invoke("archive:openPath", pathValue),
  saveArchiveConfig: (config: unknown) => ipcRenderer.invoke("config:saveArchiveConfig", config),
  selectArchiveDirectory: () => ipcRenderer.invoke("archive:selectDirectory"),
  selectArchiveFile: () => ipcRenderer.invoke("archive:selectFile")
});
