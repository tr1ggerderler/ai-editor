import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("nexus", {
  platform: process.platform,
  appVersion: "0.2.0",
  openProject: () => ipcRenderer.invoke("project:open"),
  createProject: (name: string) => ipcRenderer.invoke("project:create", name),
  refreshProject: () => ipcRenderer.invoke("project:refresh"),
  readFile: (filePath: string) => ipcRenderer.invoke("project:readFile", filePath),
  writeFile: (filePath: string, content: string) => ipcRenderer.invoke("project:writeFile", filePath, content)
});
