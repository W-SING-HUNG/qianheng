# 贡献指南

感谢关注签衡 QianHeng。本项目采用前后端分离架构，使用 TypeScript、React、Express 与 SQLite。

## 本地开发环境

- Node.js ≥ 22.12、npm 10
- PDF 导出与端到端测试需要本机安装 Chrome 或 Edge

```bash
npm ci
npm run build
npm start
```

服务默认运行在 `http://127.0.0.1:8787`。开发模式可使用 `npm run dev`。

## 提交前检查

```bash
npm run verify       # 类型检查 + 单元/接口测试
npm run test:e2e     # 端到端流程（需要 Chrome）
```

## 代码规范

- TypeScript 严格模式，前后端共享类型放在 `shared/types.ts`。
- 样式使用设计令牌与现有类名前缀：`mk-`（公开站）、`ap-`（工作台）、`rp-`（报告）。
- 用户可见文案使用官方语体与「您」称谓，不使用免责式措辞。
- 新增或修改风险规则时，同步补充 `tests/unit/engine.test.ts` 用例；引用法律条文时，在 `docs/LEGAL-SOURCES.md` 中登记法规名称、条号与施行日。
- 不要提交数据库文件、会话密钥、个人数据或 `.env` 文件。

## 提交与合并请求

- 提交信息使用 `feat:`、`fix:`、`docs:`、`test:`、`chore:` 等前缀。
- 合并请求中说明改动原因、影响范围与验证结果。
- 涉及安全问题的改动请按 `SECURITY.md` 的私有渠道报告，不要公开提交漏洞细节。
