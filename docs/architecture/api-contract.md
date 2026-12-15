# 签衡 QianHeng · API 契约（v1）

> 所有类型定义以 `shared/types.ts` 为准；本文档描述端点、鉴权、错误与边界行为。
> Base URL：`/api`。请求/响应均为 JSON（文件上传为 `multipart/form-data`，PDF 导出为 `application/pdf`）。
> 时间格式：ISO 8601 UTC 字符串（`new Date().toISOString()`）。
> 错误格式：非 2xx 响应统一为 `{ "error": { "code": "...", "message": "中文用户可读信息", "details"?: ... } }`。

## 1. 鉴权与安全

- 会话 Cookie：`qh_session`（HttpOnly、SameSite=Lax、Path=/、30 天）。值为随机 token，数据库仅存 SHA-256 哈希。
- 密码：`crypto.scrypt` + 随机盐；禁止明文/可逆存储。
- 所有非 GET/HEAD 的 `/api/*` 请求校验 `Origin`（若存在）与 `Host` 同源；缺失 Origin 的非浏览器请求（curl/测试）允许。
- 登录/注册/体验账号：每 IP 每 15 分钟最多 30 次；`/api/quick-check` 每 IP 每分钟 20 次；体检/导出接口有限流。
- 需要登录的接口在未登录时返回 `401 { error: { code: "UNAUTHENTICATED", message: "请先登录" } }`。
- 资源归属校验：非本人资源一律返回 `404 { code: "NOT_FOUND" }`（不泄露存在性）。
- 体验账号：`POST /api/auth/demo` 每次创建一个隔离的临时用户（`visitor-xxxx@demo.qianheng.local`），并自动生成 3 份演示体检（租房 V1、租房修订版 V2、自由职业合同），互不干扰。体验账号不可修改密码/删除账号（返回 403 `DEMO_ACCOUNT`），其余功能完整可用。

## 2. 公开接口

### GET `/api/health`
→ `HealthResponse`

### GET `/api/meta`
→ `PlatformMeta`（规则数、法条数、条款库数量、示例合同元数据、合同类型元数据）。

### GET `/api/samples`
→ `{ samples: SampleMeta[] }`

### GET `/api/samples/:id`
→ `{ sample: SampleDetail }`；不存在 404 `NOT_FOUND`。示例 id：`rent-shares`、`labor-probation`、`freelance-design`、`prepaid-fitness`、`rent-revised`（用于版本对比演示的修订版，也可作为普通示例）。

### POST `/api/quick-check`
Body：`{ "text": string }`（1–800 字，超出 400 `VALIDATION_ERROR`）。
→ `QuickCheckResponse`。使用与完整分析相同的规则引擎（仅匹配输入文本，不保存）。
- 空文本或纯空白 400。
- 无匹配时 `count: 0, level: "none", matches: []`。

### GET `/api/library?type=&q=`
- `type` 可选：`rent|labor|freelance|prepaid|general`；`q` 可选（最长 60 字，匹配标题/风险条款/解释/标签）。
→ `{ items: LibraryItem[] }`，按合同类型顺序 + sort 排序。

### GET `/api/library/:slug`
→ `{ item: LibraryItem }`；不存在 404。

### GET `/api/public/reports/:token`
→ `{ report: ShareReport }`；未开启分享/不存在 404 `NOT_FOUND`。**不得返回原文、当事人、合同标题、条款原文引用、金额。**
### GET `/api/public/reports/:token/qr`
→ PNG 二维码（内容为 `${origin}/s/${token}`，需登录时前端自行拼接或使用返回的 url；此端点可省略，二维码由前端 `qrcode` 生成）。

### 打印专用（签名 token）
- `POST /api/reviews/:id/print-token`（需登录，归属校验）→ `{ token, expiresAt }`；token 为 HMAC-SHA256 签名的 `reviewId.userId.exp`（base64url）。
- `GET /api/print/reviews/:id?token=...` → `ReviewDetail`（不要求 Cookie，校验签名、归属、过期时间 10 分钟）。

## 3. 账号接口

### POST `/api/auth/register`
Body：`{ email, name, password }`。
- email 合法且 ≤120 字，统一转小写去空格；name 1–30 字；password 8–72 字，至少包含字母与数字。
- 重复邮箱 409 `EMAIL_TAKEN`。
→ 201 `{ user: User }` + Set-Cookie。

### POST `/api/auth/login`
Body：`{ email, password }` → 200 `{ user: User }` + Set-Cookie；错误 401 `INVALID_CREDENTIALS`（统一文案「邮箱或密码不正确」）。

### POST `/api/auth/demo`
无 Body → 200 `{ user: User }` + Set-Cookie（见 §1 体验账号）。

### POST `/api/auth/logout`
清除会话与 Cookie → `{ ok: true }`。

### GET `/api/auth/session`
无需登录，始终返回 200：`{ "user": User | null }`（供前端启动时探测登录态，避免 401 控制台噪音）。

### GET `/api/auth/me`
未登录 401；已登录 `{ user: User }`。

### PATCH `/api/auth/profile`
Body `{ name }` → `{ user: User }`；体验账号允许改名。

### POST `/api/auth/change-password`
Body `{ currentPassword, newPassword }`；体验账号 403 `DEMO_ACCOUNT`。

## 4. 体检接口（需登录）

### GET `/api/reviews`
→ `ReviewListResponse`：当前用户未删除的合同，按 `updatedAt` 降序。字段见 `ReviewSummary`。

### POST `/api/reviews`
支持两种 Content-Type：
1. `application/json`：`{ title?: string, contractType?: "auto"|ContractType, role?: string, text: string, parentId?: string }`
2. `multipart/form-data`：`file`（PDF/DOCX/TXT/MD，≤8MB）+ 同名字段 `title/contractType/role/parentId`。

规则：
- `text` 或文件解析文本：5–60,000 字；过短/为空返回 400 `TEXT_TOO_SHORT` / `TEXT_EMPTY`；超长 413 `TEXT_TOO_LONG`。
- 文件类型不支持 → 415 `UNSUPPORTED_FILE`；文件过大 → 413 `FILE_TOO_LARGE`；PDF 无法提取文字 → 422 `PDF_NO_TEXT`（提示扫描件请粘贴文字）。
- `contractType` 缺省或 `auto` 时自动识别；显式传入时使用指定类型。
- `parentId` 存在时必须属于当前用户且未删除；新记录继承 `rootId`，`version = 同一 rootId 下现有最大版本号 + 1`（避免从旧版本发起修订时产生重复版本号），`parent_id` 记录实际对比的基准版本。不存在/非本人 404。
- 服务端同步执行分析引擎（目标 < 300ms），写入 review/findings/missing_clauses，返回 201 `{ review: ReviewDetail, comparison: Comparison | null }`。若带 `parentId`，`comparison` 为父版本→新版本的对比结果，且 `review.comparison` 同步填充。
- `sourceType`：JSON 默认 `paste`（若 `sampleId` 字段存在则 `sample`），文件上传 `upload`。
- `title` 缺省：`${合同类型简称}合同 · ${月}月${日}日体检`（如「租房合同 · 12月15日体检」）；最长 60 字。

### GET `/api/reviews/:id`
→ `ReviewDetail`（含 findings 按严重度 high→medium→low、estimatedLoss 降序、ruleId 升序；missingClauses 按 high→medium→low；versions 为同一 rootId 的所有版本按 version 升序；comparison 为上一版本→本版本的对比，根版本为 null）。

### PATCH `/api/reviews/:id`
Body `{ title?, shareEnabled? }`。
- `title` 1–60 字。
- `shareEnabled: true` 时若尚无 `shareToken` 则生成 16 字节随机 hex token；`false` 时保留 token 但公开端点返回 404。
→ `ReviewDetail`。

### DELETE `/api/reviews/:id`
软删除（`deleted_at` 置位、`share_enabled=0`）。若存在子版本，则一并软删除同一 root 的所有版本。→ `{ ok: true }`。

### PATCH `/api/reviews/:reviewId/findings/:findingId`
Body `{ status?: FindingStatus }` → `{ finding: Finding }`。校验归属与枚举。

### PATCH `/api/reviews/:reviewId/missing/:missingId`
Body `{ accepted?: boolean }` → `{ missing: MissingClause }`。

### POST `/api/reviews/:id/negotiation`
Body `NegotiationRequest`：`{ findingIds?: string[], tone?: "friendly"|"firm"|"formal", channel?: "wechat"|"email" }`。
- `findingIds` 缺省：所有 `status != resolved` 且 `status != accepted` 的 findings；传入时仅可包含该 review 的 finding id，未知 id 忽略；若最终为空，使用全部 findings。
→ `NegotiationResponse`（服务端确定性生成，口吻/渠道不同模板不同，需包含具体风险点与改法，不虚构律师身份）。

### GET `/api/reviews/:id/compare`
→ `{ comparison: Comparison | null }`（父版本→本版本；根版本返回 null）。

### POST `/api/reviews/:id/share`
Body `{ enabled: boolean }` → `ShareInfo`；`path = /s/${token}`；`url` 用请求 Origin 拼接（无 Origin 时用相对 path 或 Host 拼接）。

### GET `/api/reviews/:id/export.pdf`
→ `application/pdf` 二进制；`Content-Disposition: attachment; filename="qianheng-report-<shortid>.pdf"`。使用本机 Chrome/Chromium 无头打印 `/print/review/:id?token=...` 页面；若浏览器不可用返回 503 `PDF_UNAVAILABLE`（message 提示可用浏览器打印）。首次请求可能需数秒。

## 5. 账户数据与反馈

### GET `/api/account/export`
→ JSON 附件（`Content-Disposition: attachment; filename="qianheng-data-export.json"`）：`{ exportedAt, user, reviews: ReviewDetail[] }`。

### DELETE `/api/account`
Body `{ confirm: "DELETE" }`（JSON）。体验账号 403 `DEMO_ACCOUNT`；真实账号删除用户、会话、合同与 findings（级联）。→ `{ ok: true }` + 清 Cookie。

### POST `/api/feedback`
Body `{ category: "bug"|"idea"|"content"|"other", content: 5–1000 字, email?: email }`（可选登录）→ `{ ok: true }`。

### POST `/api/waitlist`
Body `{ email, plan: "pro"|"team", note?: ≤200 字 }` → `{ ok: true }`；重复邮箱幂等成功。

## 6. 引擎输入输出约定

- `analyzeContract({ text, contractType?: "auto"|ContractType, role? }): AnalysisResult`
  - `statement` 字段统一用于规则说明（旧版 `disclaimer` 字段已更名并兼容读取）；前端展示为「规则说明」而非免责声明。
- `AnalysisResult` 包含：`detectedType`, `detectionConfidence`, `detectionReason`, `score`, `grade`, `summary`, `keyTerms`, `findings`（不含 DB id）, `missingClauses`（不含 DB id）, `meta` 统计（`clauseCount`, `categories`, `estimatedExposure`, `stats`）。
- 规则命中后必须在原文中定位真实存在的 `quote`（连续子串，优先整句/分句，最长约 180 字），`clauseRef` 为所属条款编号（如「第三条」或「第 3 段」），`clauseIndex` 从 0 开始。
- 同一规则在一个合同中只输出一次（取最高权重命中）。
- 严重度与分数：见 `docs/architecture/engine-spec.md`。
- 规则版本号 `RULE_VERSION` 当前为 `2026.12`。

## 7. 关键边界

- 所有 SQL 使用参数化查询；排序字段白名单。
- 上传文件名仅用于取扩展名，不落盘使用原始文件名；解析在内存中完成。
- 日志不得输出密码、Cookie、合同全文；只输出请求方法/路径/状态/耗时。
- 生产静态服务：`dist/` 存在时由 Express 托管，非 `/api` GET 请求回退 `index.html`（`/s/:token`、`/print/review/:id` 同样回退，由前端路由处理）。
