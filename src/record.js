const { chromium } = require("playwright");
const readline = require("readline");
const yaml = require("js-yaml");

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("用法: node src/record.js <目标URL>");
    console.error("示例: node src/record.js https://example.com/form");
    process.exit(1);
  }

  console.log("启动浏览器，请在页面上操作表单...");
  console.log("操作完成后，在终端输入 'done' 并回车生成配置模板。\n");

  let browser;
  try {
    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({ locale: "zh-CN" });
    const page = await context.newPage();

    await page.goto(url, { waitUntil: "domcontentloaded" });

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    await new Promise((resolve) => {
      rl.question("输入 'done' 完成记录: ", (answer) => {
        if (answer.trim().toLowerCase() === "done") resolve();
        else {
          console.log("输入 'done' 完成记录:");
          rl.close();
          resolve();
        }
      });
    });

    const formElements = await page.evaluate(() => {
      const elements = [];
      const seen = new Set();

      document.querySelectorAll("input, select, textarea, button").forEach((el) => {
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute("type") || "").toLowerCase();
        const name = el.getAttribute("name") || el.getAttribute("id") || "";
        const placeholder = el.getAttribute("placeholder") || "";
        const selector =
          el.id
            ? `#${el.id}`
            : el.name
              ? `[name="${el.name}"]`
              : "";

        if (selector && !seen.has(selector)) {
          seen.add(selector);
          let fieldType = "input";
          if (tag === "select") fieldType = "select";
          else if (type === "radio") fieldType = "radio";
          else if (type === "checkbox") fieldType = "checkbox";
          else if (type === "file") fieldType = "file";
          else if (type === "submit" || (tag === "button" && type === "submit"))
            fieldType = "submit";

          elements.push({ selector, tag, type: fieldType, name, placeholder });
        }
      });

      return elements;
    });

    console.log(`\n检测到 ${formElements.length} 个表单元素:\n`);

    const fields = [];
    for (const el of formElements) {
      if (el.type === "submit") continue;
      const desc = el.placeholder || el.name || el.selector;
      console.log(`  [${el.type}] ${el.selector}  (${desc})`);
      fields.push({
        selector: el.selector,
        column: el.placeholder || el.name || "",
        type: el.type,
      });
    }

    const submitEl = formElements.find((e) => e.type === "submit");
    const submitSelector =
      submitEl?.selector || '[type="submit"], button[type="submit"]';

    const output = {
      steps: [
        {
          name: "我的表单",
          url: url,
          fields: fields,
          submit: submitSelector,
          wait: 2000,
        },
      ],
    };

    console.log("\n===== 生成的配置模板 (YAML) =====");
    console.log(yaml.dump(output, { lineWidth: -1, noRefs: true }));
    console.log("\n将以上 YAML 内容复制到 config.yaml 即可使用。");
  } catch (err) {
    console.error("record failed:", err.message);
  } finally {
    if (browser) await browser.close();
  }
}

main();
