import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import fs from "node:fs/promises";

type TreeEntry = { name: string; path: string; kind: "file" | "directory"; children?: TreeEntry[] };

let activeProject: string | null = null;

function resolveProjectPath(target: string) {
  if (!activeProject) throw new Error("Önce bir proje açmalısın.");
  const resolved = path.resolve(activeProject, target);
  const relative = path.relative(activeProject, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Proje dışındaki dosyalara erişilemiyor.");
  return resolved;
}

async function readTree(directory: string, depth = 0): Promise<TreeEntry[]> {
  if (depth > 4) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const ignored = new Set(["node_modules", ".git", "dist", "dist-electron", ".next", ".vite"]);
  const result: TreeEntry[] = [];
  for (const entry of entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (ignored.has(entry.name) || entry.name.startsWith(".")) continue;
    const fullPath = path.join(directory, entry.name);
    const relativePath = path.relative(activeProject!, fullPath);
    if (entry.isDirectory()) {
      result.push({ name: entry.name, path: relativePath, kind: "directory", children: await readTree(fullPath, depth + 1) });
    } else {
      result.push({ name: entry.name, path: relativePath, kind: "file" });
    }
  }
  return result;
}

ipcMain.handle("project:open", async () => {
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  if (result.canceled || !result.filePaths[0]) return null;
  activeProject = result.filePaths[0];
  return { name: path.basename(activeProject), path: activeProject, tree: await readTree(activeProject) };
});

ipcMain.handle("project:create", async (_event, rawName: string) => {
  const name = String(rawName || "").trim().replace(/[<>:"/\\|?*]/g, "-").replace(/\\s+/g, " ");
  if (!name || name === "." || name === "..") throw new Error("Geçerli bir proje adı gir.");
  const parent = await dialog.showOpenDialog({ title: "Projeyi nereye oluşturmak istiyorsun?", properties: ["openDirectory", "createDirectory"] });
  if (parent.canceled || !parent.filePaths[0]) return null;
  const projectPath = path.join(parent.filePaths[0], name);
  await fs.mkdir(projectPath, { recursive: false });
  activeProject = projectPath;
  return { name, path: projectPath, tree: [] as TreeEntry[] };
});

ipcMain.handle("project:refresh", async () => {
  if (!activeProject) return null;
  return { name: path.basename(activeProject), path: activeProject, tree: await readTree(activeProject) };
});

ipcMain.handle("project:readFile", async (_event, relativePath: string) => {
  const filePath = resolveProjectPath(relativePath);
  const stat = await fs.stat(filePath);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Dosya okunamıyor veya 2 MB sınırını aşıyor.");
  return fs.readFile(filePath, "utf8");
});

ipcMain.handle("project:writeFile", async (_event, relativePath: string, content: string) => {
  const filePath = resolveProjectPath(relativePath);
  await fs.writeFile(filePath, String(content), "utf8");
  return true;
});

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#101114",
    title: "NEXUS AI",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (app.isPackaged) {
    void win.loadFile(path.join(__dirname, "../dist/index.html"));
  } else {
    void win.loadURL("http://127.0.0.1:5173");
  }
};

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
