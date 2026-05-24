const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

const XLSX = require("xlsx");
const yaml = require("js-yaml");

const ALLOWED_ROOTS = [path.resolve(__dirname, "..")];
const userSelectedPaths = new Set();

let loginWindow;
let mainWindow;
let hasUnsavedChanges = false;

function createLoginWindow() {
  loginWindow = new BrowserWindow({
    width: 460,
    height: 560,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    title: "Form Filler - 登录",
  });

  loginWindow.loadFile(path.join(__dirname, "..", "ui", "login.html"));

  loginWindow.on("closed", () => {
    loginWindow = null;
    if (!mainWindow) {
      app.quit();
    }
  });
}

// 登录成功 → 打开主窗口（由 preload 调用）
ipcMain.on("login:success", () => {
  if (loginWindow) {
    loginWindow.close();
    loginWindow = null;
  }
  if (!mainWindow) {
    createMainWindow();
  }
});

function createMainWindow() {
  const isDev = process.argv.includes("--dev");
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    title: "Form Filler - 网页表单填写工具",
  });

  mainWindow.loadFile(path.join(__dirname, "..", "ui", "index.html"));

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on("close", (e) => {
    if (hasUnsavedChanges) {
      e.preventDefault();
      dialog.showMessageBox(mainWindow, {
        type: "question",
        buttons: ["放弃更改", "取消"],
        defaultId: 1,
        title: "未保存的更改",
        message: "有未保存的更改，确定要退出吗？",
      }).then(({ response }) => {
        if (response === 0) {
          hasUnsavedChanges = false;
          mainWindow.close();
        }
      });
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(createLoginWindow);
app.on("window-all-closed", () => {
  if (!loginWindow && !mainWindow) {
    app.quit();
  }
});

// ========== 路径安全校验 ==========
function isPathAllowed(filePath) {
  if (!filePath || typeof filePath !== "string") return false;
  const resolved = path.resolve(filePath);
  if (userSelectedPaths.has(resolved)) return true;
  var resolvedLower = resolved.toLowerCase();
  for (const root of ALLOWED_ROOTS) {
    var rootLower = root.toLowerCase();
    if (resolvedLower.startsWith(rootLower + path.sep.toLowerCase()) || resolvedLower === rootLower) return true;
  }
  return false;
}

// ========== IPC ==========
ipcMain.handle("dialog:openFile", async (_e, options) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"],
    filters: options?.filters || [],
  });
  if (!result.canceled && result.filePaths[0]) {
    const fp = path.resolve(result.filePaths[0]);
    userSelectedPaths.add(fp);
    return fp;
  }
  return null;
});

ipcMain.handle("dialog:saveFile", async (_e, options) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    filters: options?.filters || [],
    defaultPath: options?.defaultPath,
  });
  if (!result.canceled && result.filePath) {
    const fp = path.resolve(result.filePath);
    userSelectedPaths.add(fp);
    return fp;
  }
  return null;
});

ipcMain.handle("fs:readFile", async (_e, filePath) => {
  if (!isPathAllowed(filePath)) throw new Error(`拒绝访问该路径`);
  return fs.readFileSync(filePath, "utf-8");
});

ipcMain.handle("fs:writeFile", async (_e, filePath, content) => {
  if (!isPathAllowed(filePath)) throw new Error(`拒绝访问该路径`);
  // 原子写入：先写临时文件，再 rename
  var tmpPath = filePath + ".tmp";
  fs.writeFileSync(tmpPath, content, "utf-8");
  fs.renameSync(tmpPath, filePath);
  hasUnsavedChanges = false;
  return true;
});

// 数据加载（支持指定 Sheet 名称或索引）
ipcMain.handle("data:load", async (_e, dataPath, sheetArg) => {
  try {
    if (!isPathAllowed(dataPath)) throw new Error(`拒绝访问路径: ${dataPath}`);
    const workbook = XLSX.readFile(dataPath);
    let sheetName = sheetArg || workbook.SheetNames[0];
    // 如果是数字字符串，按索引取
    if (!isNaN(sheetName) && typeof sheetName === "number") {
      sheetName = workbook.SheetNames[sheetName] || workbook.SheetNames[0];
    }
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) throw new Error(`Sheet "${sheetName}" 不存在`);
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
    // 同时返回所有 Sheet 名称供选择
    return { rows, sheetNames: workbook.SheetNames, currentSheet: sheetName };
  } catch (err) {
    console.error("data:load failed:", err.message);
    throw err;
  }
});

ipcMain.handle("yaml:parse", async (_e, content) => {
  try {
    return yaml.load(content, { schema: yaml.DEFAULT_SCHEMA });
  } catch (err) {
    console.error("yaml:parse failed:", err.message);
    throw err;
  }
});

ipcMain.handle("yaml:stringify", async (_e, obj) => {
  try {
    return yaml.dump(obj, { lineWidth: -1, noRefs: true });
  } catch (err) {
    console.error("yaml:stringify failed:", err.message);
    throw err;
  }
});

ipcMain.handle("state:setDirty", async (_e, dirty) => {
  hasUnsavedChanges = dirty;
});

// ========== 运行控制 ==========
let pauseResolve = null;
let runnerControl = null;

var lastRowIndex = 0;
var failedRows = [];
var failedMsgs = [];
ipcMain.handle("runner:start", async (_e, configPath, dataPath, mode, startRow, sheetName) => {
  failedRows = [];
  failedMsgs = [];
  lastRowIndex = 0;
  try {
    const runner = require("../src/runner");

    const onPause = function() {
      return Promise.race([
        new Promise(function(resolve) { pauseResolve = resolve; }),
        new Promise(function(resolve) { setTimeout(resolve, 3600000); })  // 1小时超时
      ]);
    };

    const options = {
      configPath, dataPath, mode, startRow: startRow ? startRow - 1 : 0, sheetName: sheetName || null,
      onLog: (msg) => {
        if (typeof msg === "string" && msg.indexOf("===== 第 ") === 0) {
          var m = msg.match(/第 (\d+)\//);
          if (m) lastRowIndex = parseInt(m[1], 10);
        }
        // 追踪 SKIP 行用于汇总
        if (typeof msg === "string" && msg.indexOf("[SKIP]") >= 0) {
          var fm = msg.match(/行 (\d+)/);
          if (fm && !failedRows.includes(lastRowIndex)) {
            failedRows.push(lastRowIndex || parseInt(fm[1], 10));
            failedMsgs.push(msg);
          }
        }
        mainWindow?.webContents.send("runner:log", msg);
      },
      onPause,
      _control: null,
    };

    var runPromise = runner.run(options);
    runnerControl = options._control;
    if (!runnerControl) {
      throw new Error("无法启动浏览器引擎，请重试");
    }

    await runPromise;
    mainWindow?.webContents.send("runner:log", "\n===== 全部完成 =====");
    if (failedRows.length > 0) {
      mainWindow?.webContents.send("runner:summary", { failedRows: failedRows, failedMsgs: failedMsgs });
    }
    return { success: true, failedRows: failedRows, failedMsgs: failedMsgs };
  } catch (err) {
    var result = { success: false, error: err.message, lastProcessedRow: lastRowIndex, failedRows: failedRows, failedMsgs: failedMsgs };
    if (err.message === "用户手动停止") {
      mainWindow?.webContents.send("runner:log", "\n===== 任务已停止 =====");
    } else {
      mainWindow?.webContents.send("runner:log", "\n[FATAL] " + err.message);
    }
    if (failedRows.length > 0) {
      mainWindow?.webContents.send("runner:summary", { failedRows: failedRows, failedMsgs: failedMsgs });
    }
    return result;
  } finally {
    // 确保 runner:done 始终发送（避免 UI 卡在"运行中"状态）
    mainWindow?.webContents.send("runner:done");
    runnerControl = null;
    pauseResolve = null;
  }
});

ipcMain.handle("runner:resume", () => {
  if (runnerControl) runnerControl.resume();
  if (pauseResolve) { const r = pauseResolve; pauseResolve = null; r(); }
});

ipcMain.handle("runner:pause", () => {
  if (runnerControl) runnerControl.pause();
});

ipcMain.handle("runner:stop", () => {
  if (runnerControl) runnerControl.stop();
  if (pauseResolve) { const r = pauseResolve; pauseResolve = null; r(); }
});

// 选择器验证
ipcMain.handle("runner:validateStep", async (_e, stepConfig) => {
  try {
    const runner = require("../src/runner");
    const results = await runner.validateStep(stepConfig, { locale: "zh-CN" });
    return { success: true, results };
  } catch (err) {
    return { success: false, error: err.message };
  }
});
