import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("nexus", {
  platform: process.platform,
  appVersion: "0.1.0"
});
