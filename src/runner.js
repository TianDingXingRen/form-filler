const { chromium } = require("playwright");
const XLSX = require("xlsx");
const yaml = require("js-yaml");
const fs = require("fs");

function loadConfig(configPath) {
  const raw = fs.readFileSync(configPath, "utf-8");
  return yaml.load(raw, { schema: yaml.DEFAULT_SCHEMA });
}

function loadData(dataPath, sheetName) {
  const workbook = XLSX.readFile(dataPath);
  var sheet;
  if (sheetName && workbook.Sheets[sheetName]) {
    sheet = workbook.Sheets[sheetName];
  } else {
    sheet = workbook.Sheets[workbook.SheetNames[0]];
  }
  return XLSX.utils.sheet_to_json(sheet, { defval: "" });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveTarget(page, stepCfg, _log) {
  var log = _log || console.log;
  if (!stepCfg.iframe) return page;
  try {
    var frame = page.locator(stepCfg.iframe).first().contentFrame();
    if (!frame) throw new Error("iframe contentFrame 返回 null");
    log("  进入 iframe: " + stepCfg.iframe);
    return frame;
  } catch (e) {
    log("  [WARN] 无法进入 iframe: " + stepCfg.iframe + " — " + (e.message || ""));
    return page;
  }

function resolveValue(value, row) {
  if (typeof value !== "string") return value;
  if (value.startsWith("$") && row) {
    const col = value.slice(1);
    return row[col] ?? "";
  }
  return value;
}

async function fillField(target, field, value, _log) {
  var log = _log || console.log;
  if (!field.selector) return;
  if (value === "" || value === null || value === undefined || (typeof value === "number" && isNaN(value))) return;
  const loc = target.locator(field.selector);
  await loc.waitFor({ state: "visible" });
  await loc.scrollIntoViewIfNeeded();

  switch (field.type) {
    case "input":
      await loc.fill(String(value));
      break;
    case "select":
      await loc.selectOption({ label: String(value) });
      break;
    case "radio": {
      const isCheck = ["是", "true", "yes", "1", "√", "✓"].includes(
        String(value).toLowerCase().trim()
      );
      if (isCheck) await loc.check();
      // radio 由浏览器自动取消同组其他选项
      break;
    }
    case "checkbox": {
      const isCheck = ["是", "true", "yes", "1", "√", "✓"].includes(
        String(value).toLowerCase().trim()
      );
      const checked = await loc.isChecked();
      if (isCheck !== checked) {
        isCheck ? await loc.check() : await loc.uncheck();
      }
      break;
    }
    case "file":
      await loc.setInputFiles(String(value));
      break;
    default:
      await loc.fill(String(value));
  }
  log(`  [填] ${field.column} = ${value}`);
}

async function executeAction(target, action, row, _log) {
  var log = _log || console.log;
  switch (action.type) {
    case "input": {
      const val = resolveValue(action.value, row);
      await target.locator(action.selector).fill(String(val));
      log(`  [输入] ${action.selector} <- ${val}`);
      break;
    }
    case "click": {
      await target.locator(action.selector).waitFor({ state: "visible" });
      await target.locator(action.selector).click();
      log(`  [点击] ${action.selector}`);
      break;
    }
    case "search_click": {
      const keyword = resolveValue(action.keyword, row);
      await target.locator(action.search_input).fill(String(keyword));
      log(`  [搜索] 输入关键词: ${keyword}`);

      if (action.search_btn) {
        await target.locator(action.search_btn).click();
        log(`  [搜索] 点击搜索按钮`);
      }

      if (action.wait_result) {
        await target.locator(action.wait_result).first().waitFor({ state: "visible" });
      } else {
        await sleep(1000);
      }

      const resultRow = action.result_selector || "tr";
      const match = resolveValue(action.match, row);
      const rows = target.locator(resultRow);
      const count = await rows.count();
      let found = false;

      for (let i = 0; i < count; i++) {
        const rowText = await rows.nth(i).innerText();
        if (rowText.includes(match)) {
          log(`  [匹配] 找到 "${match}" (第${i + 1}行)`);
          if (action.click_in_row) {
            await rows.nth(i).locator(action.click_in_row).click();
          } else {
            await rows.nth(i).click();
          }
          found = true;
          break;
        }
      }
      if (!found) {
        throw new Error(`搜索结果中未找到包含 "${match}" 的行`);
      }
      break;
    }
    case "click_text": {
      const text = resolveValue(action.text, row);
      const selector = action.selector || "*";
      const el = target.locator(selector, { hasText: text }).first();
      await el.waitFor({ state: "visible" });
      await el.click();
      log(`  [文本点击] "${text}"`);
      break;
    }
    case "wait": {
      const ms = action.ms || 1000;
      await sleep(ms);
      log(`  [等待] ${ms}ms`);
      break;
    }
    case "wait_for": {
      await target.locator(action.selector).waitFor({ state: "visible" });
      log(`  [等待] ${action.selector} 出现`);
      break;
    }
    case "in_iframe": {
      const frame = target.locator(action.iframe).first().contentFrame();
      if (!frame) throw new Error(`无法获取 iframe: ${action.iframe}`);
      log(`  [进入] iframe: ${action.iframe}`);
      for (const sub of action.actions || []) {
        await executeAction(frame, sub, row, log);
      }
      break;
    }
    default:
      throw new Error(`未知动作类型: ${action.type} (step: ${action.name || 'unnamed'})`);
  }
}

async function executeStep(page, step, row, _log) {
  var log = _log || console.log;
  const target = await resolveTarget(page, step, log);
  log(`\n--- ${step.name} ---`);

  for (const action of step.actions || []) {
    await executeAction(target, action, row, log);
  }

  for (const field of step.fields || []) {
    const columnName = field.column;
    if (!(columnName in row)) {
      log(`  [SKIP] 数据中没有列 "${columnName}"`);
      continue;
    }
    const value = row[columnName];
    if (value === "" || value === null || value === undefined) continue;
    try {
      await fillField(target, field, value, log);
    } catch (err) {
      log(`  [ERROR] ${field.column}: ${err.message}`);
      throw err;
    }
  }

  if (step.submit) {
    log(`  -> 提交: ${step.submit}`);
    await target.locator(step.submit).click();
  }
  if (step.wait) {
    await sleep(step.wait);
  }
}

async function run(options) {
  if (!options) options = {};
  const configPath = options.configPath;
  const dataPath = options.dataPath;
  const mode = options.mode || "login";
  const onLog = options.onLog;
  const onPause = options.onPause;
  const startRow = options.startRow || 0;
  const sheetName = options.sheetName;

  // 统一日志函数 — 同时输出到终端和 GUI
  const log = function(msg) {
    const str = String(msg);
    process.stdout.write(str + '\n');
    if (onLog) onLog(str);
  };

  if (!fs.existsSync(configPath)) {
    throw new Error(`配置文件不存在: ${configPath}`);
  }
  if (!fs.existsSync(dataPath)) {
    throw new Error(`数据文件不存在: ${dataPath}`);
  }

  log("加载配置: " + configPath);
  const config = loadConfig(configPath);
  log("加载数据: " + dataPath);
  const rows = loadData(dataPath, sheetName);
  log(`共 ${rows.length} 行数据待处理`);

  const browserConfig = config.browser || {};
  let browser;
  let stopped = false;
  let paused = false;

  // 检查停止
  const checkStop = () => { if (stopped) throw new Error("用户手动停止"); };

  // 检查暂停：如果被暂停则等待恢复
  const checkPause = async () => {
    while (paused && !stopped) {
      await sleep(200);
    }
    checkStop();
  };

  // 暴露控制接口
  options._control = {
    stop: () => { stopped = true; },
    pause: () => { paused = true; },
    resume: () => { paused = false; },
  };

  try {
    browser = await chromium.launch({
      headless: browserConfig.headless != null ? browserConfig.headless : false,
      slowMo: browserConfig.slow_mo != null ? browserConfig.slow_mo : 0,
    }).catch(function(launchErr) {
      if (launchErr.message && launchErr.message.indexOf("Executable doesn't exist") >= 0) {
        throw new Error("浏览器引擎未安装，请运行: npx playwright install chromium");
      }
      throw launchErr;
    });
    const context = await browser.newContext({ locale: browserConfig.locale || "zh-CN" });
    const page = await context.newPage();
    page.setDefaultTimeout(config.timeout || 30000);

    if (mode === "login") {
      const firstStep = config.steps[0];
      if (firstStep && firstStep.url) {
        await page.goto(firstStep.url, { waitUntil: "domcontentloaded" });
      }
      log("\n============================================");
      log("  浏览器已打开，请在浏览器中手动登录");
      log("  登录完成后，请点击 GUI 中的'继续'按钮");
      log("============================================\n");
      if (options.onPause) {
        await options.onPause();
      }
    }

    for (let i = startRow; i < rows.length; i++) {
      checkStop();
      const row = rows[i];
      log(`\n===== 第 ${i + 1}/${rows.length} 行 =====`);

      for (let si = 0; si < config.steps.length; si++) {
        checkStop();
        await checkPause();
        const step = config.steps[si];

        // 跳过禁用的步骤
        if (step.enabled === false) {
          log("  [SKIP] 步骤 \"" + (step.name || si) + "\" 已禁用，跳过");
          continue;
        }

        if (step.url) {
          const isFirstStep = (si === 0);
          const isFirstRow = (i === 0) && (startRow === 0);
          const shouldNav = !(mode === "login" && isFirstRow && isFirstStep);
          if (shouldNav) {
            await page.goto(step.url, { waitUntil: "domcontentloaded" });
          }
        }

        try {
          await executeStep(page, step, row, log);
        } catch (err) {
          if (stopped) {
            log("\n===== 任务已手动停止 =====");
            break;
          }
          // 单行错误跳过继续（默认开启）
          if (config.continue_on_error !== false) {
            log(`  [SKIP] 行 ${i+1} 出错，跳过: ${err.message}`);
            break; // 跳过该行剩余步骤
          }
          throw err;
        }
      }
      if (stopped) break;
    }

    if (!stopped) log("\n===== 全部完成 =====");
  } catch (err) {
    if (err.message !== "用户手动停止") throw err;
  } finally {
    if (browser) await browser.close().catch(function() {});
  }
}

// ========== 选择器验证（dry-run） ==========
async function validateStep(step, browserConfig) {
  if (!browserConfig) browserConfig = {};
  var results = [];
  var browser;
  try {
    browser = await chromium.launch({
      headless: true,
      slowMo: 0,
    });
    var context = await browser.newContext({ locale: browserConfig.locale || "zh-CN" });
    var page = await context.newPage();
    page.setDefaultTimeout(10000);

    if (step.url) {
      await page.goto(step.url, { waitUntil: "domcontentloaded", timeout: 15000 });
    }

    // 进入 iframe
    var target = page;
    if (step.iframe) {
      try {
        var frame = page.locator(step.iframe).first().contentFrame();
        if (frame) { target = frame; }
      } catch (e) {
        results.push({ type: "iframe", selector: step.iframe, ok: false, error: "iframe 未找到: " + e.message });
        return results;
      }
    }

    // 验证字段选择器
    if (step.fields) {
      for (var fi = 0; fi < step.fields.length; fi++) {
        var f = step.fields[fi];
        try {
          await target.locator(f.selector).first().waitFor({ state: "attached", timeout: 5000 });
          results.push({ type: "field", index: fi, selector: f.selector, column: f.column, ok: true });
        } catch (e) {
          results.push({ type: "field", index: fi, selector: f.selector, column: f.column, ok: false, error: e.message.split('\n')[0] });
        }
      }
    }

    // 验证动作选择器
    if (step.actions) {
      for (var ai = 0; ai < step.actions.length; ai++) {
        var a = step.actions[ai];
        var sel = a.selector || a.search_input || a.search_btn;
        if (!sel) { continue; }
        try {
          await target.locator(sel).first().waitFor({ state: "attached", timeout: 5000 });
          results.push({ type: "action", index: ai, selector: sel, actionType: a.type, ok: true });
        } catch (e) {
          results.push({ type: "action", index: ai, selector: sel, actionType: a.type, ok: false, error: e.message.split('\n')[0] });
        }
      }
    }

    // 验证提交按钮
    if (step.submit) {
      try {
        await target.locator(step.submit).first().waitFor({ state: "attached", timeout: 5000 });
        results.push({ type: "submit", selector: step.submit, ok: true });
      } catch (e) {
        results.push({ type: "submit", selector: step.submit, ok: false, error: e.message.split('\n')[0] });
      }
    }

    return results;
  } finally {
    if (browser) await browser.close().catch(function() {});
  }
}

}

module.exports = { run, validateStep };
