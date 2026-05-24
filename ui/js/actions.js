// ========== NCC 模板生成 ==========
function createNccTemplate() {
  if (!state.config) newConfigInternal();
  pushUndo();
  state.config.steps = [
    {
      name: "请购单录入",
      url: "",
      iframe: "#mainFrame",
      enabled: true,
      fields: [
        { selector: "", column: "请购部门", type: "select" },
        { selector: "", column: "请购人", type: "input" },
        { selector: "", column: "物料编码", type: "input" },
        { selector: "", column: "请购数量", type: "input" },
        { selector: "", column: "需求日期", type: "input" },
        { selector: "", column: "建议供应商", type: "select" },
      ],
      actions: [],
      submit: "",
      wait: 2000,
    },
    {
      name: "采购合同录入",
      url: "",
      iframe: "#mainFrame",
      enabled: true,
      fields: [
        { selector: "", column: "供应商", type: "select" },
        { selector: "", column: "合同类型", type: "select" },
        { selector: "", column: "起始日期", type: "input" },
        { selector: "", column: "截止日期", type: "input" },
        { selector: "", column: "付款条款", type: "select" },
        { selector: "", column: "物料编码", type: "input" },
        { selector: "", column: "数量", type: "input" },
        { selector: "", column: "含税单价", type: "input" },
      ],
      actions: [],
      submit: "",
      wait: 3000,
    },
    {
      name: "采购订单录入",
      url: "",
      iframe: "#mainFrame",
      enabled: true,
      fields: [
        { selector: "", column: "供应商", type: "select" },
        { selector: "", column: "采购组织", type: "select" },
        { selector: "", column: "采购员", type: "input" },
        { selector: "", column: "币种", type: "select" },
        { selector: "", column: "付款条件", type: "select" },
        { selector: "", column: "物料编码", type: "input" },
        { selector: "", column: "数量", type: "input" },
        { selector: "", column: "含税单价", type: "input" },
        { selector: "", column: "需求日期", type: "input" },
        { selector: "", column: "收货仓库", type: "select" },
      ],
      actions: [
        { type: "click", selector: "", name: "新增明细行" },
      ],
      submit: "",
      wait: 2000,
    },
    {
      name: "到货单录入",
      url: "",
      iframe: "#mainFrame",
      enabled: true,
      fields: [
        { selector: "", column: "到货日期", type: "input" },
        { selector: "", column: "物料编码", type: "input" },
        { selector: "", column: "数量", type: "input" },
        { selector: "", column: "批次号", type: "input" },
      ],
      actions: [],
      submit: "",
      wait: 2000,
    },
    {
      name: "入库单录入",
      url: "",
      iframe: "#mainFrame",
      enabled: true,
      fields: [
        { selector: "", column: "仓库", type: "select" },
        { selector: "", column: "入库日期", type: "input" },
        { selector: "", column: "保管员", type: "input" },
        { selector: "", column: "物料编码", type: "input" },
        { selector: "", column: "数量", type: "input" },
        { selector: "", column: "批次号", type: "input" },
        { selector: "", column: "货位", type: "select" },
      ],
      actions: [],
      submit: "",
      wait: 2000,
    },
  ];
  state.currentStepIndex = 0;
  markDirty();
  toast("已生成 5 步 NCC 采购流程模板，请填入 URL 和选择器", "success");
  render();
}

// 导入 record.js YAML
async function importRecordYaml(stepIdx) {
  if (!window.app) return;
  var fp = await window.app.openFile({
    filters: [{ name: "YAML 文件", extensions: ["yaml", "yml"] }]
  });
  if (!fp) return;
  try {
    var content = await window.app.readFile(fp);
    var imported = await window.app.parseYaml(content);
    var src = (imported && imported.steps && imported.steps.length > 0) ? imported.steps[0] : imported;
    if (!src || (!src.fields && !src.actions)) {
      toast("未找到有效的字段或动作配置", "error");
      return;
    }
    pushUndo();
    var step = state.config.steps[stepIdx];
    // 合并字段（去重：跳过已有相同 selector 的）
    if (src.fields) {
      var existingSelectors = (step.fields || []).map(function(f) { return f.selector; });
      src.fields.forEach(function(f) {
        if (existingSelectors.indexOf(f.selector) === -1) {
          step.fields.push({ selector: f.selector || "", column: f.column || "", type: f.type || "input" });
        }
      });
    }
    // 合并动作
    if (src.actions) {
      (src.actions || []).forEach(function(a) {
        step.actions.push({
          type: a.type || "click",
          selector: a.selector || a.search_input || "",
          search_input: a.search_input || "",
          search_btn: a.search_btn || "",
          keyword: a.keyword || "",
          match: a.match || "",
          text: a.text || "",
          ms: a.ms || 1000,
          value: a.value || "",
          iframe: a.iframe || "",
          result_selector: a.result_selector || "",
        });
      });
    }
    if (src.submit) step.submit = src.submit;
    if (src.iframe) step.iframe = src.iframe;
    if (src.url) step.url = src.url;
    markDirty();
    toast("已导入 " + (src.fields ? src.fields.length : 0) + " 个字段, " + (src.actions ? src.actions.length : 0) + " 个动作", "success");
    render();
  } catch (e) {
    toast("导入失败: " + (e.message || ""), "error");
  }
}

// 复制步骤
function duplicateStep(stepIdx) {
  var step = state.config.steps[stepIdx];
  if (!step) return;
  pushUndo();
  var clone = JSON.parse(JSON.stringify(step));
  clone.name = (clone.name || "步骤") + " (副本)";
  state.config.steps.splice(stepIdx + 1, 0, clone);
  state.currentStepIndex = stepIdx + 1;
  markDirty();
  render();
}

// ========== 步骤/字段/动作编辑 ==========
function toggleStep(i) {
  state.currentStepIndex = state.currentStepIndex === i ? -1 : i;
  render();
}

function addStep() {
  if (!state.config) newConfigInternal();
  pushUndo();
  state.config.steps.push({
    name: `步骤 ${state.config.steps.length + 1}`,
    url: "",
    fields: [],
    actions: [],
    submit: "",
    wait: 0
  });
  state.currentStepIndex = state.config.steps.length - 1;
  render();
  markDirty();
}

function deleteStep(i) {
  pushUndo();
  state.config.steps.splice(i, 1);
  if (state.currentStepIndex >= state.config.steps.length) state.currentStepIndex = -1;
  render();
  markDirty();
}

function updateStepMeta(i, key, value) {
  pushUndo();
  state.config.steps[i][key] = value;
  markDirty();
}

function addField(i) {
  pushUndo();
  state.config.steps[i].fields.push({ selector: "", column: "", type: "input" });
  state.currentStepIndex = i;
  render();
  markDirty();
}

function deleteField(i, fi) {
  pushUndo();
  state.config.steps[i].fields.splice(fi, 1);
  render();
  markDirty();
}

function updateField(i, fi, key, value) {
  pushUndo();
  state.config.steps[i].fields[fi][key] = value;
  markDirty();
}

function addAction(i) {
  pushUndo();
  state.config.steps[i].actions.push({ type: "click", selector: "" });
  state.currentStepIndex = i;
  render();
  markDirty();
}

function deleteAction(i, ai) {
  pushUndo();
  state.config.steps[i].actions.splice(ai, 1);
  render();
  markDirty();
}

function updateAction(i, ai, key, value) {
  pushUndo();
  state.config.steps[i].actions[ai][key] = value;
  render();
  markDirty();
}

// ========== 配置管理 ==========
function newConfig() {
  newConfigInternal();
  render();
}

function newConfigInternal() {
  pushUndo();
  state.config = {
    steps: [],
    browser: { headless: false, slowMo: 60, locale: "zh-CN" },
    timeout: 30000,
  };
  state.configPath = null;
}

async function openConfig() {
  if (!window.app) return;
  const fp = await window.app.openFile({
    filters: [{ name: "YAML 配置文件", extensions: ["yaml", "yml"] }]
  });
  if (!fp) return;
  const content = await window.app.readFile(fp);
  try {
    state.config = await window.app.parseYaml(content);
    if (!state.config.steps) state.config.steps = [];
    state.configPath = fp;
    state.undoStack = [];
    state.redoStack = [];
    render();
  } catch (e) {
    toast("YAML 解析失败: " + (e.message || ""), "error");
  }
}

async function saveConfig() {
  if (!state.configPath) { await saveConfigAs(); return; }
  const yml = await window.app.stringifyYaml(state.config);
  await window.app.writeFile(state.configPath, yml);
  window.app?.setDirty(false);
  clearDraft();
  toast("配置已保存");
}

async function saveConfigAs() {
  const defaultName = state.configPath
    ? state.configPath.split(/[\\/]/).pop()
    : "config.yaml";
  const fp = await window.app.saveFile({
    filters: [{ name: "YAML 配置文件", extensions: ["yaml"] }],
    defaultPath: defaultName
  });
  if (!fp) return;
  state.configPath = fp;
  await saveConfig();
}

async function switchSheet(sheetName) {
  if (!state.dataPath || !sheetName) return;
  try {
    var result = await window.app.loadData(state.dataPath, sheetName);
    state.dataRows = result.rows || [];
    state.currentSheet = result.currentSheet || sheetName;
    state.sheetNames = result.sheetNames || [];
    state.dataColumns = state.dataRows.length > 0 ? Object.keys(state.dataRows[0]) : [];
    state.dataPage = 1;
    render();
  } catch (e) {
    toast("切换 Sheet 失败: " + (e.message || ""), "error");
  }
}

async function openData() {
  if (!window.app) return;
  const fp = await window.app.openFile({
    filters: [{ name: "Excel/CSV", extensions: ["xlsx", "xls", "csv"] }]
  });
  if (!fp) return;
  state.dataPath = fp;
  try {
    const result = await window.app.loadData(fp);
    if (Array.isArray(result)) {
      state.dataRows = result;
    } else {
      state.dataRows = result.rows || [];
      state.sheetNames = result.sheetNames || [];
      state.currentSheet = result.currentSheet || "";
    }
    if (state.dataRows.length > 0) {
      state.dataColumns = Object.keys(state.dataRows[0]);
    }
    state.dataPage = 1;
    render();
  } catch (e) {
    toast("数据加载失败: " + (e.message || ""), "error");
  }
}

// ========== 运行控制 ==========
async function startRun() {
  if (state.running) return;
  if (!state.config) { toast("请先创建或打开配置", "warning"); return; }
  if (!state.dataPath) { toast("请先选择数据文件", "warning"); return; }
  if (!state.configPath) { toast("请先保存配置文件", "warning"); return; }

  state.running = true;  // 抢先设置防双击

  // ===== Pre-flight 检查 =====
  var warnings = [];

  // #7 列名校验
  var dataColumns = state.dataColumns || [];
  var allFields = [];
  (state.config.steps || []).forEach(function(step) {
    (step.fields || []).forEach(function(f) {
      if (f.column && allFields.indexOf(f.column) === -1) allFields.push(f.column);
    });
  });
  var unknownCols = allFields.filter(function(col) { return dataColumns.indexOf(col) === -1; });
  if (unknownCols.length > 0) {
    // 模糊匹配提示
    var suggestions = unknownCols.map(function(col) {
      var best = "";
      var bestDist = 999;
      dataColumns.forEach(function(dc) {
        var dist = levenshtein(col, dc);
        if (dist < bestDist && dist <= 3) { bestDist = dist; best = dc; }
      });
      return best ? (col + " → 是否指「" + best + "」?") : (col + " 在 Excel 中未找到");
    });
    warnings.push("列名不匹配: " + suggestions.join("; "));
  }

  // #8 iframe 缺失警告
  (state.config.steps || []).forEach(function(step) {
    if (step.url && !step.iframe && step.enabled !== false) {
      warnings.push("步骤「" + step.name + "」有 URL 但未配置 iframe 选择器，NCC 表单可能无法填写");
    }
  });

  if (warnings.length > 0) {
    var msg = "运行前检查发现问题：\n\n" + warnings.join("\n\n") + "\n\n是否继续运行？";
    if (!confirm(msg)) { state.running = false; return; }
  }

  state.userScrolledLog = false;
  state.logs = [];
  state.logLines = [];
  var startRowInput = document.getElementById("startRowInput");
  var startRow = parseInt(startRowInput ? startRowInput.value : "1", 10) || 1;
  state.startRow = startRow;
  state.lastFailedRow = null;

  var mode = document.getElementById("runMode")?.value || "login";
  var cfgPath = state.configPath;
  var dPath = state.dataPath;

  switchPage("run");
  updateRunUI(true);

  var sheetName = state.currentSheet || null;
  window.app.startRunner(cfgPath, dPath, mode, startRow, sheetName).then(function(res) {
    if (!res.success) appendLog("[FATAL] " + (res.error || ""), "err");
    state.running = false;
    state.paused = false;
    if (res.lastProcessedRow) state.lastFailedRow = res.lastProcessedRow;
    updateRunUI(false);
  });
}

function stopRun() {
  if (state.running) {
    window.app.stopRunner();
    state.running = false;
    updateRunUI(false);
    toast("任务已停止", "warning");
  }
}

function pauseRun() {
  if (!state.running || state.paused) return;
  state.paused = true;
  window.app.pauseRunner();
  updateRunUI(true);
}

function resumeRun() {
  if (!state.paused) return;
  state.paused = false;
  window.app.resumeRunner();
  updateRunUI(true);
}

function updateRunUI(running) {
  const btnRun = document.getElementById("btnRun");
  const dot = document.getElementById("runStatusDot");
  if (btnRun) btnRun.disabled = running;
  if (dot) {
    dot.className = "status-dot" + (running && !state.paused ? " running" : "");
  }

  const toolbar = document.querySelector(".main .toolbar");
  if (!toolbar) return;

  // Clean up existing dynamic buttons
  ["btnResume", "btnPause", "btnStop"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  if (running && !state.paused) {
    const mode = document.getElementById("runMode")?.value;
    if (mode === "login") {
      const btn = document.createElement("button");
      btn.id = "btnResume";
      btn.className = "btn btn-primary";
      btn.textContent = "继续填表";
      btn.style.cssText = "animation: pulse 2s infinite";
      btn.onclick = resumeRun;
      toolbar.appendChild(btn);
    }
    const pauseBtn = document.createElement("button");
    pauseBtn.id = "btnPause";
    pauseBtn.className = "btn";
    pauseBtn.textContent = "暂停";
    pauseBtn.onclick = pauseRun;
    toolbar.appendChild(pauseBtn);

    const stopBtn = document.createElement("button");
    stopBtn.id = "btnStop";
    stopBtn.className = "btn btn-danger";
    stopBtn.textContent = "停止";
    stopBtn.onclick = stopRun;
    toolbar.appendChild(stopBtn);
  } else if (state.paused) {
    const resumeBtn = document.createElement("button");
    resumeBtn.id = "btnResume";
    resumeBtn.className = "btn btn-primary";
    resumeBtn.textContent = "继续";
    resumeBtn.style.cssText = "animation: pulse 2s infinite";
    resumeBtn.onclick = resumeRun;
    toolbar.appendChild(resumeBtn);

    const stopBtn = document.createElement("button");
    stopBtn.id = "btnStop";
    stopBtn.className = "btn btn-danger";
    stopBtn.textContent = "停止";
    stopBtn.onclick = stopRun;
    toolbar.appendChild(stopBtn);
  }
}

// ========== 选择器验证 ==========
async function validateStepSelectors(stepIdx) {
  var step = state.config.steps[stepIdx];
  if (!step) return;
  if (!step.url) { toast("请先填写步骤的 URL", "warning"); return; }

  toast("正在验证选择器，浏览器将在后台打开...");
  // 清除旧的验证标记
  state._validationResults = state._validationResults || {};
  state._validationResults[stepIdx] = { pending: true };
  state.currentStepIndex = stepIdx;
  render();

  try {
    var result = await window.app.validateStep(step);
    state._validationResults[stepIdx] = { pending: false, results: result.results || [] };
    var okCount = (result.results || []).filter(function(r) { return r.ok; }).length;
    var failCount = (result.results || []).filter(function(r) { return !r.ok; }).length;
    if (failCount === 0) {
      toast("全部 " + okCount + " 个选择器验证通过", "success");
    } else {
      toast(failCount + " 个选择器未找到，" + okCount + " 个通过", "warning");
    }
  } catch (e) {
    state._validationResults[stepIdx] = { pending: false, error: e.message || String(e) };
    toast("验证失败: " + (e.message || String(e)), "error");
  }
  render();
}

window.app?.onLog(function(msg) { appendLog(msg); });
window.app?.onSummary(function(summary) {
  if (summary && summary.failedRows && summary.failedRows.length > 0) {
    var logArea = document.getElementById("logArea");
    if (!logArea) return;
    // 移除旧汇总
    var oldSum = document.getElementById("runSummary");
    if (oldSum) oldSum.remove();
    var summaryDiv = document.createElement("div");
    summaryDiv.id = "runSummary";
    summaryDiv.style.cssText = "margin:8px 0;padding:12px;background:var(--danger-light);border:1px solid var(--danger);border-radius:var(--radius-sm);color:var(--danger);font-size:12px;line-height:1.6";
    summaryDiv.innerHTML = "<b>失败汇总：</b>" + summary.failedRows.length + " 行失败<br>" +
      summary.failedMsgs.map(function(m) { return esc(m); }).join("<br>") +
      "<br><b>提示：</b>可在运行页设置起始行号从失败行处继续";
    logArea.parentNode.insertBefore(summaryDiv, logArea);
  }
});
window.app?.onDone(function() {
  state.running = false;
  state.paused = false;
  updateRunUI(false);
  var btns = ["btnResume", "btnPause", "btnStop"];
  btns.forEach(function(id) { var b = document.getElementById(id); if (b) b.remove(); });
});

// Levenshtein 距离
function autoMapColumns(stepIdx) {
  var step = state.config.steps[stepIdx];
  if (!step || !step.fields) return;
  if (state.dataColumns.length === 0) { toast("请先加载数据文件", "warning"); return; }
  pushUndo();
  var count = 0;
  step.fields.forEach(function(f) {
    if (f.column && state.dataColumns.indexOf(f.column) >= 0) return; // 已有精确匹配
    var best = "";
    var bestDist = 999;
    state.dataColumns.forEach(function(dc) {
      var dist = levenshtein(f.column || "", dc);
      if (dist < bestDist && dist <= 3) { bestDist = dist; best = dc; }
    });
    if (best) { f.column = best; count++; }
  });
  if (count > 0) {
    toast("已匹配 " + count + " 个字段到 Excel 列名", "success");
  } else {
    toast("未找到可匹配的列名，请手动填写", "warning");
  }
  markDirty();
  render();
}

// 同样的智能匹配给动作中的 $列名 keyword/match
function levenshtein(a, b) {
  if (!a || !b) return Math.max(a ? a.length : 0, b ? b.length : 0);
  var m = a.length, n = b.length;
  var d = [];
  for (var i = 0; i <= m; i++) { d[i] = [i]; }
  for (var j = 0; j <= n; j++) { d[0][j] = j; }
  for (var i = 1; i <= m; i++) {
    for (var j = 1; j <= n; j++) {
      d[i][j] = Math.min(
        d[i-1][j] + 1,
        d[i][j-1] + 1,
        d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)
      );
    }
  }
  return d[m][n];
}

document.addEventListener("click", function(e) {
  try {
    var nav = e.target.closest(".nav-item");
    if (nav && nav.dataset.page) {
      switchPage(nav.dataset.page);
    }
  } catch(err) {
    // 忽略点击处理错误
  }
});
