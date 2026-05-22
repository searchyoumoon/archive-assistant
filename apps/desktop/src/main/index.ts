import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { dirname, join } from "node:path";
import { copyFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";

const isDev = !app.isPackaged;
const currentDir = __dirname;

app.commandLine.appendSwitch("disable-gpu");
app.commandLine.appendSwitch("disable-gpu-compositing");
app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("disable-software-rasterizer");
app.disableHardwareAcceleration();
if (isDev) {
  app.setPath("userData", join(process.cwd(), ".desktop-user-data"));
}

interface ArchivePayload {
  sourcePath: string;
  targetPath: string;
  rule: {
    rootDir: string;
    ledgerFilename: string;
  };
  record: Record<string, unknown>;
}

interface PreflightPayload {
  sourcePath: string;
  targetPath: string;
}

interface ArchiveRuleConfig {
  rootDir: string;
  directoryTemplate: string;
  filenameTemplate: string;
  ledgerFilename: string;
  projects: string[];
  workflowStages: string[];
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    title: "Archive Assistant",
    backgroundColor: "#f5f7fb",
    webPreferences: {
      preload: join(currentDir, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) {
    window.loadURL("http://127.0.0.1:5180");
  } else {
    window.loadFile(join(currentDir, "../../dist/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("archive:selectFile", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    title: "Select file to archive"
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  const filePath = result.filePaths[0];
  const fileStat = await stat(filePath);

  return {
    path: filePath,
    filename: filePath.split(/[\\/]/).pop() ?? "",
    size: fileStat.size
  };
});

ipcMain.handle("archive:selectDirectory", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory", "createDirectory"],
    title: "Select archive root directory"
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return result.filePaths[0];
});

ipcMain.handle("archive:loadRecords", async (_event, rule?: ArchivePayload["rule"]) => {
  const ledgerPath = rule ? getLedgerPath(rule) : getDefaultLedgerPath();

  try {
    const content = await readFile(ledgerPath, "utf8");
    const records = JSON.parse(content);
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
});

ipcMain.handle("config:loadArchiveConfig", async () => {
  const configPath = getConfigPath();

  try {
    const content = await readFile(configPath, "utf8");
    return JSON.parse(content);
  } catch {
    return null;
  }
});

ipcMain.handle("config:saveArchiveConfig", async (_event, config: ArchiveRuleConfig) => {
  const configPath = getConfigPath();
  await mkdir(dirname(configPath), { recursive: true });
  await safeWriteJson(configPath, config);
  return true;
});

ipcMain.handle("archive:preflight", async (_event, payload: PreflightPayload) => {
  const errors: string[] = [];
  const warnings: string[] = [];
  let sourceSize = 0;
  let targetExists = false;

  try {
    const sourceStat = await assertReadableFile(payload.sourcePath);
    sourceSize = sourceStat.size;

    if (sourceStat.size === 0) {
      errors.push("源文件大小为 0，不能归档。");
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "无法读取源文件。");
  }

  if (payload.sourcePath && payload.targetPath && normalizeWindowsPath(payload.sourcePath).toLowerCase() === normalizeWindowsPath(payload.targetPath).toLowerCase()) {
    errors.push("归档目标不能与源文件路径相同。");
  }

  if (payload.targetPath.length > 220) {
    warnings.push("归档路径较长，在 Windows 旧系统上可能打开或复制失败，建议缩短文件内容或修改目的。");
  }

  targetExists = await pathExists(payload.targetPath);
  if (targetExists) {
    errors.push("目标文件已存在，请调整文件内容、修改目的或版本号后再归档。");
  }

  return {
    errors,
    ok: errors.length === 0,
    sourceSize,
    targetExists,
    warnings
  };
});

ipcMain.handle("archive:archiveFile", async (_event, payload: ArchivePayload) => {
  const targetDir = dirname(payload.targetPath);
  await mkdir(targetDir, { recursive: true });

  const sourceStat = await assertReadableFile(payload.sourcePath);
  if (sourceStat.size === 0) {
    throw new Error("源文件大小为 0，已停止归档。");
  }

  if (await pathExists(payload.targetPath)) {
    throw new Error(`目标文件已存在，请调整版本号或修改目的后重试：${payload.targetPath}`);
  }

  await copyFile(payload.sourcePath, payload.targetPath);
  const targetStat = await stat(payload.targetPath);

  if (sourceStat.size !== targetStat.size) {
    throw new Error(`文件复制校验失败：源文件 ${sourceStat.size} 字节，归档文件 ${targetStat.size} 字节。`);
  }

  const ledgerPath = getLedgerPath(payload.rule);
  await mkdir(dirname(ledgerPath), { recursive: true });

  const existingRecords = await readLedger(ledgerPath);
  const nextRecord = {
    ...payload.record,
    archivedAt: formatLocalDateTime(new Date())
  };
  const nextRecords = [
    nextRecord,
    ...existingRecords.filter((item: Record<string, unknown>) => item.targetPath !== payload.targetPath)
  ];

  await safeWriteLedger(ledgerPath, nextRecords);
  return nextRecord;
});

ipcMain.handle("archive:openPath", async (_event, pathValue: string) => {
  const result = await shell.openPath(normalizeWindowsPath(pathValue));
  if (result) {
    throw new Error(result);
  }
  return true;
});

async function readLedger(ledgerPath: string) {
  try {
    const content = await readFile(ledgerPath, "utf8");
    const records = JSON.parse(content);
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

async function safeWriteLedger(ledgerPath: string, records: Record<string, unknown>[]) {
  await safeWriteJson(ledgerPath, records);
}

async function safeWriteJson(pathValue: string, value: unknown) {
  const content = `${JSON.stringify(value, null, 2)}\n`;
  const backupPath = `${pathValue}.backup`;
  const tempPath = `${pathValue}.tmp`;

  if (await pathExists(pathValue)) {
    await copyFile(pathValue, backupPath);
  }

  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, pathValue);
}

async function assertReadableFile(filePath: string) {
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      throw new Error("所选路径不是文件。");
    }
    return fileStat;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`无法读取源文件：${error.message}`);
    }
    throw new Error("无法读取源文件。");
  }
}

async function pathExists(pathValue: string) {
  try {
    await stat(pathValue);
    return true;
  } catch {
    return false;
  }
}

function getLedgerPath(rule: ArchivePayload["rule"]) {
  if (rule.rootDir) {
    return join(normalizeWindowsPath(rule.rootDir), rule.ledgerFilename || "archive-ledger.json");
  }

  return getDefaultLedgerPath();
}

function getDefaultLedgerPath() {
  return join(app.getPath("userData"), "archive-ledger.json");
}

function getConfigPath() {
  return join(app.getPath("userData"), "config.json");
}

function normalizeWindowsPath(pathValue: string) {
  return pathValue.replace(/\//g, "\\");
}

function formatLocalDateTime(date: Date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}
