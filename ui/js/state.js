const state = { page: "config", config: null, configPath: null, dataPath: null, dataRows: [], dataColumns: [], sheetNames: [], currentSheet: "", logs: [], running: false, currentStepIndex: -1, darkMode: (typeof localStorage !== 'undefined' && localStorage.getItem("form-filler-theme") === "dark"), undoStack: [], redoStack: [], paused: false, logLines: [], pageSize: 100, dataPage: 1, userScrolledLog: false, startRow: 1, lastFailedRow: null };
function pushUndo() { state.undoStack.push(JSON.parse(JSON.stringify(state.config))); if (state.undoStack.length > 50) state.undoStack.shift(); state.redoStack = []; }
function undo() { if (state.undoStack.length === 0) { toast("没有可撤销的操作"); return; } state.redoStack.push(JSON.parse(JSON.stringify(state.config))); state.config = state.undoStack.pop(); render(); markDirty(); }
function redo() { if (state.redoStack.length === 0) { toast("没有可重做的操作"); return; } state.undoStack.push(JSON.parse(JSON.stringify(state.config))); state.config = state.redoStack.pop(); render(); markDirty(); }
function markDirty() {
  window.app?.setDirty(true);
  autoSaveDraft();
}

// 自动保存草稿（2 秒防抖）
var _autoSaveTimer = null;
function autoSaveDraft() {
  if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
  _autoSaveTimer = setTimeout(function() {
    if (state.config && state.configPath) {
      try {
        localStorage.setItem("form-filler-draft-configPath", state.configPath);
        localStorage.setItem("form-filler-draft-config", JSON.stringify(state.config));
        localStorage.setItem("form-filler-draft-dataPath", state.dataPath || "");
      } catch(e) {
        // quota exceeded — notify user
        if (typeof toast !== 'undefined') toast("自动保存草稿失败：存储已满，请手动保存", "warning");
      }
    }
  }, 2000);
}

function loadDraft() {
  try {
    var savedPath = localStorage.getItem("form-filler-draft-configPath");
    var savedConfig = localStorage.getItem("form-filler-draft-config");
    var savedDataPath = localStorage.getItem("form-filler-draft-dataPath");
    if (savedConfig && savedPath) {
      state.config = JSON.parse(savedConfig);
      state.configPath = savedPath;
      if (savedDataPath) state.dataPath = savedDataPath;
      state.dataColumns = [];
      state.dataRows = [];
      return true;
    }
  } catch(e) {}
  return false;
}

function clearDraft() {
  localStorage.removeItem("form-filler-draft-configPath");
  localStorage.removeItem("form-filler-draft-config");
  localStorage.removeItem("form-filler-draft-dataPath");
}
function esc(str) { return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
let toastContainer = null;
function toast(msg, type) {
  if (!toastContainer) { toastContainer = document.createElement("div"); toastContainer.style.cssText = "position:fixed;bottom:28px;right:28px;z-index:9999;display:flex;flex-direction:column-reverse;gap:8px"; document.body.appendChild(toastContainer); }
  const el = document.createElement("div");
  el.className = "toast" + (type ? " toast-" + type : "");
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transform = "translateX(30px)"; setTimeout(() => el.remove(), 300); }, 3000);
}
function switchPage(page) { state.page = page; render(); }
const MAX_LOG_DOM = 500;
function appendLog(msg, level) {
  if (typeof msg !== 'string') return;
  state.logs.push(msg);
  state.logLines.push({ text: msg, level: level || "ok" });
  if (state.logLines.length > MAX_LOG_DOM) state.logLines.shift();

  // 更新进度条
  var m = msg.match(/===== 第 (\d+)\/(\d+) 行 =====/);
  if (m) {
    var progressEl = document.getElementById("runProgress");
    if (progressEl) {
      progressEl.style.display = "block";
      progressEl.textContent = "进度: " + m[1] + "/" + m[2] + " 行 (" + Math.round(parseInt(m[1])/parseInt(m[2])*100) + "%)";
    }
  }

  var logArea = document.getElementById("logArea");
  if (!logArea) return;
  var span = document.createElement("span");
  span.textContent = msg + "\n";
  span.className = level === "err" ? "err" : level === "warn" ? "warn" : "ok";
  logArea.appendChild(span);
  while (logArea.children.length > MAX_LOG_DOM) { logArea.removeChild(logArea.firstChild); }
  if (!state.userScrolledLog) { logArea.scrollTop = logArea.scrollHeight; }
}
function clearLogs() { state.logs = []; state.logLines = []; const logArea = document.getElementById("logArea"); if (logArea) logArea.textContent = ""; }
function filterLog(level) { const logArea = document.getElementById("logArea"); if (!logArea) return; if (state._filterActive) { state._filterActive = false; logArea.textContent = state.logs.join('\n') || ""; return; } state._filterActive = true; const filtered = state.logLines.filter(l => l.level === level).map(l => l.text); logArea.textContent = filtered.join('\n') || `无匹配的 ${level} 日志`; }
function actionSummary(a) {
  var t = a.type;
  var esc = function(v) { return (v || "").replace(/,/g, '\\,'); };
  if (t === 'click') return 'target=' + esc(a.selector);
  if (t === 'click_text') return 'text=' + esc(a.text) + ', in=' + esc(a.selector||'*');
  if (t === 'input') return 'target=' + esc(a.selector) + ', value=' + esc(a.value);
  if (t === 'search_click') return 'input=' + esc(a.search_input) + ', btn=' + esc(a.search_btn) + ', kw=' + esc(a.keyword) + ', match=' + esc(a.match);
  if (t === 'wait') return 'ms=' + (a.ms||1000);
  if (t === 'wait_for') return 'target=' + esc(a.selector);
  if (t === 'in_iframe') return 'iframe=' + esc(a.iframe);
  return JSON.stringify(a);
}
function parseActionSummary(stepIdx, actionIdx, value) {
  var a = state.config.steps[stepIdx] && state.config.steps[stepIdx].actions && state.config.steps[stepIdx].actions[actionIdx];
  if (!a) return;
  pushUndo();
  var pairs = [];
  var current = '';
  var inQuote = false;
  for (var i = 0; i < value.length; i++) {
    var ch = value[i];
    if (ch === '"') { inQuote = !inQuote; continue; }
    // 支持转义逗号: \, 表示字面逗号
    if (ch === '\\' && i + 1 < value.length && value[i + 1] === ',') {
      current += ',';
      i++;
      continue;
    }
    if (ch === ',' && !inQuote) { pairs.push(current.trim()); current = ''; continue; }
    current += ch;
  }
  if (current.trim()) pairs.push(current.trim());
  for (var pi = 0; pi < pairs.length; pi++) {
    var pair = pairs[pi];
    var eq = pair.indexOf('=');
    if (eq === -1) continue;
    var k = pair.slice(0, eq).trim();
    var v = pair.slice(eq + 1).trim();
    // 仅允许已知属性名，防止注入
    var allowedKeys = { type:1, selector:1, value:1, text:1, search_input:1, search_btn:1, keyword:1, match:1, result_selector:1, click_in_row:1, ms:1, iframe:1, wait_result:1, actions:1, name:1 };
    if (k && allowedKeys[k]) {
      a[k] = v;
    }
  }
  markDirty();
}
function toggleTheme() { state.darkMode = !state.darkMode; document.body.classList.toggle("theme-dark", state.darkMode); const btn = document.getElementById("themeToggle"); if (btn) { const span = btn.querySelector("span"); if (span) span.textContent = state.darkMode ? "浅色模式" : "深色模式"; } localStorage.setItem("form-filler-theme", state.darkMode ? "dark" : "light"); }
document.addEventListener("keydown", function(e) {
  // 在输入框中不拦截快捷键（让 Ctrl+Z/Y 等正常用于文本编辑）
  var tag = document.activeElement ? document.activeElement.tagName : "";
  var isInput = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement.isContentEditable);
  if (isInput) return;
  if (e.ctrlKey || e.metaKey) {
    switch (e.key) {
      case "s": e.preventDefault(); saveConfig(); break;
      case "o": e.preventDefault(); openConfig(); break;
      case "n": e.preventDefault(); newConfig(); break;
      case "z": e.preventDefault(); undo(); break;
      case "y": e.preventDefault(); redo(); break;
      case "r": e.preventDefault(); switchPage("run"); break;
    }
  }
});
