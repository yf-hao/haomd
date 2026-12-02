# HaoMD CLI Export 实现方案

## 1. 目标

提供跨平台命令行 `haomd`，让用户和其他 AI 智能体能够从终端导出磁盘上的 Markdown 文件。第一阶段支持 Word（`.docx`）和 HTML（`.html`）。命令不打开桌面窗口、不显示文件选择框，也不要求 HaoMD 桌面应用正在运行。

调用方通过普通控制台输出和进程退出码判断结果，不提供 `--json`。

## 2. 已确定的命令约定

```text
haomd export <input.md...> [-T|--type <docx|html>] [-O <output-file>] [--dir <output-directory>] [--force]
```

选项：

| 选项 | 含义 |
| --- | --- |
| `-T`, `--type` | 导出类型，支持 `docx`、`html`；默认 `docx`。 |
| `-O`, `--output` | 单个输入文件的完整输出路径。只允许一个输入文件，不能与 `--dir` 同时使用。 |
| `--dir` | 批量输出目录。所有结果按源文件名生成对应扩展名。 |
| `--force` | 覆盖已存在的目标文件。未指定时遇到同名文件就报错，不弹确认框。 |

### 示例

```bash
# 默认导出为同目录下的 demo.docx
haomd export demo.md

# 指定导出格式
haomd export demo.md -T html
haomd export demo.md --type docx

# 指定单个输出文件
haomd export demo.md -O ./out/demo.docx

# 批量导出到目录
haomd export a.md b.md c.md --dir ./out
haomd export a.md b.md --type html --dir ./site
```

未指定 `-O` 或 `--dir` 时，每个输出文件生成在对应源文件旁边，文件名沿用源文件名并替换扩展名。`-O` 与 `--dir` 互斥；`-O` 仅允许单个输入，避免输出映射不明确。批量任务中若输入文件生成相同目标文件名，应在写文件前检测冲突并报错。

第一阶段输入为已保存到磁盘的 Markdown 文件（`.md`；可评估是否同时接受 `.markdown`）。CLI 不读取桌面应用中的未保存编辑器内容。通配符由 shell 展开；参数解析器也应正确处理带空格和非 ASCII 字符的路径。

## 3. 控制台行为

- 成功输出简短的人类可读信息，例如 `Exported: /path/to/demo.docx`。
- 诊断和错误写入 stderr；不输出 JSON、不等待交互输入。
- 单文件导出成功返回退出码 `0`；参数错误、输入读取失败或导出失败返回非零退出码。
- 批量导出默认继续处理其余文件；每个文件输出一条结果，任意文件失败则最终返回非零退出码，并总结成功与失败数量。
- 不能静默覆盖文件。只有传入 `--force` 才覆盖。
- 先写临时文件，成功后再替换目标文件，避免导出中断留下半成品。

## 4. 现有代码与复用要求

目前导出流程由前端和 Rust 后端共同完成：

- `app/src/modules/export/word/index.ts` 解析 Markdown、读取导出设置、解析模板、收集图片资源并处理 Mermaid，再调用 Tauri 命令。
- `app/src/modules/export/html/index.tsx` 使用 React SSR 生成 HTML，处理思维导图、Mermaid 和图片，并通过 Tauri 文件服务写入文件。
- `app/src-tauri/src/word_commands.rs` 读取结构化 Word payload，生成 `.docx`，并处理模板填充。

CLI 必须复用 Markdown 内容转换规则，避免桌面端和 CLI 各自维护一套正文解析逻辑。第一阶段不渲染 Mermaid、mind 等图表；在 Word/HTML 输出中保留为普通代码块。这样 CLI 不需要捆绑或依赖 Chrome。实现前仍需做 headless 运行验证：当前转换链中存在 DOM、Tauri `invoke`、Tauri 文件服务和桌面设置访问，不能直接在普通进程中调用。

### 推荐架构

1. 把 Word/HTML 导出拆成“纯转换核心”和“运行环境适配层”。纯核心接收 Markdown、源文件路径、导出选项和资源读取器，返回 Word payload 或 HTML 字符串；不直接弹对话框、调用 `window` 或写状态栏。
2. 桌面端继续提供 Tauri 适配层：文件选择、设置读取、文件写入、Rust 命令调用。桌面 UI 的行为保持不变。
3. CLI 提供命令行适配层：从磁盘读取输入、解析 CLI 参数、读取可用的用户级导出设置和模板、写入目标文件、输出状态和退出码。
4. Rust DOCX 打包逻辑从 Tauri 命令入口解耦为可由桌面端和 CLI 共用的核心能力。不能要求 CLI 启动整个桌面 WebView。
5. HTML 的 React SSR 和图片处理要在无窗口环境下运行。CLI 不调用 MindElixir/Mermaid 渲染器，相关 fenced code block 原样保留为代码块；桌面端现有图表渲染保持不变。

实现阶段可以选择将 headless 转换核心作为可复用 TypeScript 包，并将其运行时随 CLI 一并打包；Rust DOCX 核心作为共享库或随 CLI 分发的内部 worker。技术验证需先确定打包方式在 Windows、macOS、Linux 上都能使用，再固定最终产物布局。公开给用户的入口始终是单一的 `haomd` 命令。

## 5. 实现阶段

### 阶段一：CLI 与导出核心技术验证

- 验证 Word 的 Markdown 转换能否在 headless 环境运行，重点检查 DOM 解析、图片和模板。
- 验证 HTML 的 React SSR 和图片处理能否脱离 Tauri WebView 运行；确认 CLI 会保留图表源代码块而不尝试渲染图表。
- 验证 Rust DOCX 生成逻辑能否由桌面命令和独立 CLI 共用。
- 确定跨平台打包后的 `haomd` 与内部 worker/runtime 的布局。
- 若某项高级渲染不能 headless 运行，明确错误或采用与桌面版一致的可控降级，不能另做静默的简化转换。

### 阶段二：参数解析和文件编排

- 实现 `export` 子命令、`-T`/`--type`、`-O`/`--output`、`--dir`、`--force`。
- 验证参数互斥、缺失参数、未知类型、路径扩展名和多文件名称冲突。
- 以 UTF-8 读取 Markdown，按每个输入文件独立建立导出上下文，以便相对图片路径从源文件目录解析。
- 批量处理时逐个报告结果，失败不覆盖成功项，也不提前静默终止全部任务。

### 阶段三：接入 Word 和 HTML

- DOCX：复用 Markdown 转换、导出设置、资源收集、模板解析和 Rust DOCX 打包逻辑。
- HTML：复用现有 SSR 页面、HTML 模板、相对图片和图表处理，并通过本地文件 API 写入。
- `-T` 决定输出格式和扩展名；`-O` 的扩展名与类型冲突时应报明确错误，或按 `-T` 统一扩展名。建议第一版报错，避免悄悄改用户指定路径。
- 对无法支持的依赖（例如需要交互确认的导出选项）提供 CLI 参数或明确报错，不弹 GUI 对话框。

### 阶段四：安装包集成

- 在 macOS、Windows、Linux 的发布流程中构建并捆绑各平台 CLI 产物。
- 安装界面提供可选项“安装命令行工具（haomd）”，并在应用设置中提供之后启用/移除该命令的入口。
- 勾选后安装到当前用户拥有的稳定位置，并让新启动的终端可以通过 `PATH` 直接运行 `haomd`；不要求管理员权限。
- 命令定位内部资源时不依赖当前工作目录。
- CLI 与桌面应用采用同一版本号；桌面端缺席时，CLI 仍可完成本地文件导出。
- 在 Windows 路径和参数处理中特别验证空格、中文路径及反斜杠；macOS 同时验证 Apple Silicon 和 Intel（若仍发布 Intel 包）；Linux 验证发布支持的架构。

### 命令行工具安装选项行为

安装选项不能只显示提示或把二进制放入应用包；启用后必须完成安装、PATH 配置和可用性验证。

1. 安装器显示“安装命令行工具（haomd）”复选框。桌面应用安装与 CLI 安装相互独立；用户可以稍后从设置中启用、更新或移除 CLI。
2. 安装到用户级位置，避免系统级目录和管理员权限：
   - macOS：将 CLI 安装到 HaoMD 管理的用户级目录，并在 `~/.local/bin/haomd` 创建稳定的命令入口。
   - Linux：将 CLI 安装到用户级目录，并在 `~/.local/bin/haomd` 创建稳定的命令入口。
   - Windows：将 CLI 安装到 `%LOCALAPPDATA%` 下 HaoMD 管理的 `bin` 目录，并把该目录加入当前用户的 `PATH`。
3. macOS/Linux 上先检测 `~/.local/bin` 是否已在当前用户 shell 的 PATH 配置中。若没有，安装器以可重复识别的标记追加一条配置；不得重复追加。支持 zsh、bash 常见启动配置；无法识别 shell 时显示需执行的 PATH 配置命令和 CLI 绝对路径，不得报告安装成功但无法调用。
4. 安装后验证目标文件存在、可执行且版本正确。成功时显示安装路径和 `haomd --version` 示例；提示重新打开终端。若桌面应用或 AI 智能体进程是在 PATH 更新前启动的，也提示重启该进程以继承新环境。
5. 升级时原位更新 HaoMD 管理的 CLI 文件或入口，不新增重复 PATH 项。卸载/用户关闭 CLI 选项时，只移除 HaoMD 创建的二进制、链接和带管理标记的 PATH 配置，不删除用户自行创建的文件或改写的配置。
6. 为 AI 智能体提供稳定的 CLI 绝对路径查询方式（例如 `haomd --where`），避免 GUI 启动的 Agent 因未读取 shell 配置而找不到命令。若 Agent 支持配置可执行文件路径，应允许使用该绝对路径。

## 6. 详细实现步骤

以下步骤按依赖顺序执行。每一步完成后再进入下一步；技术验证未通过时先调整架构，不要复制一套桌面端转换规则来绕过问题。

### 步骤 1：固定请求和错误协议

1. 新建 CLI 领域类型，建议放在 `app/src/cli/types.ts`：
   - `ExportType = 'docx' | 'html'`。
   - `ExportRequest` 包含输入路径、输出路径、导出类型、是否覆盖和运行所需设置。
   - `ExportResult` 包含输入路径、输出路径、成功状态和可显示的错误信息。
2. 在 `app/src/cli/exitCodes.ts` 定义稳定退出码：`0` 成功、`2` 参数/用法错误、`1` 文件读取或导出错误、`3` 部分批量失败。
3. 统一输出规则：成功行写 stdout；参数提示和错误写 stderr；终端文案可本地化，但退出码不随语言变化。
4. 外部命令不提供 JSON 输出。若 Bun CLI 与 Rust DOCX worker 之间需要传递结构化 payload，可使用内部 stdin/stdout 协议；该协议不暴露给用户或 Agent。

### 步骤 2：先做 headless 转换验证

1. 检查 `app/src/modules/export/word/markdownToWordModel.ts`、`collectAssets.ts`、`renderDiagramAssets.ts` 使用的 DOM、文件读取、图片和模板依赖；确认 CLI 路径可以跳过图表栅格化。
2. 检查 `app/src/modules/export/html/index.tsx`、`ExportWrapper.tsx`、`imageHandler.ts`、`template.ts` 对 React SSR、MindElixir、Mermaid、Tauri `dirname` 和 `writeFileNoRecent` 的依赖；确认 CLI 路径将 Mermaid/mind 代码块作为普通代码输出。
3. 编写一个仅在临时目录中运行的 headless spike：输入短 Markdown，分别构造 Word payload、HTML 字符串；验证无 Tauri window 时能工作。
4. 逐项验证中文、相对图片、数学公式、front matter 和 Word 模板；另行验证 Mermaid/mind 代码块不被渲染但源代码仍保留。
5. 基于结果确定 CLI 运行时。采用可自包含打包且能复用 TS 导出核心的 Bun CLI；DOCX 生成调用从 Tauri 命令抽出的 Rust 核心/内部 worker。确认发布包能携带 worker/runtime 后再继续。

#### 阶段一验证记录（2026-12-01）

- `markdownToWordModel` 在 Bun 中可直接处理普通中文 Markdown、标题、列表和表格。
- 公式和需要解析原始 HTML 的 Word 内容，在先初始化 `jsdom` 的 DOM 全局后可以生成 Word payload。
- HTML 普通 Markdown 的 React SSR 可以在 `jsdom` 初始化后，通过动态导入 `ExportWrapper` 和 HTML 导出模块完成；静态导入会因 MindElixir 模块顶层读取 `document` 而失败。
- Mermaid 渲染在 `jsdom` 中失败，缺少 SVG `getBBox`；MindElixir 渲染在 `jsdom` 中失败，缺少 `window.matchMedia`，其布局也依赖真实浏览器测量 API。按本方案范围，CLI 保留图表代码块，不渲染它们，因此不引入浏览器依赖。
- 图片收集/内联、Inkscape 探测、导出设置、模板查询、DOCX 写入和 HTML 写入当前有直接 Tauri `invoke` 依赖，需要拆为可注入的运行环境 adapter。
- 结论：Bun + `jsdom` 足以运行普通文档转换与 SSR；不足以绘制图表，但图表绘制已明确排除在 CLI 第一阶段范围之外。CLI 需保留 Mermaid/mind 源代码块，桌面端继续走原有渲染路径。图表浏览器策略不再是阶段门。

### 步骤 3：拆分共享 TypeScript 导出核心

1. 在 `app/src/modules/export/word/index.ts` 中分离纯转换流程与 UI 行为：保存对话框、状态栏、Tauri invoke 和 `window.confirm` 留在桌面 adapter。
2. 提取 Word payload 构造服务，输入为 Markdown、源文件路径、标题和明确的导出选项；输出为 payload 和所需资源。复用 `markdownToWordModel`、`collectWordAssets`、`renderWordDiagramAssets`、`extractFrontMatter`、模板解析和现有命名规则。
3. 将导出设置读取变成可注入输入。桌面 adapter 继续读取当前设置；CLI adapter 读取可访问的用户级设置，并允许后续显式 CLI 参数覆盖默认值。
4. 为 CLI 建立 headless DOM 环境（仅当步骤 2 证明现有转换依赖 DOM 时），初始化必须封装在 CLI 入口，不能污染桌面 WebView 的全局对象。
5. 在 `app/src/modules/export/html/index.tsx` 中把 `prepareExportHtmlContents` 保留为共享页面构造核心；将 Tauri `dirname`、`writeFileNoRecent`、save dialog 和 status callback 移到桌面 adapter。CLI 侧使用 Node/Bun 文件 API 写出返回的 HTML。
6. 桌面端原有 `exportToWord`、`exportToWordAtPath`、`exportToHtml` 和 `exportToHtmlAtPath` 改为调用共享服务，保持已有对话框、状态提示和取消行为。

### 步骤 4：抽出共享 Rust DOCX 核心

1. 在 `app/src-tauri/src/word_commands.rs` 中把 `export_word_docx` 的核心实现提取为不依赖 `AppHandle` 的函数，例如 `export_word_payload(payload, output_path)`。
2. 若模板导出要在 CLI 支持，将模板路径解析与 `AppHandle` 资源目录查询分离：桌面 adapter 使用应用目录；CLI adapter 使用用户级模板目录或显式模板根目录。
3. Tauri `#[tauri::command]` 保留为薄 wrapper，仅负责参数接收并调用共用函数，确保桌面调用协议不变。
4. 新增 Rust 内部 worker/可执行入口读取 payload 和输出路径，调用同一 DOCX 核心。模板、临时目录清理、写入失败和临时输出替换均在核心层统一处理。
5. Worker 不负责解析 CLI flags，也不直接把内部 JSON 输出给终端；CLI 将 worker 的错误转成统一控制台信息和退出码。

### 步骤 5：实现 `haomd export` 命令

1. 新建 `app/src/cli/index.ts` 作为公开入口，`app/src/cli/parseArgs.ts` 负责参数解析，`app/src/cli/exportCommand.ts` 负责导出编排，`app/src/cli/formatOutput.ts` 负责 stdout/stderr。
2. 支持位置参数中的一个或多个 `.md` 输入；支持 `-T`/`--type`、`-O`/`--output`、`--dir`、`--force`、`--help`、`--version`、`--where`。
3. 在写文件前完成全部参数校验：输入存在且为文件；类型只允许 `docx`/`html`；`-O` 只对应单输入；`-O` 与 `--dir` 互斥；输出扩展名必须匹配 `-T`；多个输出 basename 冲突时整批预检失败。
4. 规范化相对路径时以 CLI 当前工作目录解析输入/输出；相对资源路径以每个 Markdown 源文件所在目录解析，不以进程工作目录解析。
5. 默认输出路径为源文件同目录、同 basename、按类型替换扩展名。`--dir` 下也保留 basename；不得自动覆盖已有文件，除非传入 `--force`。
6. 单文件完成后输出 `Exported: <path>`。批量任务逐个执行并汇总；继续处理后续输入，但任一失败最终返回部分失败退出码。
7. 写到目标目录中的临时文件，导出成功后再 rename/replace 为最终文件；失败时删除本次临时文件，不损坏已有目标。

### 步骤 6：实现 CLI 安装生命周期

1. 创建跨平台 `install` 服务，统一负责定位发布包中的 CLI/worker、复制到 HaoMD 管理目录、创建命令入口和验证版本。
2. macOS/Linux：安装真实二进制到稳定的用户目录；`~/.local/bin/haomd` 作为命令入口。PATH 未包含 `~/.local/bin` 时，仅向识别到的 shell 启动文件追加有明确起止标记的一行，并先备份原文件；重复运行不得重复写入。
3. Windows：将 CLI 和 worker 放入 `%LOCALAPPDATA%` 下的 HaoMD 管理目录，幂等地修改当前用户 PATH，不修改系统 PATH。
4. 安装步骤记录哪些文件和 PATH 行由 HaoMD 创建。卸载只删除这些记录对应的文件/标记区段；遇到用户改写过的区段时保留文件并提示人工处理。
5. 增加 `haomd --where` 返回可执行文件绝对路径，`haomd --version` 输出与桌面应用一致的版本。
6. 设置 UI 只调用共享安装服务；成功后显示安装路径和“重新打开终端/重启 Agent”的提示，失败时保留可复制的手动安装命令。

### 步骤 7：打包到各平台发布流程

1. 为 macOS ARM64、macOS x86_64、Windows x64、Linux x64 构建 CLI 和 DOCX worker。架构清单必须与 `.github/workflows/release.yml` 的发布矩阵保持一致。
2. 给 Bun CLI 和 Rust worker 设置一致版本号；将 worker 作为 CLI 内部资源定位，不依赖应用安装目录、用户当前目录或开发机路径。
3. 更新 `app/package.json` 的构建脚本及 Tauri release workflow：构建 CLI/worker、签名/打包并把它们放进各平台安装包可访问的资源目录。
4. 保证安装器可选项默认行为明确；桌面程序即使未安装 CLI 仍可正常启动，CLI 未选中时不改用户 PATH。
5. 在 Release notes 中说明如何启用 CLI、如何确认安装（`haomd --version`）及不重启终端时的绝对路径用法。

### 步骤 8：逐平台验收并记录兼容性

1. 参数验证：缺参数、未知格式、相冲突参数、未知选项、带空格/中文路径、不同 shell 的通配符行为。
2. 格式验证：单文件 docx/html、多个输入、`--dir`、`-O`、同名冲突、已有目标、`--force`、部分失败后退出码。
3. 内容回归：中文、图片相对路径、数学公式、front matter、模板；检查 Mermaid/mind fenced code 在 DOCX/HTML 中以代码形式保留，不渲染成图；比较其他内容/资源完整性。
4. 安装验证：未勾选时无 PATH 改动；勾选后新终端可直接运行；二次安装/升级不重复改 PATH；移除 CLI 后命令消失且用户其他 PATH 内容不变。
5. Agent 验证：从 shell 启动 Agent 和从 GUI 启动 Agent 两种情形分别运行 `haomd --version` 与导出命令；GUI Agent 无法继承新 PATH 时验证 `haomd --where` 的绝对路径配置。
6. 将参数、导出核心、安装器和跨平台打包验证纳入项目 CI；所有平台的产物都通过后才宣称支持该平台。

## 7. 验收标准

- `haomd export demo.md` 默认生成 `demo.docx`。
- `-T html` 和 `--type html` 均生成 `.html`；`-T docx` 和 `--type docx` 均生成 `.docx`。
- `-O` 可将单个输入导出到精确指定的路径；与多输入或 `--dir` 冲突时给出用法错误。
- 多个输入可一次导出到 `--dir`，输出文件名正确；同名冲突和已有目标文件有明确、可预测的处理结果。
- 含中文文本、相对图片、公式、front matter 和当前支持模板的文档可导出；Mermaid/mind 代码块以源代码形式保留，不渲染成图。
- 终端输出可读、成功/失败退出码可靠，整条链路无需文件对话框或其他交互。
- macOS、Windows、Linux 均可选择安装 CLI；启用后在新终端运行 `haomd --version` 成功，不需要用户单独安装运行时。
- 关闭或卸载 CLI 后，HaoMD 创建的命令入口和 PATH 配置被清理，用户自己的配置保留。
- 桌面启动的 AI 智能体可通过继承的 PATH 或 CLI 绝对路径稳定调用命令。

## 8. 不在第一阶段范围内

- 导出当前 GUI 中尚未保存的编辑内容。
- 从 AI Agent API 直接调用内部函数；Agent 通过标准子进程调用 CLI。
- JSON 输出协议。
- PDF、Markdown、Word 导入等额外命令类型。
- CLI 自行打开/管理 HaoMD 桌面应用。
