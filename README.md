# Form Filler - 网页表单自动填写工具

基于 Playwright 的网页表单自动填写工具，支持从 Excel/CSV 读取数据，批量填写网页表单。特别针对企业系统（如用友 NCC）的 iframe 嵌套表单、人工登录后操作等场景设计。

## 安装

```bash
npm install
npx playwright install chromium
```

## 使用流程

### 1. 探测表单结构

用 record 工具打开目标网页，自动抓取所有表单元素：

```bash
node src/record.js <目标网址>
```

示例：
```bash
node src/record.js http://192.168.1.100:8080/ncc/form
```

浏览器打开后按提示操作，最终会打印出检测到的表单字段配置。

### 2. 配置字段映射

将 record 生成的配置填入 `config.yaml`，把每个字段的 `column` 改为 Excel 中对应的列名：

```yaml
# 单页面表单
steps:
  - name: "报销单录入"
    url: "http://你的系统地址"
    iframe: "#mainFrame"      # 如果表单在 iframe 内
    fields:
      - selector: "#applicant"
        column: "报销人"        # Excel 中的列名
        type: "input"
      - selector: "#department"
        column: "所属部门"
        type: "select"
    submit: "#submitBtn"
    wait_after_submit: 3000

# 多步骤流程（同一行数据依次填写多个页面）
steps:
  - name: "步骤1-填写头信息"
    url: "http://系统地址/header"
    fields:
      - selector: "#applicant"
        column: "报销人"
        type: "input"
    submit: "#nextBtn"          # 点击后跳到下一步
    wait_after_submit: 1000

  - name: "步骤2-填写明细"
    url: "http://系统地址/detail"
    fields:
      - selector: "#amount"
        column: "金额"
        type: "input"
    submit: "#saveBtn"
    wait_after_submit: 1000

  - name: "步骤3-提交审批"
    url: "http://系统地址/review"
    fields:
      - selector: "#approver"
        column: "审批人"
        type: "select"
    submit: "#submitBtn"
    wait_after_submit: 2000
```

### 3. 准备数据

在 `data.xlsx` 的第一个 Sheet 中填入数据，第一行为列名：

| 报销人 | 所属部门 | 报销日期 | 报销事由 |
|--------|----------|----------|----------|
| 张三   | 财务部   | 2026-05-20 | 差旅报销 |
| 李四   | 技术部   | 2026-05-18 | 采购设备 |

### 4. 运行

```bash
# 人工登录模式（推荐）：打开浏览器 → 手动登录 → 回车 → 自动填表
npm start -- config.yaml data.xlsx login

# 全自动模式（不需要人工干预）
npm start -- config.yaml data.xlsx auto
```

## 运行模式

| 模式 | 说明 |
|------|------|
| `login` | 打开浏览器后暂停，等待人工登录，按 Enter 后继续填表 |
| `auto` | 全自动运行，直接填表提交 |

## 多步骤流程

每条数据按 `steps` 的顺序依次填写每个步骤，每个步骤可以指定不同的 `url`。提交后自动跳转到下一个步骤的页面。Excel 中所有步骤的字段放在同一行即可。

## 字段类型

| type | 说明 | 示例值 |
|------|------|--------|
| `input` | 文本输入框、textarea | 任意文字 |
| `select` | 下拉选择框 | 选项的文字标签，如"财务部" |
| `checkbox` | 复选框 | "是"/"true"/"1" 勾选，其他不勾选 |
| `radio` | 单选按钮 | 同 checkbox |
| `file` | 文件上传 | 文件的本地路径 |

## 配置项说明

```yaml
# 步骤列表（替代原来的 targets）
steps:
  - name: "步骤名称"
    url: "网页地址"            # 步骤的页面地址
    iframe: "#iframeId"       # 可选，表单所在 iframe 的选择器
    fields:                   # 本步骤要填写的字段
      - selector: "CSS选择器"
        column: "Excel列名"
        type: "input|select|checkbox|radio|file"
    submit: "提交按钮选择器"    # 可选，填完后点击的按钮
    wait: 0                   # 可选，步骤完成后等待时间(毫秒)

browser:
  headless: false           # false=可见浏览器, true=后台运行
  slow_mo: 100              # 操作间隔(毫秒)，模拟人类操作
  locale: "zh-CN"           # 浏览器语言

timeout: 30000              # 全局超时(毫秒)
```

## 数据安全

- 所有数据在本地处理，不会上传到任何第三方服务器
- 人工登录模式下，密码不经过脚本，只在浏览器中手动输入
- 数据文件和配置文件建议不要提交到 Git（已配置 `.gitignore`）

## 测试

项目包含两个测试页面：

```bash
# 简单表单测试
# config.yaml 中 url 指向 test-form.html

# NCC 风格 iframe 表单测试
# config.yaml 中 url 指向 test-ncc/index.html
```

运行 `node create-test-data.js` 生成测试数据。
