<p align="center">
  <img src="public/brand/logo-mark.svg" width="78" height="78" alt="签衡 QianHeng">
</p>

<h1 align="center">签衡 QianHeng</h1>

<p align="center"><strong>签约之前，先看清每一项风险。</strong></p>

<p align="center">面向中国大众的合同风险体检与协商辅助系统</p>

<p align="center">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-c4472d?style=flat-square">
  <img alt="node" src="https://img.shields.io/badge/node-%3E%3D22.12-1e6b58?style=flat-square">
  <img alt="tests" src="https://img.shields.io/badge/tests-54%20passed-1e6b58?style=flat-square">
  <img alt="e2e" src="https://img.shields.io/badge/e2e-5%20passed-1e6b58?style=flat-square">
  <img alt="typescript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square">
</p>

<p align="center">
  <a href="#quick-start">快速开始</a> ·
  <a href="#screenshots">界面预览</a> ·
  <a href="#features">功能一览</a> ·
  <a href="#architecture">技术架构</a> ·
  <a href="#security">安全与隐私</a> ·
  <a href="#license">许可证</a>
</p>

<p align="center">
  <img src="docs/qa/screenshots/01-landing-hero.png" alt="签衡 QianHeng 首页" width="880">
</p>

> 上传或粘贴合同，逐项获得「风险等级 → 条款定位 → 风险说明 → 法律依据 → 可直接替换的修订文本 → 协商话术」；修订后再次提交，查看安全分变化、已解决风险与仍存风险。

| 项目 | 说明 |
| --- | --- |
| 产品形态 | 全栈 Web 应用（React 19 + Vite 7 前端，Express 5 + SQLite 后端） |
| 合同类型 | 房屋租赁（租客视角）、劳动合同（员工视角）、自由职业 / 服务外包（乙方视角）、培训 / 健身预付式（消费者视角）、通用合同 |
| 规则库 | 68 条风险规则、28 条缺失条款规则、109 条法条引用、48 条条款库条目、5 份示例合同 |
| 规则版本 | `2026.12`（核验基准日 2026-12-14，已纳入 2025–2026 年法规与司法解释） |
| 运行依赖 | Node.js ≥ 22.12；无需外部在线服务或 API Key；PDF 导出需本机安装 Chrome 或 Edge |
| 质量状态 | TypeScript 0 错误；54 项单元 / 接口测试通过；5 条 Playwright 端到端流程通过；安全审计无严重问题；路由级代码分割已完成 |

---

<a id="quick-start"></a>

## 快速开始

```bash
# 1. 安装依赖（Node.js 22.12+）
npm install

# 2. 构建前端并启动生产服务（默认端口 8787）
npm run build
npm start
```

打开 <http://127.0.0.1:8787>。

- **体验路径**：首页点击「免费体检合同」→ 登录页点击 **「进入体验账号」**（免注册，自动生成 3 条示例体检：租房 V1、租房修订版 V2、自由职业合同），可直接查看完整报告、版本对比、协商话术、分享卡与 PDF 导出。
- **提交自有合同**：注册正式账户，在「新建体检」中上传 PDF（文字版）/ DOCX / TXT / MD，或直接粘贴文本。
- **端口配置**：`PORT=8790 npm start`（Windows PowerShell：`$env:PORT=8790; npm start`）。
- **数据重置**：首次启动自动创建 `data/qianheng.db` 并写入条款库种子；重置数据请先停止服务，再运行 `npm run reset:db`。

### 开发与测试

```bash
npm run dev          # 同时启动后端（8787，热重载）与 Vite 前端（5173，/api 代理到 8787）
npm run typecheck    # TypeScript 类型检查
npm test             # Vitest：引擎 / 解析 / API / 回归，共 54 项
npm run test:e2e     # Playwright：5 条端到端流程（自动复用或启动 8787 服务）
npm run verify       # typecheck + 单元测试
node scripts/screenshot.mjs   # 可选：生成 docs/qa/screenshots/ 验收截图
```

> `npm run test:e2e` 复用 8787 上已运行的服务；若未运行则自动执行 `npm start`（需先 `npm run build`）。测试创建临时体验账号与正式账号，不影响正式用户数据；如频繁运行触发登录限流（每 IP 15 分钟 30 次），重启服务即可重置。

<details>
<summary><strong>5 分钟演示路线</strong></summary>

1. **首页**：主视觉、条款快速检测（粘贴条款片段，即时匹配规则库，不保存内容）、信任数字条、服务流程、核心能力、报告样例、条款库、方案与价格、常见问题。
2. **报告样例**：四类示例的分数、风险数量与风险节选由规则引擎实时分析生成，与体验账号中的报告完全一致。
3. **体验账号**：登录页一键进入 → 总览展示 3 条示例体检 → 打开《合租一居室租赁合同（修订版）》（80 分 / B 级）→ 顶部「版本对比」显示 V1（18 分）→ V2（80 分，+62）：已解决 14 项、仍存在 2 项、新增 1 项，并提供条款级差异。
4. **风险清单**：展开任一风险，查看条款原文、风险说明、潜在后果、法律依据（含施行日）、修订建议、可直接替换的条款与协商要点；将状态标记为「已解决 / 协商中 / 接受风险」，刷新后保持。
5. **协商助手**：选择协商事项、口吻（温和沟通 / 坚定协商 / 正式书面）与渠道（微信 / 电子邮件），生成可编辑、可复制、可下载的话术。
6. **分享与导出**：开启「分享」生成脱敏体检卡（含二维码，不展示标题、原文、金额与当事人）；点击「导出 PDF」由本机 Chrome 无头生成 A4 报告。
7. **新建体检与修订版**：在「新建体检」中载入示例或上传自有合同；在报告页点击「上传修订版」，系统自动生成版本对比。
8. **条款库 / 方案与价格 / 设置**：48 条条款库条目支持搜索、筛选、复制稳妥表述；价格页说明「首发体验期全部功能免费开放，无需绑定支付方式」，Pro / 团队版开放候补登记；设置页支持改名、改密、导出 JSON、删除账户与反馈。

</details>

---

<a id="screenshots"></a>

## 界面预览

<p align="center">
  <img src="docs/qa/screenshots/14-report-top.png" alt="合同体检报告" width="880">
</p>

<table>
  <tr>
    <td width="50%">
      <img src="docs/qa/screenshots/05-pricing.png" alt="方案与价格"><br>
      <sub>方案与价格：首屏居中、套餐权益对比与移动端方案切换</sub>
    </td>
    <td width="50%">
      <img src="docs/qa/screenshots/06-library.png" alt="合同条款库"><br>
      <sub>合同条款库：48 条结构化条款，支持筛选与搜索</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/qa/screenshots/15-report-risk-card.png" alt="风险卡详情"><br>
      <sub>风险卡详情：条款原文、风险说明、潜在后果、修订建议与协商要点</sub>
    </td>
    <td width="50%">
      <img src="docs/qa/screenshots/11-wizard.png" alt="新建体检"><br>
      <sub>新建体检：上传文件、粘贴文本或载入示例合同</sub>
    </td>
  </tr>
</table>

> 更多桌面与移动端截图见 [`docs/qa/screenshots/`](docs/qa/screenshots/)。

---

<a id="features"></a>

## 功能一览

| 模块 | 能力 |
| --- | --- |
| 条款快速检测（免登录） | ≤800 字片段，自动判断片段类型并仅匹配对应规则 + 通用规则，避免跨类型误报；最多返回 4 条，不保存内容 |
| 合同体检 | 文本粘贴 / 文件上传（PDF、DOCX、TXT、MD，≤8MB）/ 5 份内置示例；自动识别合同类型与视角，可手动改选；支持指定父版本创建修订版 |
| 风险清单 | 高风险 / 中风险 / 提示分级；条款原文引用（保证为合同原文连续子串）、风险说明、潜在后果、预计风险敞口、法律依据、修订建议、可直接替换的条款、协商要点、规则匹配度 |
| 缺失条款检查 | 每类合同 5–8 项必备未写条款（押金退还、维修责任、试用期录用条件、竞业补偿、修改轮次、验收标准、退费规则等），可采纳 / 忽略 |
| 关键条款抽取 | 自动抽取月租金、押金、租期、试用期、工资、付款节点、知识产权、退款规则、管辖等 5–9 项，未明确的标记提示 |
| 安全分与等级 | 100 分制指数衰减扣分；A ≥85、B ≥70、C ≥50、D <50；摘要自动指出优先处理的两项风险 |
| 状态管理 | 待处理 / 协商中 / 已解决 / 接受风险，持久化到 SQLite，驱动进度条与默认话术范围 |
| 协商话术 | 3 种口吻 × 2 种渠道确定性生成；微信版口语分段，邮件版含主题行与落款占位；正式书面版分条列明依据与修订建议 |
| 修订版对比 | 已解决 / 仍存在 / 新增风险、缺失条款变化、安全分变化、条款级文本差异；从旧版本（如 V1）发起修订时版本号仍按最新版本递增，不产生重复版本 |
| 脱敏分享卡 | 默认关闭；开启后生成随机 128 位 token；公开页仅展示分数、等级、统计、分类分布、优先协商风险的标题 / 说明 / 建议 / 法条，不含标题、原文引用、金额、当事人；可随时关闭，关闭后立即失效 |
| PDF 导出 | 服务端用 `playwright-core` 驱动本机 Chrome / Edge 无头打印独立打印页，A4、中文字体嵌入、分页友好；浏览器不可用时返回 503 并提示使用浏览器打印 |
| 条款库 | 48 条结构化条目：条款原文、风险说明、法律依据（含施行日）、稳妥表述、协商话术；支持类型筛选、关键词搜索、详情页内快速检测 |
| 账户与数据权利 | 邮箱注册 / 登录（scrypt 密码哈希、HttpOnly 会话 Cookie）、体验账号隔离、改名、改密（其他会话失效）、导出全部 JSON、输入 `DELETE` 彻底删除账户、反馈、候补登记 |
| 法务与价格 | 《服务条款》《隐私政策》《规则说明》三份文档；四档方案与权益对比表；全站统一官方语体与咨询渠道（12348 / 12315 / 劳动仲裁） |

### 内置示例合同与预期结果

| 示例 ID | 名称 | 分数 / 等级 | 风险（高/中/提示） | 缺失条款 | 用途 |
| --- | --- | --- | --- | --- | --- |
| `rent-shares` | 合租一居室租房合同 | 18 / D | 16（9/7/0） | 8 | 租房高频风险，V1 基准 |
| `rent-revised` | 合租一居室租房合同（修订版） | 80 / B | 3（0/3/0） | 2 | 对比演示：解决 14 项、保留 R09/R10、新增 R16（代收代付） |
| `labor-probation` | 劳动合同（新媒体运营） | 15 / D | 19（16/3/0） | 8 | 试用期、社保、加班费、竞业、违法解除 |
| `freelance-design` | 品牌设计服务合同 | 16 / D | 16（10/6/0） | 8 | 背靠背付款、无限改稿、知识产权、任意解除 |
| `prepaid-fitness` | 健身私教课程服务协议 | 20 / D | 16（7/9/0） | 8 | 概不退款、七日退款、过期作废、转卡、闭店 |

> 示例合同为教学目的集中设置 8–10 类典型风险条款，因此分数偏低；常规合同通常命中少数规则，安全分多在 70–100 分。

---

<a id="architecture"></a>

## 技术架构

```text
.
├─ index.html / vite.config.ts / tsconfig.json
├─ shared/types.ts              # 前后端共享类型与常量（单一事实来源）
├─ src/
│  ├─ App.tsx / main.tsx        # 路由（React.lazy 路由级代码分割）与全局 Provider
│  ├─ styles/                   # 设计令牌、基础样式、通用组件样式（暖纸 / 墨色 / 朱砂 / 玉青）
│  ├─ lib/                      # API 客户端、AuthContext、Toast、格式化、方案数据
│  ├─ components/ui.tsx         # Logo、ScoreRing、Modal、CopyButton、SeverityBadge 等
│  ├─ marketing/                # 落地页、条款库、方案与价格、法务页、公开导航（marketing.css）
│  ├─ app/                      # 登录、应用外壳、总览、体检向导、设置（app.css）
│  └─ report/                   # 报告页、版本对比、协商面板、分享弹层 / 分享页、打印页（report.css）
├─ server/
│  ├─ index.ts / app.ts         # 入口与全部 API 路由、安全头、静态托管、统一错误处理
│  ├─ engine/                   # 纯离线确定性规则引擎
│  │  ├─ segment.ts / detect.ts # 条款切分、合同类型识别
│  │  ├─ rules/                 # rent / labor / freelance / prepaid / general + 缺失条款
│  │  ├─ analyze.ts / quick.ts / compare.ts
│  ├─ platform/                 # SQLite、鉴权、限流、文件解析、业务仓储、协商话术、打印 token、PDF 渲染
│  ├─ data/                     # 示例合同、条款库种子（内容资产）
│  └─ seed.ts                   # 条款库幂等 upsert
├─ scripts/                     # reset-db.ts、screenshot.mjs
├─ tests/
│  ├─ unit/                     # engine(21) + parse(12) + api(17) + extras(4)
│  └─ e2e/app.spec.ts           # 5 条 Playwright 端到端流程
├─ docs/                        # 架构契约、法律依据清单与验收截图
└─ data/qianheng.db             # 运行时 SQLite（已 .gitignore）
```

### 前端性能与工程优化

- **路由级代码分割**：`src/App.tsx` 使用 `React.lazy` + `Suspense` 按路由加载落地页、条款库、方案与价格、法务、登录、工作台、向导、设置、报告、分享与打印页。首屏 JS 从 602 KB（gzip 185 KB）降至约 **336 KB（gzip 111 KB）**；报告、向导等重页面按需加载。
- **CSS 按路由拆分**：构建产物拆分为 `index`（20 KB）、`app`（41 KB）、`report`（78 KB），落地页无需加载工作台与报告样式。
- **共享基础包**：React、React Router、图标与通用 UI 抽为公共 chunk；示例预览等接口按需请求。
- **文案与结构统一**：全站统一「您」称谓与官方表述，原《免责声明》重构为《规则说明》；术语统一为「协商话术 / 协商助手 / 预计风险敞口 / 规则匹配度」。

### 规则引擎

- **完全离线、确定性**：不依赖外部在线服务或网络，同一输入始终得到同一结果；响应通常在 100ms 内。规则库可审计、法条可追溯、结果可复现。
- **条款切分**：支持 `第X条`、`一、二、`、`1. 2.`、无编号段落四种格式；保留原文偏移，引用落在具体条款。
- **精准匹配与豁免**：每条规则由多条中文正则组成，带权重与负向豁免（如「自然老化由甲方负责维修」不触发「维修全转嫁」）；同一规则只输出一次，取权重最高命中；`quote` 保证为原文连续子串。
- **缺失条款检查**：按合同类型检查「应约定而未约定」的必备条款，含条件触发（如竞业补偿仅在文本出现竞业限制时检查）。
- **评分**：`score = max(15, 100 - round(100 × (1 - e^(-raw/85))))`，风险扣分 high=10 / medium=5 / low=2，缺失条款 high=5 / medium=3 / low=1；`raw = 0` 时为 100 分。
- **版本对比**：按 `ruleId` 对齐风险与缺失项，输出 resolved / persisting / added，并按条款编号 + 文本相似度生成条款级 diff。
- **法规时效**：当前 `RULE_VERSION = 2026.12`，纳入《住房租赁条例》（2025-09-15）、《劳动争议解释（二）》（2025-09-01）、《预付式消费解释》（2025-05-01）、修订后《仲裁法》（2026-03-01）、法释〔2025〕15 号（2025-12-31）、修订《保障中小企业款项支付条例》（2025-06-01）等。全部引用以 [`docs/LEGAL-SOURCES.md`](docs/LEGAL-SOURCES.md) 登记的法规与司法解释为准。

### 数据模型（SQLite）

`users`、`sessions`（仅存 token 哈希）、`reviews`（含 `root_id` / `parent_id` / `version` / `share_token` / 软删除）、`findings`、`missing_clauses`、`library_items`、`feedback`、`waitlist`、`settings`。所有 SQL 参数化；写操作在事务内；WAL 模式 + `foreign_keys=ON`。

---

<a id="security"></a>

## 安全与隐私

- **账号安全**：`crypto.scrypt` + 随机盐 + `timingSafeEqual`；会话 token 为 32 字节随机值，数据库仅存 SHA-256；Cookie `HttpOnly; SameSite=Lax; Path=/; Max-Age=30d`（HTTPS 部署设置 `COOKIE_SECURE=1`）；改密后使其他会话失效。
- **数据隔离**：所有资源端点先做 `user_id + deleted_at IS NULL` 归属校验，越权统一返回 404；体验账号每次创建独立临时用户，7 天未使用自动清理（启动时 + 每小时一次）；体验账号不支持改密与注销。
- **分享脱敏**：公开端点仅返回白名单字段，不返回标题、原文、引用、金额、当事人；关闭分享或删除合同后立即失效。
- **打印 token**：HMAC-SHA256 签名 `reviewId.userId.exp`，10 分钟过期，`timingSafeEqual` 验签并校验归属。
- **上传解析**：仅内存处理、不落盘；限制 8MB / 1 文件；PDF 最多 80 页、12 秒解析超时、提取文本上限；DOCX 先检查 ZIP 条目数与解压后总大小（≤2000 条 / ≤50MB）再解析；扫描件 PDF 提示改用粘贴文本。
- **Web 安全**：同源 Origin 校验、内存限流、安全响应头（`nosniff` / `X-Frame-Options` / `Referrer-Policy` / `Permissions-Policy` / `COOP`）、生产环境 CSP（`default-src 'self'; script-src 'self'; object-src 'none'` 等）、API 响应 `Cache-Control: no-store`；前端无 `dangerouslySetInnerHTML` / `eval` / 本地存储敏感信息；登录后跳转 `next` 仅允许站内相对路径。
- **隐私承诺**：合同仅保存在用户自己的账户中，不用于训练、不做广告追踪；用户可导出全部 JSON、删除单份合同或彻底删除账户（反馈记录解除账户关联）。
- **产品定位与内容规范**：签衡定位为「合同风险体检与协商辅助系统」，不宣称律师事务所或律师身份，不提供诉讼代理；所有报告与条款库标注规则版本与核验基准日；涉及重大交易、人身权益或复杂争议时，建议同步咨询执业律师。全站提供统一咨询渠道：法律服务热线 12348、消费投诉热线 12315、劳动人事争议仲裁。
- **首发体验期无真实支付**：全部功能免费开放，无需绑定支付方式；价格页公示正式收费方案，Pro / 团队版开放候补登记，不收集支付信息。

---

<a id="quality"></a>

## 测试与质量

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | 0 错误 |
| `npm test` | 4 个测试文件、54/54 通过（引擎 21、解析 12、API 17、补充回归 4） |
| `npm run test:e2e` | 5/5 通过：公开站闭环、体验账号完整报告流程（含状态持久化、协商话术、分享脱敏与关闭、PDF 下载）、向导 / 示例 / 修订版对比 / TXT 上传、注册→改密→反馈→导出→删号、移动端无横向滚动与越权 404 |
| 导出 PDF 实测 | 5 页 A4、约 1.3MB、中文可回读；Chrome / Edge 可用时约 2 秒生成 |
| 内容审校 | 法律条号、施行日与禁用表述已逐项核对并完成修正 |
| 安全审计 | 无严重问题；跨用户资源访问统一返回 404；解析资源上限、CSP、Cookie、会话等安全项已处理 |
| 视觉验收 | 桌面 1440px 与移动 390 / 375px 关键页面截图见 `docs/qa/screenshots/`；截图脚本无控制台错误 |
| 文案与结构 | 全站文案统一为官方语体与「您」称谓；原《免责声明》重构为《规则说明》；统一「协商」术语体系；首页示例为引擎实时数据 |

> 测试环境：Node.js 22、npm 10、Chrome。测试使用独立临时数据库或临时账户，不读取正式用户数据。

---

<a id="boundaries"></a>

## 已知边界与路线图

1. **扫描件与图片合同暂不支持 OCR**：支持带文字层的 PDF、DOCX、TXT、MD 与直接粘贴；扫描件 PDF 会提示复制文字或改用其他格式。
2. **审查视角**：规则面向个人 / 弱势方（租客、员工、服务提供方、消费者）；企业 / 机构方视角不在首版范围。
3. **无真实支付**：首发体验期全部免费，Pro / 团队版开放候补登记；正式收费、发票与订单系统为下一阶段。
4. **PDF 导出依赖本机浏览器**：需要 Chrome 或 Edge；不可用时接口返回 503，前端提示改用浏览器打印。
5. **规则引擎而非通用问答系统**：优势是确定性、可解释、零 API 成本；对规则库未覆盖的罕见条款泛化有限，需要持续维护规则库。后续可在用户明确授权、仅发送条款片段的前提下增加可选的语义分析增强层，并保留规则引擎作为基线。
6. **单进程 SQLite 与内存限流**：适合单机 / 小规模部署；多实例或公网高并发部署时需替换为共享数据库与共享限流存储，并在反向代理后配置 `trust proxy`。
7. **示例分数偏低**：示例合同为集中展示典型风险条款而设计，不代表真实合同平均风险水平。

**路线图：**

- **P1**：免费版权益门控与真实支付、OCR 兜底、续租 / 到期提醒、微信登录、邀请奖励、律师审校署名。
- **P2**：律师 / 法律援助转介、仲裁申请书与催款函生成、团队协作与自定义条款底线、语音模拟协商、小程序端。

---

## 开发与贡献

- 环境要求：Node.js ≥ 22.12、npm 10；PDF 导出与端到端测试需要本机 Chrome 或 Edge。
- 本地运行：`npm ci && npm run build && npm start`。
- 代码检查：`npm run verify`（类型检查 + 单元测试）；`npm run test:e2e` 运行端到端流程。
- 提交问题、功能建议或代码改动，请阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。
- 发现安全问题，请按 [`SECURITY.md`](SECURITY.md) 中的私有渠道报告，不要公开提交漏洞细节。

### 公开文档索引

| 文档 | 内容 |
| --- | --- |
| [`docs/architecture/api-contract.md`](docs/architecture/api-contract.md) | API 契约与错误码 |
| [`docs/architecture/engine-spec.md`](docs/architecture/engine-spec.md) | 规则引擎规格与评分口径 |
| [`docs/LEGAL-SOURCES.md`](docs/LEGAL-SOURCES.md) | 法规与司法解释清单 |
| [`docs/qa/screenshots/`](docs/qa/screenshots/) | 桌面与移动端验收截图 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 贡献流程与代码规范 |
| [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | 贡献者行为准则 |
| [`SECURITY.md`](SECURITY.md) | 安全政策与漏洞报告方式 |
| [`CHANGELOG.md`](CHANGELOG.md) | 版本变更记录 |

---

## 规则说明与咨询渠道

签衡报告与条款库依据规则版本 2026.12（核验基准日 2026-12-14）生成，逐项标注法律名称、条号与施行日期。法规更新后，签衡同步修订规则并在产品内标注新版本。完整规则口径见《规则说明》（`/legal/disclaimer`）。

咨询渠道：法律服务热线 12348；消费投诉热线 12315；劳动争议可向劳动合同履行地或用人单位所在地劳动人事争议仲裁委员会申请仲裁。

---

<a id="license"></a>

## 许可证

本项目采用 [MIT License](LICENSE)。

**Copyright (c) 2026 翁成航 (Chenghang Weng)**
