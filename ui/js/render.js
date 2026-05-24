// ========== 步骤编辑：拖拽排序 ==========
function enableDragSort() {
  document.querySelectorAll(".step-card .step-header").forEach(function(header, i) {
    header.setAttribute("draggable", "true");
    header.ondragstart = function(e) {
      e.dataTransfer.setData('text/plain', String(i));
      e.dataTransfer.effectAllowed = "move";
    };
    header.ondragover = function(e) { e.preventDefault(); };
    header.ondrop = function(e) {
      e.preventDefault();
      var srcIdx = parseInt(e.dataTransfer.getData('text/plain'), 10);
      if (!isNaN(srcIdx) && srcIdx !== i) {
        pushUndo();
        var steps = state.config.steps;
        var moved = steps.splice(srcIdx, 1)[0];
        steps.splice(i, 0, moved);
        state.currentStepIndex = i;
        render();
        markDirty();
      }
    };
  });
}

// ========== 渲染主函数 ==========
function render() {
  try {
    document.querySelectorAll(".nav-item").forEach(function(el) {
      el.classList.toggle("active", el.dataset.page === state.page);
    });
    var main = document.getElementById("mainContent");
    main.innerHTML = "";

    switch (state.page) {
      case "config": renderConfig(main); break;
      case "data": renderData(main); break;
      case "run": renderRun(main); break;
      case "log": renderLog(main); break;
      case "help": renderHelp(main); break;
    }
    var statusLabel = document.getElementById("statusLabel");
    if (statusLabel) {
      statusLabel.textContent = state.running ? "运行中..." : ((state.configPath ? "配置: " + state.configPath.split(/[\\/]/).pop() : "就绪") + (state.undoStack.length ? " [可撤销]" : ""));
    }
  } catch(e) {
    var main = document.getElementById("mainContent");
    if (main) {
      main.innerHTML = '<div style="padding:40px;color:var(--danger)"><b>渲染错误:</b><br><pre style="white-space:pre-wrap;font-size:11px">' + esc(e.message) + '\n\n' + esc(e.stack || "") + '</pre></div>';
    }
  }
}

// ========== 配置编辑页 ==========
function renderConfig(main) {
  buildToolbar(main, [
    { text: "新建", tip: "Ctrl+N", action: newConfig },
    { text: "打开", tip: "Ctrl+O", action: openConfig },
    { text: "保存", tip: "Ctrl+S", action: saveConfig },
    { text: "另存为", action: saveConfigAs },
    { type: "divider" },
    { text: "选择数据文件", action: openData },
    { text: "撤销", tip: "Ctrl+Z", action: undo },
    { text: "重做", tip: "Ctrl+Y", action: redo },
    { type: "spacer" },
    { text: "+ 添加步骤", action: addStep },
    { text: "运行", tip: "Ctrl+R", cls: "run-launch-btn-sm", action: function() { switchPage('run'); } },
  ]);

  const content = el("div", { cls: "content" });

  // 文件信息行
  const infoRow = el("div", { cls: "form-row", style: "margin-bottom:14px" });
  infoRow.appendChild(formField("配置文件名", esc(state.configPath || "未保存"), true));
  infoRow.appendChild(formField("数据文件", esc(state.dataPath || "未选择"), true));
  infoRow.appendChild(formField("行数", String(state.dataRows.length), true));
  content.appendChild(infoRow);

  // 步骤容器
  const stepContainer = el("div", { style: "overflow-y:auto;flex:1" });
  const steps = state.config?.steps || [];
  if (steps.length === 0) {
    var emptyState = buildEmptyState("layers", "暂无步骤", "点击上方「+ 添加步骤」按钮开始，或使用快速模板：");
    var tmplBtn = el("button", { cls: "btn btn-primary", text: "快速开始：NCC 采购模板", style: "margin-top:16px" });
    tmplBtn.onclick = createNccTemplate;
    emptyState.appendChild(tmplBtn);
    stepContainer.appendChild(emptyState);
  } else {
    steps.forEach((step, i) => stepContainer.appendChild(buildStepCard(step, i)));
  }

  content.appendChild(stepContainer);
  main.appendChild(content);

  // 初始化拖拽
  setTimeout(enableDragSort, 50);
}

function buildStepCard(step, i) {
  const expanded = state.currentStepIndex === i;
  const card = el("div", { cls: "step-card" + (expanded ? " active expanded" : "") });
  card.id = "stepCard" + i;

  // 头部
  var header = el("div", { cls: "step-header" });
  header.addEventListener('click', function() { toggleStep(i); });
  header.appendChild(el("span", { cls: "step-number", text: String(i + 1) }));
  header.appendChild(el("span", { text: step.name || "未命名步骤", style: "font-weight:600" }));
  header.appendChild(el("span", { style: "font-size:11px;color:var(--text-muted)", text: step.url || "(无URL)" }));
  header.appendChild(el("span", { cls: "spacer" }));
  header.appendChild(el("span", { cls: "tag tag-field", text: `${(step.fields || []).length} 字段` }));
  header.appendChild(el("span", { cls: "tag tag-action", text: `${(step.actions || []).length} 动作` }));
  // 导入按钮
  var importBtn = el("button", { cls: "btn", style: "font-size:11px;padding:3px 8px", text: "导入" });
  importBtn.title = "从 record.js YAML 文件导入选择器";
  importBtn.onclick = function(e) { e.stopPropagation(); importRecordYaml(i); };
  header.appendChild(importBtn);
  // 复制按钮
  var dupBtn = el("button", { cls: "btn", style: "font-size:11px;padding:3px 8px", text: "复制" });
  dupBtn.title = "复制此步骤";
  dupBtn.onclick = function(e) { e.stopPropagation(); duplicateStep(i); };
  header.appendChild(dupBtn);
  // 验证按钮
  var validateBtn = el("button", { cls: "btn", style: "font-size:11px;padding:3px 8px", text: "验证" });
  validateBtn.title = "打开浏览器检查所有选择器是否有效";
  validateBtn.onclick = function(e) { e.stopPropagation(); validateStepSelectors(i); };
  header.appendChild(validateBtn);
  // 启用/禁用
  var enabledLabel = el("span", { style: "font-size:11px;margin-left:2px" });
  var enabledCheck = el("input", { value: "1" });
  enabledCheck.type = "checkbox";
  enabledCheck.checked = step.enabled !== false;
  enabledCheck.title = "取消勾选可跳过此步骤";
  enabledCheck.onclick = function(e) { e.stopPropagation(); };
  enabledCheck.onchange = function() { step.enabled = enabledCheck.checked; markDirty(); };
  enabledLabel.appendChild(enabledCheck);
  header.appendChild(enabledLabel);
  var delBtn = el("button", { cls: "btn btn-danger", style: "font-size:11px;padding:3px 10px", text: "删除" });
  delBtn.onclick = (e) => { e.stopPropagation(); deleteStep(i); };
  header.appendChild(delBtn);
  card.appendChild(header);

  // 主体
  const body = el("div", { cls: "step-body" });

  // 步骤元信息
  const metaRow = el("div", { cls: "form-row" });
  metaRow.appendChild(buildInput("步骤名称", step.name || "", function(e) { updateStepMeta(i, 'name', e.target.value); }, "flex:2"));
  metaRow.appendChild(buildInput("URL", step.url || "", function(e) { updateStepMeta(i, 'url', e.target.value); }, "flex:3"));
  metaRow.appendChild(buildInput("iframe 选择器", step.iframe || "", function(e) { updateStepMeta(i, 'iframe', e.target.value); }, "flex:1", "可选"));
  body.appendChild(metaRow);

  const subRow = el("div", { cls: "form-row" });
  subRow.appendChild(buildInput("提交按钮选择器", step.submit || "", function(e) { updateStepMeta(i, 'submit', e.target.value); }, "flex:1", "可选"));
  subRow.appendChild(buildInput("提交后等待(ms)", String(step.wait || 0), function(e) { updateStepMeta(i, 'wait', +e.target.value); }, "flex:1", ""));
  body.appendChild(subRow);

  // 字段表格
  body.appendChild(el("h4", { style: "margin:14px 0 8px;font-size:12px;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em", text: "字段映射" }));
  body.appendChild(buildFieldsTable(i, step.fields || []));

  // 动作表格
  body.appendChild(el("h4", { style: "margin:18px 0 8px;font-size:12px;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em", text: "动作列表" }));
  body.appendChild(buildActionsTable(i, step.actions || []));

  card.appendChild(body);
  return card;
}

function buildFieldsTable(stepIdx, fields) {
  const table = el("table", { cls: "fields-table" });
  table.appendChild(thead(["#", "选择器", "Excel列名", "类型", ""]));
  const tbody = el("tbody");
  fields.forEach((f, fi) => {
    const tr = el("tr");
    // 验证结果标记
    var vRes = (state._validationResults && state._validationResults[stepIdx] && state._validationResults[stepIdx].results
      ? state._validationResults[stepIdx].results.filter(function(r) { return r.type === 'field' && r.index === fi; })[0] : null);
    var selTd = tdWithInput(f.selector || "", function(e) { updateField(stepIdx, fi, 'selector', e.target.value); });
    if (vRes) {
      var mark = el("span", { text: vRes.ok ? " ✓" : " ✗", style: "color:" + (vRes.ok ? "var(--success)" : "var(--danger)") + ";font-weight:bold;margin-left:4px" });
      if (!vRes.ok) mark.title = vRes.error || "";
      selTd.appendChild(mark);
    }
    tr.appendChild(el("td", { cls: "w40", text: String(fi + 1) }));
    tr.appendChild(selTd);
    var colTd = el("td");
    var listId = 'columnList_' + stepIdx + '_' + fi;
    var input = el("input", { value: f.column || "", onchange: function(e) { updateField(stepIdx, fi, 'column', e.target.value); }, attrs: { list: listId } });
    colTd.appendChild(input);
    if (state.dataColumns.length > 0) {
      const dl = document.createElement("datalist");
      dl.id = listId;
      state.dataColumns.forEach(c => { const o = el("option"); o.value = c; dl.appendChild(o); });
      colTd.appendChild(dl);
    }
    tr.appendChild(colTd);
    tr.appendChild(tdWithSelect(f.type || "input", ["input", "select", "checkbox", "radio", "file"], function(e) { updateField(stepIdx, fi, 'type', e.target.value); }));
    const delTd = el("td");
    const del = el("button", { cls: "btn btn-danger", text: "×", style: "padding:2px 6px" });
    del.onclick = () => deleteField(stepIdx, fi);
    delTd.appendChild(del);
    tr.appendChild(delTd);
    tbody.appendChild(tr);
  });
  const addTr = el("tr");
  const addTd = el("td", { colspan: "5" });
  // 智能匹配按钮
  if (state.dataColumns.length > 0 && fields.length > 0) {
    var autoMatchRow = el("tr");
    var autoMatchTd = el("td", { colspan: "5" });
    var autoMatchBtn = el("button", { cls: "btn", text: "智能匹配 Excel 列名", style: "width:100%;text-align:center;color:var(--accent)" });
    autoMatchBtn.onclick = function() { autoMapColumns(stepIdx); };
    autoMatchTd.appendChild(autoMatchBtn);
    autoMatchRow.appendChild(autoMatchTd);
    tbody.appendChild(autoMatchRow);
  }
  const addBtn = el("button", { cls: "btn", text: "+ 添加字段", style: "width:100%;text-align:center" });
  addBtn.onclick = () => addField(stepIdx);
  addTd.appendChild(addBtn);
  addTr.appendChild(addTd);
  tbody.appendChild(addTr);
  table.appendChild(tbody);
  return table;
}

function buildActionsTable(stepIdx, actions) {
  const table = el("table", { cls: "fields-table" });
  table.appendChild(thead(["#", "类型", "关键参数", ""]));
  const tbody = el("tbody");
  actions.forEach((a, ai) => {
    const tr = el("tr");
    // 验证结果标记
    var vResA = (state._validationResults && state._validationResults[stepIdx] && state._validationResults[stepIdx].results
      ? state._validationResults[stepIdx].results.filter(function(r) { return r.type === 'action' && r.index === ai; })[0] : null);
    tr.appendChild(el("td", { cls: "w40", text: String(ai + 1) }));
    tr.appendChild(tdWithSelect(a.type || "click", ["click", "click_text", "input", "search_click", "wait", "wait_for", "in_iframe"], function(e) { updateAction(stepIdx, ai, 'type', e.target.value); }));
    var sumTd = tdWithInput(actionSummary(a), function(e) { parseActionSummary(stepIdx, ai, e.target.value); });
    if (vResA) {
      var markA = el("span", { text: vResA.ok ? " ✓" : " ✗", style: "color:" + (vResA.ok ? "var(--success)" : "var(--danger)") + ";font-weight:bold;margin-left:4px" });
      if (!vResA.ok) markA.title = vResA.error || "";
      sumTd.appendChild(markA);
    }
    tr.appendChild(sumTd);
    const delTd = el("td");
    const del = el("button", { cls: "btn btn-danger", text: "×", style: "padding:2px 6px" });
    del.onclick = () => deleteAction(stepIdx, ai);
    delTd.appendChild(del);
    tr.appendChild(delTd);
    tbody.appendChild(tr);
  });
  const addTr = el("tr");
  const addTd = el("td", { colspan: "4" });
  const addBtn = el("button", { cls: "btn", text: "+ 添加动作", style: "width:100%;text-align:center" });
  addBtn.onclick = () => addAction(stepIdx);
  addTd.appendChild(addBtn);
  addTr.appendChild(addTd);
  tbody.appendChild(addTr);
  table.appendChild(tbody);
  return table;
}

// ========== 数据预览页（分页） ==========
function renderData(main) {
  var items = [
    { text: "打开 Excel/CSV", action: openData },
    { text: "返回配置", action: function() { switchPage('config'); } },
    { type: "spacer" },
  ];
  // Sheet 选择器
  if (state.sheetNames && state.sheetNames.length > 1) {
    var selHtml = '<select id="sheetSelector" style="padding:5px 10px;border:1px solid var(--border-glass);border-radius:var(--radius-xs);background:var(--bg-input);color:var(--text-primary);font-size:13px;cursor:pointer" onchange="switchSheet(this.value)">';
    state.sheetNames.forEach(function(name) {
      selHtml += '<option value="' + name + '"' + (name === state.currentSheet ? ' selected' : '') + '>' + name + '</option>';
    });
    selHtml += '</select>';
    items.push({ type: "custom", html: selHtml });
    items.push({ type: "divider" });
  }
  items.push({ text: state.dataRows.length + ' 行, ' + state.dataColumns.length + ' 列', type: "label" });
  buildToolbar(main, items);

  const content = el("div", { cls: "content" });
  const panel = el("div", { cls: "panel panel-full", style: "flex:1" });
  panel.appendChild(el("div", { cls: "panel-header", text: "数据预览 — " + (state.dataPath ? state.dataPath.split(/[\\/]/).pop() : "未选择文件") }));

  const body = el("div", { cls: "panel-body", style: "overflow:auto" });
  if (state.dataRows.length === 0) {
    body.appendChild(buildEmptyState("grid", "请先选择数据文件", "点击上方「打开 Excel/CSV」按钮加载数据"));
  } else {
    // 分页控制
    const totalPages = Math.ceil(state.dataRows.length / state.pageSize);
    const start = (state.dataPage - 1) * state.pageSize;
    const pageRows = state.dataRows.slice(start, start + state.pageSize);

    const pager = el("div", { cls: "pager" });
    const prevBtn = el("button", { cls: "btn", text: "← 上一页" });
    prevBtn.onclick = () => { if (state.dataPage > 1) { state.dataPage--; render(); } };
    prevBtn.disabled = state.dataPage <= 1;
    pager.appendChild(prevBtn);
    pager.appendChild(el("span", { text: `${state.dataPage} / ${totalPages}  (${start + 1}–${Math.min(start + state.pageSize, state.dataRows.length)} / ${state.dataRows.length})` }));
    const jumpInput = el("input", { value: String(state.dataPage) });
    jumpInput.onchange = () => { const p = parseInt(jumpInput.value); if (p >= 1 && p <= totalPages) { state.dataPage = p; render(); } };
    if (totalPages > 1) pager.appendChild(jumpInput);
    const nextBtn = el("button", { cls: "btn", text: "下一页 →" });
    nextBtn.onclick = () => { if (state.dataPage < totalPages) { state.dataPage++; render(); } };
    nextBtn.disabled = state.dataPage >= totalPages;
    pager.appendChild(nextBtn);
    body.appendChild(pager);

    const table = el("table", { cls: "data-table" });
    table.appendChild(thead(state.dataColumns));
    const tbody = el("tbody");
    pageRows.forEach(r => {
      const tr = el("tr");
      state.dataColumns.forEach(function(c) {
        tr.appendChild(el("td", { text: r[c] != null ? String(r[c]) : "" }));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    body.appendChild(table);
  }
  panel.appendChild(body);
  content.appendChild(panel);
  main.appendChild(content);
}

// ========== 运行页 ==========
function renderRun(main) {
  buildToolbar(main, [
    { text: "返回配置", action: function() { switchPage('config'); } },
    { type: "divider" },
    { text: "运行模式:", type: "label" },
    { type: "custom", id: "runMode", html: '<select id="runMode" style="padding:5px 10px;border:1px solid var(--border-glass);border-radius:var(--radius-xs);background:var(--bg-input);color:var(--text-primary);font-size:13px;cursor:pointer"><option value="login" selected>人工登录后填表</option><option value="auto">全自动</option></select>' },
    { type: "spacer" },
    { text: "起始行:", type: "label" },
    { type: "custom", id: "startRow", html: '<input type="number" id="startRowInput" value="' + (state.startRow || 1) + '" min="1" max="' + Math.max(1, state.dataRows.length) + '" style="width:60px;padding:5px 8px;border:1px solid var(--border-glass);border-radius:var(--radius-xs);background:var(--bg-input);color:var(--text-primary);font-size:13px;text-align:center">', tip: "从第几行开始运行" },
    { text: `${(state.config?.steps || []).length} 步骤, ${state.dataRows.length} 行数据`, type: "label" },
  ]);

  var disabled = !(state.config && state.dataPath && !state.running);
  var content = el("div", { cls: "content" });
  var panel = el("div", { cls: "panel panel-full", style: "flex:1" });

  var pheader = el("div", { cls: "panel-header" });
  pheader.appendChild(el("span", { text: "运行日志" }));
  var dot = el("span", { cls: "status-dot" + (state.running ? " running" : "") });
  dot.id = "runStatusDot";
  pheader.appendChild(dot);
  pheader.appendChild(el("span", { cls: "spacer" }));
  var filterErr = el("button", { cls: "btn", text: "筛选错误", style: "font-size:11px" });
  filterErr.onclick = function () { filterErr.classList.toggle("btn-primary"); filterLog("err"); };
  pheader.appendChild(filterErr);
  var copyBtn = el("button", { cls: "btn", text: "复制日志", style: "font-size:11px" });
  copyBtn.onclick = function () { navigator.clipboard.writeText(state.logs.join('\n')); toast("已复制到剪贴板", "success"); };
  pheader.appendChild(copyBtn);
  var clearBtn = el("button", { cls: "btn", text: "清空", style: "font-size:11px" });
  clearBtn.onclick = clearLogs;
  pheader.appendChild(clearBtn);
  panel.appendChild(pheader);

  if (state.logs.length === 0 && !state.running) {
    var emptyDesc = "配置好步骤和数据后，点击下方按钮启动";
    if (state.lastFailedRow) {
      emptyDesc += "（上次运行到第 " + state.lastFailedRow + " 行失败，可设置起始行从此处继续）";
    }
    var empty = buildEmptyState("clock", "就绪", emptyDesc);
    // 如果上次有失败行，自动设置起始行为失败行
    if (state.lastFailedRow && state.startRow === 1) {
      state.startRow = state.lastFailedRow;
    }
    // 大号运行按钮 — 放在空状态中
    var runWrapper = el("div", { style: "margin-top:24px" });
    var bigRun = el("button", { cls: "run-launch-btn", text: "开始运行", id: "btnRun" });
    bigRun.onclick = startRun;
    if (disabled) bigRun.disabled = true;
    runWrapper.appendChild(bigRun);
    empty.appendChild(runWrapper);
    panel.appendChild(empty);
  } else {
    var progressBar = el("div", { id: "runProgress", style: "display:none;margin:0 14px 2px;padding:6px 14px;background:var(--accent-light);border-radius:var(--radius-xs);font-size:12px;color:var(--accent);font-weight:600" });
    panel.appendChild(progressBar);
    var logArea = el("div", { cls: "log-area" });
    logArea.id = "logArea";
    logArea.textContent = state.logs.join('\n');
    panel.appendChild(logArea);
    logArea.addEventListener("scroll", () => {
      const atBottom = logArea.scrollHeight - logArea.scrollTop - logArea.clientHeight < 30;
      state.userScrolledLog = !atBottom;
    });
  }
  content.appendChild(panel);
  main.appendChild(content);
}

// ========== 历史日志页 ==========
function renderLog(main) {
  buildToolbar(main, [
    { text: "返回配置", action: function() { switchPage('config'); } },
    { type: "spacer" },
    { text: "复制日志", action: function() { navigator.clipboard.writeText(state.logs.join('\n')); toast('已复制到剪贴板', 'success'); } },
    { text: "清空日志", action: clearLogs },
  ]);

  const content = el("div", { cls: "content" });
  const panel = el("div", { cls: "panel panel-full", style: "flex:1" });
  if (state.logs.length === 0) {
    panel.appendChild(buildEmptyState("clock", "暂无历史日志", "运行填表任务后将在此显示日志记录"));
  } else {
    const logArea = el("div", { cls: "log-area" });
    logArea.id = "logArea";
    logArea.textContent = state.logs.join('\n');
    panel.appendChild(logArea);
  }
  content.appendChild(panel);
  main.appendChild(content);
}

// ========== DOM 构建辅助函数 ==========
function el(tag, opts) {
  if (!opts) opts = {};
  var e = document.createElement(tag);
  if (opts.cls) e.className = opts.cls;
  if (opts.id) e.id = opts.id;
  if (opts.text) e.textContent = opts.text;
  if (opts.style) e.style.cssText = opts.style;
  if (opts.onclick) e.addEventListener('click', opts.onclick);
  if (opts.value !== undefined) e.value = opts.value;
  if (opts.onchange) e.addEventListener('change', opts.onchange);
  if (opts.disabled) e.disabled = true;
  if (opts.attrs) { for (var k in opts.attrs) { e.setAttribute(k, opts.attrs[k]); } }
  if (opts.readOnly) e.readOnly = true;
  if (opts.html) e.innerHTML = opts.html;
  return e;
}

function thead(columns) {
  const tr = document.createElement("tr");
  columns.forEach(c => {
    const th = document.createElement("th");
    th.textContent = c;
    tr.appendChild(th);
  });
  return tr;
}

function tdWithInput(value, onchangeFn) {
  var td = document.createElement("td");
  var input = document.createElement("input");
  input.value = value || "";
  if (onchangeFn) input.addEventListener('change', onchangeFn);
  td.appendChild(input);
  return td;
}

function tdWithSelect(value, opts, onchangeFn) {
  var td = document.createElement("td");
  var sel = document.createElement("select");
  if (onchangeFn) sel.addEventListener('change', onchangeFn);
  opts.forEach(function(o) {
    var opt = document.createElement("option");
    opt.value = o; opt.textContent = o;
    if (o === value) opt.selected = true;
    sel.appendChild(opt);
  });
  td.appendChild(sel);
  return td;
}

function buildToolbar(main, items) {
  const tb = el("div", { cls: "toolbar" });
  items.forEach(item => {
    if (item.type === "divider") { tb.appendChild(el("span", { cls: "divider" })); }
    else if (item.type === "spacer") { tb.appendChild(el("span", { cls: "spacer" })); }
    else if (item.type === "label") { tb.appendChild(el("span", { style: "font-size:12px;color:var(--text-secondary);font-weight:500", text: item.text })); }
    else if (item.type === "custom") {
      const wrapper = el("span");
      wrapper.innerHTML = item.html;
      tb.appendChild(wrapper);
    }
    else {
      var btn = el("button", { cls: item.cls || "btn", text: item.text });
      if (item.id) btn.id = item.id;
      if (item.disabled) btn.disabled = true;
      if (item.tip) { btn.title = item.tip; }
      if (item.action) btn.addEventListener('click', item.action);
      tb.appendChild(btn);
    }
  });
  main.appendChild(tb);
}

function formField(label, value, readOnly) {
  const fg = el("div", { cls: "form-group" });
  fg.appendChild(el("label", { text: label }));
  const input = el("input", { value: value, readOnly: readOnly });
  if (readOnly) input.style.cssText = "color:var(--text-muted);opacity:0.7";
  fg.appendChild(input);
  return fg;
}

function buildInput(label, value, onchangeFn, flex, placeholder) {
  var fg = el("div", { cls: "form-group" });
  if (flex) fg.style.cssText = flex;
  fg.appendChild(el("label", { text: label }));
  var input = el("input", { value: value });
  if (onchangeFn) input.addEventListener('change', onchangeFn);
  if (placeholder) input.placeholder = placeholder;
  fg.appendChild(input);
  return fg;
}

function buildEmptyState(icon, title, desc) {
  const icons = {
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 22 8.5 12 15 2 8.5"/><polygon points="12 15 22 8.5 22 17 12 23.5"/><polygon points="12 15 2 8.5 2 17 12 23.5"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  };
  const div = el("div", { cls: "empty-state" });
  var svgWrapper = el("span");
  svgWrapper.innerHTML = icons[icon] || icons.layers;
  div.appendChild(svgWrapper);
  div.appendChild(el("div", { cls: "empty-title", text: title }));
  div.appendChild(el("div", { cls: "empty-desc", text: desc }));
  return div;
}

// ========== 使用说明页 ==========
function renderHelp(main) {
  var content = el('div', { cls: 'content', style: 'gap:18px' });

  // ===== 一、工具简介 =====
  content.appendChild(helpCard('工具简介', [
    'Form Filler 是一个浏览器自动填表工具，专为采购人员设计。你只需准备 Excel 数据，工具就会自动打开 NCC 网页，按照你设定的流程逐行填写各环节单据，省去手工重复录入的时间。',
    '核心工作流程：<b>① 用 F12 获取字段选择器 → ② 配置填写步骤 → ③ 加载 Excel 数据 → ④ 一键运行</b>，工具自动完成所有填写工作。'
  ]));

  // ===== 二、NCC 采购全流程概览 =====
  content.appendChild(helpCard('NCC 采购管理全流程', [
    '用友 NCC 采购管理模块的完整业务链条包含 <b>五大核心单据</b>，环环相扣、逐级参照生成。在 NCC 供应链→采购管理菜单下依次操作：'
  ]));
  var flowDiv = el('div', { cls: 'help-fields' });
  flowDiv.appendChild(helpField('1. 请购单',
    '采购流程的起点。部门提出采购需求，填写请购部门、请购人、物料编码/名称、请购数量、需求日期、建议供应商等。请购单审批通过后，可参照生成采购合同或采购订单。'));
  flowDiv.appendChild(helpField('2. 采购合同',
    '与供应商签订采购协议。填写合同编号、供应商、合同类型、有效期、付款条款、合同明细（物料、数量、单价、金额）。合同审批后作为后续采购订单的约束依据。<b>注：不是所有采购都必须有合同，视企业制度而定。</b>'));
  flowDiv.appendChild(helpField('3. 采购订单',
    '正式下达给供应商的采购指令，是采购执行的核心单据。主要信息包括：<br>- <b>订单头：</b>供应商、采购组织、采购员、币种、汇率、付款条件、交货方式<br>- <b>订单明细：</b>每行包含物料编码、数量、含税单价、金额、需求日期、收货仓库'));
  flowDiv.appendChild(helpField('4. 到货单',
    '供应商发货后、货物到达时录入。记录实际到货的物料、数量、批次号、到货日期。到货单是连接采购订单和入库单的中间环节，系统会校验到货数量不能超过订单数量。'));
  flowDiv.appendChild(helpField('5. 入库单',
    '货物验收合格后入库。填写仓库、入库日期、保管员、入库明细（物料、实收数量、批次、货位）。入库完成后库存增加，采购流程闭环。<b>注：入库完成后还需要采购发票和付款结算，届时参照入库单生成。</b>'));
  var flowCard = el('div', { cls: 'help-card' });
  flowCard.appendChild(el('div', { cls: 'help-card-title', text: '整体流程' }));
  var flowBody = el('div', { cls: 'help-card-body' });
  flowBody.appendChild(el('p', { cls: 'help-para', html: 'NCC 采购完整链路：<b>请购单 → 合同 → 采购订单 → 到货单 → 入库单</b>。每个单据都可从前一单据”参照生成”，Excel 数据按此链条逐单填写。下面逐一说明如何在工具中配置各单据的填写。' }));
  flowBody.appendChild(flowDiv);
  flowCard.appendChild(flowBody);
  content.appendChild(flowCard);

  // ===== 三、各单据配置详解 =====
  var stepDetail = helpCard('在工具中配置各环节单据', [
    '<b>通用前提：</b>NCC 表单均在 iframe 内，每个步骤的「iframe 选择器」填写 <code>#mainFrame</code>（以实际 F12 查看到的 iframe id 为准）。以下按五大单据说明每个单据需要配置的步骤和字段。'
  ]);
  var stepGrid = el('div', { cls: 'help-fields' });
  stepGrid.appendChild(helpField('请购单录入',
    '<b>步骤配置：</b>打开请购单新增页面 URL。<br>' +
    '<b>典型字段：</b>请购部门（select）、请购人（input）、请购日期（input）、物料编码（input 或 search_click 搜索选物）、请购数量（input）、需求日期（input）、预算科目（select）、建议供应商（select）。<br>' +
    '<b>提交流程：</b>填完后点击”保存”→”提交审批”，提交按钮选择器按实际 NCC 按钮填写。等待审批通过后才可生成下一环节。'));
  stepGrid.appendChild(helpField('采购合同录入',
    '<b>步骤配置：</b>在合同管理新增页面，可参照请购单生成（用 click 动作选择参照结果）。<br>' +
    '<b>典型字段：</b>供应商（select/input）、合同类型（select）、合同起始日期（input）、合同截止日期（input）、付款条款（select）、合同明细行：物料编码（$物料编码）、数量（$数量）、含税单价（$单价）、税率（select/input）。<br>' +
    '<b>注意：</b>合同明细行通常有多行，每条 Excel 记录填一行明细，配合 click 动作点击”新增行”实现。'));
  stepGrid.appendChild(helpField('采购订单录入',
    '<b>步骤配置：</b>在采购订单新增页面，可从请购单或合同参照生成。<br>' +
    '<b>订单头字段：</b>供应商（select）、采购组织（select）、采购员（input/select）、币种（select）、汇率（input）、付款条件（select）、运输方式（select）。<br>' +
    '<b>明细行字段：</b>物料编码（$物料编码）、数量（$数量）、含税单价（$单价）、需求日期（$需求日期）、收货仓库（select）、行备注（input）。<br>' +
    '<b>提交：</b>保存→提交审批，等待审批通过。'));
  stepGrid.appendChild(helpField('到货单录入',
    '<b>步骤配置：</b>在到货单新增页面，通常”参照采购订单”生成。<br>' +
    '<b>典型字段：</b>订单号（参照选择）、到货日期（input）、到货明细：物料编码、到货数量（$数量）、批次号（$批次号）、生产日期（input）。<br>' +
    '<b>注意：</b>NCC 会检验到货数量 <= 订单数量，Excel 数据请确保数量不超过原订单。保存后提交审批。'));
  stepGrid.appendChild(helpField('入库单录入',
    '<b>步骤配置：</b>在入库单新增页面，参照到货单生成。<br>' +
    '<b>典型字段：</b>仓库（select）、入库日期（input）、保管员（input/select）、入库明细：物料编码、实收数量（$数量）、批次号（$批次号）、货位（select/input）。<br>' +
    '<b>完成：</b>保存→签字确认→库存增加，采购流程闭环。后续发票和付款环节参照入库单处理。'));
  stepDetail.appendChild(stepGrid);
  content.appendChild(stepDetail);

  // ===== 四、Excel 数据格式 =====
  content.appendChild(helpCard('Excel 数据准备', [
    'Excel 第一行是列名（表头），第二行起为数据，每行是采购流程中一个环节的一条记录。推荐为不同环节准备不同的 Excel 和配置。以下是采购订单的示例格式：'
  ]));

  var tableCard = el('div', { cls: 'help-card' });
  var tableBody = el('div', { cls: 'help-card-body' });
  var table = el('table', { cls: 'data-table', style: 'margin:0' });
  table.appendChild(thead(['物料编码', '物料名称', '供应商', '数量', '含税单价', '需求日期', '收货仓库', '备注']));
  var tbody = el('tbody');
  var sampleData = [
    ['MAT-001', '不锈钢管 DN50', '华东钢材有限公司', '50', '128.00', '2026-06-15', '原材料仓', '项目A用料'],
    ['MAT-006', '铜芯电缆 4x10mm', '南方机电设备厂', '300', '35.50', '2026-06-20', '原材料仓', '项目B用料'],
    ['MAT-003', '角钢 50x50x5', '北方管业集团', '200', '18.50', '2026-06-18', '原材料仓', '维修用料'],
    ['MAT-004', '螺栓 M16x80', '华东钢材有限公司', '5000', '0.85', '2026-07-01', '辅料仓', '备品备件'],
  ];
  sampleData.forEach(function(row) {
    var tr = el('tr');
    row.forEach(function(c) { tr.appendChild(el('td', { text: c })); });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  tableBody.appendChild(table);
  tableBody.appendChild(el('p', { cls: 'help-para', style: 'margin-top:12px', html: '以上 <b>4 行 = 4 条采购订单明细</b>。工具逐行执行，每行从步骤 1 走到最后一步，完成后再处理下一行。<b>建议每个环节单独维护 Excel 和配置文件</b>，避免混淆。' }));
  tableCard.appendChild(tableBody);
  content.appendChild(tableCard);

  // ===== 五、关键操作说明 =====
  content.appendChild(helpCard('关键操作说明', [
    '<b>iframe 选择器：</b>NCC 表单几乎都在 iframe 内。用 F12 找到 iframe 元素（Elements 中搜 iframe），取其 id（通常为 <code>mainFrame</code>、<code>ifrContent</code> 或 <code>contentFrame</code>），填入每个步骤的「iframe 选择器」。',
    '<b>搜索选物 (search_click)：</b>在物料编码/物料名称输入框中常用。填写：搜索框选择器、搜索按钮选择器、keyword（可用 $物料名称 从 Excel 读取）、match（匹配结果行的文字）、result_selector（搜索结果行的 CSS 选择器）。',
    '<b>$列名 动态取值：</b>动作参数中以 $ 开头的值，从 Excel 当前行对应列读取。如 keyword=$物料名称 表示从”物料名称”列取值作为搜索关键词。',
    '<b>参照生成：</b>NCC 中”合同参照请购单生成””到货单参照采购订单生成”等参照动作，可通过 <code>click</code> 动作点击”参照”按钮实现，再在弹出选择框中用 <code>search_click</code> 搜索对应单据号定位选择。',
    '<b>select 下拉框：</b>Excel 中填的值必须是选项<b>显示的文字</b>，不是后台编码。如 NCC 显示”原材料仓”，Excel 就填”原材料仓”，即便 option value 是 “01”。'
  ]));

  // ===== 六、获取选择器 =====
  content.appendChild(helpCard('如何获取 NCC 页面元素的”选择器”', [
    '1. 在 Chrome/Edge 中打开 NCC 系统，进入你要操作的单据页面',
    '2. 按 F12 打开开发者工具，点击左上角箭头图标（或 Ctrl+Shift+C）',
    '3. 鼠标悬停到目标元素（输入框、下拉框、按钮），点击选中',
    '4. 在 Elements 面板中右键高亮的 HTML → Copy → Copy selector',
    '5. 粘贴到工具对应输入框中。<b>注意：</b>iframe 内的元素需要在工具中先填好 iframe 选择器'
  ]));

  // ===== 七、运行模式 =====
  content.appendChild(helpCard('两种运行模式', [
    '<b>人工登录后填表 (login) — 推荐。</b>打开浏览器进入第一个步骤的 URL 后暂停，等待你手动登录 NCC。登录完成后点击「继续」按钮，工具开始自动填表。<b>密码不经过工具，在浏览器中手动输入，安全可靠。</b>',
    '<b>全自动 (auto) —</b>直接开始填表，不暂停。适用于 NCC 已记住登录状态、或无需登录的内网环境。'
  ]));

  // ===== 八、注意事项 =====
  content.appendChild(helpCard('注意事项与常见问题', [
    '<b>各环节单独配置：</b>五大单据字段不同，建议为请购单、合同、采购订单、到货单、入库单各自保存一份配置文件和对应的 Excel，工具支持”打开”和”另存为”来切换配置。',
    '<b>网络速度：</b>NCC 页面加载较慢，建议步骤间等待时间设为 <b>2000-3000ms</b>，全局超时设为 <b>60000ms</b> 以上。',
    '<b>数据安全：</b>所有数据在本地处理，不上传任何第三方服务器。人工登录模式下密码不经过工具。',
    '<b>出错自动跳过：</b>某行数据填写失败时，工具会跳过该行继续处理下一行。可在日志中查看具体错误原因。',
    '<b>撤销和重做：</b>配置编辑支持 Ctrl+Z 撤销和 Ctrl+Y 重做，改错了随时回退。',
    '<b>拖拽排序：</b>步骤支持按住头部拖拽调整执行顺序。',
    '<b>测试建议：</b>正式使用前，先用 1-2 条测试数据验证配置正确，确认无误后再批量录入。'
  ]));

  main.appendChild(content);
}

function helpCard(title, paragraphs) {
  var card = el("div", { cls: "help-card" });
  var hdr = el("div", { cls: "help-card-title", text: title });
  card.appendChild(hdr);
  var body = el("div", { cls: "help-card-body" });
  paragraphs.forEach(function (p) {
    var para = el("p", { cls: "help-para", html: p });
    body.appendChild(para);
  });
  card.appendChild(body);
  return card;
}

function helpField(name, desc) {
  var row = el("div", { cls: "help-field-row" });
  var label = el("div", { cls: "help-field-label", text: name });
  var descEl = el("div", { cls: "help-field-desc", html: desc });
  row.appendChild(label);
  row.appendChild(descEl);
  return row;
}
