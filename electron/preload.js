const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("app", {
  // 登录
  loginSuccess: () => ipcRenderer.send("login:success"),

  openFile: (options) => ipcRenderer.invoke("dialog:openFile", options),
  saveFile: (options) => ipcRenderer.invoke("dialog:saveFile", options),
  readFile: (path) => ipcRenderer.invoke("fs:readFile", path),
  writeFile: (path, content) => ipcRenderer.invoke("fs:writeFile", path, content),
  loadData: (dataPath, sheet) => ipcRenderer.invoke("data:load", dataPath, sheet),
  parseYaml: (content) => ipcRenderer.invoke("yaml:parse", content),
  stringifyYaml: (obj) => ipcRenderer.invoke("yaml:stringify", obj),

  startRunner: (configPath, dataPath, mode, startRow, sheetName) =>
    ipcRenderer.invoke("runner:start", configPath, dataPath, mode, startRow, sheetName),
  resumeRunner: () => ipcRenderer.invoke("runner:resume"),
  pauseRunner: () => ipcRenderer.invoke("runner:pause"),
  stopRunner: () => ipcRenderer.invoke("runner:stop"),

  onLog: (callback) => {
    const handler = (_e, msg) => callback(msg);
    ipcRenderer.removeAllListeners("runner:log");
    ipcRenderer.on("runner:log", handler);
    return () => ipcRenderer.removeListener("runner:log", handler);
  },
  onDone: (callback) => {
    const handler = () => callback();
    ipcRenderer.removeAllListeners("runner:done");
    ipcRenderer.on("runner:done", handler);
    return () => ipcRenderer.removeListener("runner:done", handler);
  },

  setDirty: (dirty) => ipcRenderer.invoke("state:setDirty", dirty),
  validateStep: (stepConfig) => ipcRenderer.invoke("runner:validateStep", stepConfig),
  onSummary: (callback) => {
    var handler = (_e, data) => callback(data);
    ipcRenderer.removeAllListeners("runner:summary");
    ipcRenderer.on("runner:summary", handler);
    return () => ipcRenderer.removeListener("runner:summary", handler);
  },
});
