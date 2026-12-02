# HANDOFF — FastGPT 懒猫打包 4.17.6

本文件用于交接：记录 4.15.1 → 4.17.6 升级做了什么、当前状态、未决问题、以及下次升级怎么走。
日常维护说明看 [README.md](./README.md)，本文档只记录**状态与决策**。

最后更新：2026-12-02（上游基线 tag `v4.17.6`）

---

## 1. 当前状态

| 项 | 值 |
| --- | --- |
| 打包版本 | FastGPT **4.17.6**（`lazycat/package.yml`） |
| 上游基线 | tag `v4.17.6`（`ac8eff65c`，2026-11-26） |
| 上游最新正式 tag | `v4.17.6`（`origin/main` 已进入 4.18.0 阶段，未发版） |
| 主应用 ACR 源 | `crpi-sboagovpd8ni9xzn.cn-hangzhou.personal.cr.aliyuncs.com/mint13/fastgpt-fastgpt-app:lazycat-oidc-4.17.6-amd64` |
| LPK 产物 | `lazycat/cloud.lazycat.app.fastgpt-v4.17.6.lpk` |
| 本地分支 | `main`，基于 `v4.17.6` rebase（8 个懒猫提交） |
| 备份分支 | `backup/lazycat-4.17.3`（4.17.3 完整状态）、`backup/lazycat-v4.15.1`（`dd4e7d535`） |
| 验证状态 | `lzc-cli project lint` 通过；`typecheck` 零错误；懒猫相关单测 8 + 68 全通过；**已在盒子 `mint` 完成真机安装 + 冒烟测试**（就地升级、OIDC 登录、MinIO 建桶、code-sandbox JS/PY，见 3.2） |
| 真机地址 | https://fastgpt.mint.heiyu.space （已安装并在运行，就是本仓库打出的这个 LPK） |
| 商店状态 | 4.17.6 已提审（2026-12-02），等待审核结果 |

### 本机工具链

```bash
export PATH="$HOME/.local/bin:$PATH"   # pnpm 通过 corepack 装在这里，10.33.4
pnpm --version          # 10.33.4
lzc-cli --version       # 2.0.10-beta.2
node --version          # v24.21.0
docker version          # 29.8.1（rootless）
```

`pnpm` 未全局安装，首次需 `corepack enable --install-directory ~/.local/bin`。
注意：仓库根 `postinstall` 会调 `pnpm gen:theme-typings && pnpm run build:sdks`，
若 PATH 里没有 pnpm 会报 `sh: 1: pnpm: not found`，需手动 `pnpm run build:sdks`。

---

## 2. 本次升级做了什么（6 个提交）

```
ef4c596b8 Revert "fix(lazycat): restore usage block accidentally commented out in 4218220f1"
d791cca00 docs(lazycat): add HANDOFF for 4.17.3 packaging
02c4ed93b fix(lazycat): restore usage block accidentally commented out in 4218220f1
86fa296d0 docs(lazycat): correct MCP server removal version and record evidence
4218220f1 fix(lazycat): drop redundant S3 bucket bootstrap from setup_script
567c6b7e7 chore(lazycat): drop fastgpt-mcp-server service
00eb7d8c8 chore(lazycat): upgrade packaging layer to FastGPT 4.17.3
```

### 2.1 上游快进（`00eb7d8c8`）

`git merge --ff-only origin/main`，从 `a0aec83f2`（v4.15.1）到 `ce153e1b8`（4.17.3），506 个提交。

### 2.2 懒猫 OIDC 登录补丁重放

上游把登录页重构成 `LoginContainer` + `LoginMethodSelection` + `LoginFormPanel` + `useLoginMethods`，
`FormLayout.tsx` 退化成纯布局壳（**不能再往里塞 OAuth 列表**），所以入口改为扩展 `getLoginMethodItems`。

**新增文件（5 个，上游没有）**

| 文件 | 作用 |
| --- | --- |
| `packages/service/support/user/lazycatOidc.ts` | 核心：读 `LAZYCAT_AUTH_OIDC_*`、拼 redirect_uri、换 token、拉 userinfo、建号建团队 |
| `packages/service/test/support/user/lazycatOidc.test.ts` | 8 个用例 |
| `projects/app/src/pages/api/support/user/account/lazycat/oidc/config.ts` | GET 公开配置 |
| `projects/app/src/pages/api/support/user/account/lazycat/oidc/callback.ts` | GET 回调，换 token → 建会话 → setCookie → 302 |
| `projects/app/test/api/support/user/account/lazycatOidcCallback.test.ts` | 1 个用例 |

**修改的上游文件（10 个，升级时必须逐个重放）**

| 文件 | 改动 |
| --- | --- |
| `packages/global/openapi/support/user/account/login/api.ts` | 新增 `LazycatOidcConfigResponseSchema`、`LazycatOidcCallbackQuerySchema` + 对应 type |
| `packages/global/openapi/support/user/account/login/index.ts` | 新增两条 OpenAPIPath（`/support/user/account/lazycat/oidc/{config,callback}`） |
| `packages/web/i18n/{en,zh-CN,zh-Hant}/login.json` | 新增 `lazycat_login`、`lazycat_oidc_error`（按字母序插入） |
| `projects/app/src/web/support/user/api.ts` | 新增 `getLazycatOidcConfig()` |
| `projects/app/src/web/support/user/login/utils.ts` | `LoginMethodItem` 加第三分支 `type: 'lazycat'`；`LoginMethodLabels` 加 `lazycat`；`getLoginMethodItems` 新增 `lazycat?` 参数并**排在最前** |
| `projects/app/src/pageComponents/login/LoginForm/useLoginMethods.ts` | `useEffect` 拉配置；`startLogin` 加 `if (method.type === 'lazycat')` 分支（拼 authUri 授权链接 + `router.replace(url,'_self')`） |
| `projects/app/src/pageComponents/login/LoginForm/LoginForm.tsx` | `useMount` 开头读 `?lazycat_oidc_error` 弹 toast 并 shallow 清 query |
| `projects/app/test/web/support/user/login/utils.test.ts` | 补 `lazycat: 'Lazycat'` label + 2 个用例 |

### 2.3 打包层改造

- **`Dockerfile.lzc` 整段对齐上游 v4.17.3 debian-slim 版**：`node:24-bookworm-slim`（上游 4.15.1 是 alpine）、`apt-get install curl ca-certificates procps`、清理规则改成 `typescript@*` + `*-linux-x64-musl@*`、新增两行运行时校验（liteparse wasm 文件存在、`require('/app/worker/node_modules/@fastgpt-sdk/anydoc')`）。
  与上游 `projects/app/Dockerfile` 的差异**只剩 3 处 `FROM docker.m.daocloud.io/library/node:24-bookworm-slim` + 1 行注释**。
- **删除 `setup_script` 里的 `cat > /app/data/config.json`**：从 v4.15.0（commit `4ee790dbe`）起社区版配置迁移到环境变量，`config.json` 不再被读取，是死代码。对应配置改为环境变量 `DATASET_PARSE_MAX_PROCESS` / `VECTOR_MAX_PROCESS` / `QA_MAX_PROCESS` / `VLM_MAX_PROCESS` / `HNSW_EF_SEARCH` / `HNSW_MAX_SCAN_TUPLES`。
- **删除 `setup_script` 里的 S3 建桶 node 脚本**（`4218220f1`）：主应用是 Next standalone 产物，`@fastgpt-sdk/storage` 被打进 server chunk，不在 `/app/node_modules`，`require('@fastgpt-sdk/storage')` 必然 `MODULE_NOT_FOUND` 导致 fastgpt-app 启动即 panic。建桶本就由启动时 `initS3Buckets()` 完成。**这是真机部署踩到的第一个坑。**
- **环境变量修正**：`DB_MAX_LINK` 5→20、`AGENT_ENGINE` `default`→`fastAgent`（enum 只允许 `fastAgent`/`piAgent`，旧值会启动失败）、删 `TOKEN_KEY`（4.17.3 代码中已无引用）、新增 `CSRF_ENABLED`、清理 5 个废弃沙盒变量、补 9 个新沙盒变量。
- **依赖镜像**：code-sandbox `v4.15.1`→`v4.17.0`、plugin `v1.0.0`→`v1.1.4`、aiproxy `v0.6.5`→`v0.7.5`。

### 2.4 移除 MCP Server（`567c6b7e7`）

删掉了 `fastgpt-mcp-server` service、`domain_prefix: mcp` upstream、`SSE_MCP_SERVER_PROXY_ENDPOINT`、`NO_PROXY` 中的条目、`sync-official-images.sh` 的镜像行。
**这个决定目前有争议，见第 3 节。**

### 2.5 4.17.3 → 4.17.6 的增量（2026-12-02）

上一轮把 8 个懒猫提交直接压在上游 `ce153e1b8` 之上，所以这次不能 `merge --ff-only`，改成了 **`git rebase v4.17.6`**：懒猫 8 个提交被重放到 tag `v4.17.6` 上，工作树结果与「在 v4.17.6 上重新打补丁」等价。差异范围 24 个提交（4.17.4/4.17.5/4.17.6 各一次版本 bump + 一批 fix，无新 feature）。

**补丁重放：上游只动了 10 个被改文件里的 3 个，且 rebase 全部自动合并无冲突。**

| 文件 | 上游这轮的改动 | 处理 |
| --- | --- | --- |
| `projects/app/src/web/support/user/login/utils.ts` | `resolveAutoLoginProvider` 重写：`canWecomTerminalAutoRedirect` → `wecomLoginAutoRedirect`，WeCom 优先判断 | 自动合并；懒猫分支（`type: 'lazycat'` / `getLoginMethodItems` 的 `lazycat?` 参数）不受影响 |
| `projects/app/src/pageComponents/login/LoginForm/LoginForm.tsx` | 输入法回车保护（`isComposing` / `keyCode 229`） | 自动合并，与本文件里的 `?lazycat_oidc_error` toast 共存 |
| `packages/web/i18n/zh-CN/login.json` | root 密码 placeholder 文案 | 自动合并 |
| `lazycatOidc.ts` / openapi 契约 / `useLoginMethods.ts` / `web/support/user/api.ts` | 未变动 | 无需处理 |

**唯一需要手改的一处**：`lazycat/oidc/callback.ts` 里的埋点。上游把 `pushTrack.login` 收窄为账号级事件（`PushTrackUserType`：只允许 `uid`，`teamId`/`tmbId` 声明为 `never`），旧的 `teamId`/`tmbId` 会 typecheck 报错，已移除。

**依赖镜像**（`deploy/version/main/args.json` 对比，三个 tag 均已确认在阿里云仓库可拉）：

| 镜像 | 4.17.3 | 4.17.6 |
| --- | --- | --- |
| fastgpt-code-sandbox | v4.17.0 | **v5.0.0**（`env.ts` 与旧版完全一致，仅镜像行为升级） |
| fastgpt-plugin | v1.1.4 | **v1.2.0** |
| aiproxy | v0.7.5 | **v0.7.7** |

**环境变量 / 行为变化**：

- `MARKETPLACE_URL` 默认值 `v2` → `v3`，manifest 里写死的旧地址已改为 `https://v3.marketplace.fastgpt.cn`。
- **`DEFAULT_ROOT_PSW` 已从代码中删除**（4.17.3 起）：root 初始密码固定 `123456`、`status` 记为 `inactive`，首次密码登录走激活改密；重启不再覆盖密码。历史库中 root 无 `status` 的会被置为 `inactive`，同样需激活一次。**这个账号状态只影响密码登录**，懒猫 OIDC 登录只校验 `forbidden`，不受影响。
  因此 manifest 删掉了 `DEFAULT_ROOT_PSW`，`lzc-deploy-params.yml` 清空为 `params: []`（原来那个 `root_password` 参数已经没有作用）。
- 新增（默认值即可，manifest 里显式写出以保持一致）：`AUXILIARY_GENERATION_SHOW_RUN_DETAIL`、`AGENT_SANDBOX_CPU_OVERCOMMIT_FACTOR`、`AGENT_SANDBOX_MEMORY_OVERCOMMIT_FACTOR`。
- `AGENT_SANDBOX_MAX` 不再回退读取 `AGENT_SANDBOX_MAX_EDIT_DEBUG`（manifest 本来就没设这个旧变量）。

**Dockerfile.lzc**：重新对齐 `projects/app/Dockerfile`，差异**只剩 3 处 `FROM docker.m.daocloud.io/library/node:24.22.1-bookworm-slim`**。这轮上游新增的两行必须保留：

- `RUN pnpm --filter @fastgpt/workflow-core build`（builder 阶段）。
- runner 阶段复制并自检 `scripts/dist/reset-root-password.cjs`（root 密码重置 CLI，配套 4.17.3 起的激活机制）。

上游把 Node 基础镜像钉到 `24.22.1`（CVE-2026-111497），本地开发机仍是 24.21.0，所以 `pnpm` 会打「Unsupported engine」WARN，不影响构建。

---

## 3. 未决问题

### 3.1 【重要】MCP Server 移除可能导致存量 SSE 用户升级后中断

**状态：已决定先不恢复，提交审核看用户反馈。**

上游从 **v4.17.0** 起不再在 `deploy/version/main/{args.json,docker-compose.template.yml}` 里编排 `fastgpt-mcp-server`（移除提交 `92335ba31` `docs: finalize V4.16 deployment and release notes (#7627)`，v4.16.2 及以前都有）。

对**已经在用 SSE MCP** 的用户，升级后这条链路三个环节全断：

| 环节 | 升级前 | 升级后 |
| --- | --- | --- |
| 子域名 `mcp-<AppDomain>` | `domain_prefix: mcp` → `fastgpt-mcp-server:3000` | upstream 已删，域名不解析 |
| `fastgpt-mcp-server` 容器 | 存在，`app.get('/:key/sse')` | 服务已删 |
| `feConfigs.mcpServerProxyEndpoint` | 有值 | `undefined` → UI 的 SSE tab 显示 `dashboard_mcp:not_sse_server` |

客户端配置的是 `https://mcp-<AppDomain>/<key>/sse`，升级后直接连不上。

**官方用户也一样中招**：官方 compose 模板把服务删了，用户「更新 tag 然后 `docker-compose up -d`」服务就静默消失，且**所有升级说明（4170/4171/4172/4173.mdx）一个字都没提**。

**判断：这大概率是模板瘦身的误伤，不是有意弃用。** 证据：

1. 提交信息是 `docs: finalize ... deployment and release notes`，定位是文档收尾，不是 feature removal。
2. `projects/mcp_server/` 在上游主干仍积极维护：最新 `cec8b279a`（2026-10-16，比 v4.17.2 tag 还新），加了身份代理、QPM 限频、流式错误增强。
3. `SSE_MCP_SERVER_PROXY_ENDPOINT` 在 v4.17.3 **仍被读取**（`projects/app/src/env.ts:8`、`projects/app/src/service/common/system/index.ts:145`、`projects/app/.env.template:47`），从没标 deprecated。
4. `projects/app/src/pageComponents/dashboard/mcp/usageWay.tsx` 的 SSE tab **还在**。
5. `document/content/guide/build/publish/mcp_server.mdx:14` 仍写着「私有化部署还可以通过独立的 MCP Server 服务提供兼容的 `SSE` 协议」，`:130-155` 仍在教用户手动加这个容器；`document/content/self-host/deploy/docker.mdx:238` 仍在列 3003 端口。

**如果决定恢复，成本很低**：服务端 API 契约在 v4.14.23 → v4.17.3 之间**零变化**
（`GET /support/mcp/server/toolList?key=` → `Tool[]`、`POST /support/mcp/server/toolCall` → `string`），
所以继续用 `fastgpt-mcp_server:v4.14.23` 镜像即可，不需要重新构建。

恢复方式：`git revert 567c6b7e7`（会带回 service + upstream + env + 脚本行），然后重跑 `sync-official-images.sh`（需重新同步 mcp_server 镜像）并重新打包。

**注意：即使恢复 SSE，MCP 的调用行为也已变化**（上游改的，无法规避）：

- 每次调用都重新校验应用读权限（原来只校验 key 绑定关系）。发布者权限被收回后，工具调用会开始 403。
- 新增 `assertMcpTeamUsable`：团队/用户在注销流程中时直接拒绝。
- 新增 `assertTeamFrequencyLimit({ type: LimitTypeEnum.chat })`：团队对话 QPM 限频。
- 新增 `prepareWorkflowFileQuery`：`fileUrlList` 受文件数量/大小限制约束。

替代入口（升级前就已可用，不受影响）：`https://<AppDomain>/api/mcp/app/<key>/mcp`（Streamable HTTP，`ca8adbbf9` 起就有）。

### 3.2 真机验证（2026-12-02，4.17.6 已验）

已在本机懒猫盒子 `mint`（地址 https://fastgpt.mint.heiyu.space）用正式 LPK 完成一次安装 + 冒烟测试。
安装时发现盒子里**已有上一轮 4.17.3 的旧数据**（应用「长字幕反思翻译机器人」创建于 2026-10-18、root 用户 `status: active`），
所以这次等效于「旧版本就地升级」，比全新安装更有参考价值。

实测结果：

| 项 | 结果 | 证据 |
| --- | --- | --- |
| 9 个服务启动 | ✅ 全部 healthy | `lzc-cli project start --release` 输出 |
| 就地升级数据完整 | ✅ 旧应用/团队/用户保留 | `db.apps` / `db.teams` / `db.users` 均有记录 |
| 自动迁移任务 | ✅ 19 个状态记录、失败记录 0 | `system_migration_states` / `system_migration_failed_records` |
| MinIO 建桶 | ✅ `fastgpt-public` / `fastgpt-private` | `fastgpt-minio` 容器内 `ls /data` |
| code-sandbox JS | ✅ `{"sum":3}` | 容器内带 `SANDBOX_TOKEN` 调 `POST /sandbox/js` |
| code-sandbox Python | ✅ `{"sum":7}` | 同上 `POST /sandbox/python` |
| 服务互通 | ✅ app → sandbox/plugin/aiproxy 均 200 | 容器内 `fetch` 各 `/health`、`/api/status` |
| OIDC 配置接口 | ✅ `enabled:true`、`scope` 含 `groups` | `GET /api/support/user/account/lazycat/oidc/config` |
| OIDC 换 token 链路 | ✅ 真实 IdP 返回 `invalid_grant`（假 code），client/redirect_uri 正确 | 假 code 回调 |
| OIDC 真实登录 | ✅ 用户确认正常登录 | 人工验证 |
| 错误回跳 | ✅ 302 → `/login?lazycat_oidc_error=…` | 缺失/非法 code 均验证 |
| 日志 | ✅ 除故意触发的 OIDC 报错外无 ERR/WRN | `lzc-cli project log --release -s fastgpt-app` |

尚未覆盖：root 密码激活登录、建知识库上传文件、「管理员 > 版本升级」页面 UI、工作流端到端（沙盒已单验）。

诊断命令速查（都在 `lazycat/` 下执行，需 `--release`）：

```bash
lzc-cli project info --release
lzc-cli project exec --release -s fastgpt-app -- node -e 'fetch("http://127.0.0.1:3000/api/support/user/account/lazycat/oidc/config").then(r=>r.text()).then(console.log)'
lzc-cli project exec --release -s fastgpt-minio -- ls -1 /data
lzc-cli project log --release -s fastgpt-app | sed 's/\x1b\[[0-9;]*m//g' | grep -E ' (ERR|WRN) '
```

已知踩过的坑（都已修）：

1. `setup_script` 里的 `require('@fastgpt-sdk/storage')` → `MODULE_NOT_FOUND`（`4218220f1`）。
2. `lzc-cli project exec` 里的容器多为 shell-less 或缺少工具：`fastgpt-code-sandbox` 没有 `curl`，用 `node -e` + `fetch`；mongo 用容器内的 `$MONGO_INITDB_ROOT_PASSWORD`。


### 3.3 `usage` 字段：已主动移除

**当前 `lzc-manifest.yml` 和 `package.yml` 里都没有 `usage` 字段，这是有意的，不要加回来。**

过程：`4218220f1` 用脚本删 `setup_script` 的 S3 代码时，把顶部 `usage: |` 整段一起注释掉了；随后 `02c4ed93b` 又误把它恢复。用户确认（m02206）：「usage 的变更，是我手动变更的，不该恢复。我不想要这个 usage 了」。于是 `ef4c596b8` revert 掉恢复，并把整段注释块彻底删除（不留注释残留）。

结论：懒猫应用不展示使用须知文案，用户装完直接进入应用。

顺带记下实测的字段位置规则（万一将来要加）：
- 写在 `lzc-manifest.yml` → LPK 内 `manifest.yml` 保留
- 写在 `package.yml` → LPK 内变成折叠的 `usage: >`，可读性差
- 两处都写 → manifest 里的被吃掉
- `lazycat/guide.md:2184` 说 LPK v2 应写在 `package.yml`

---

## 4. 下次升级怎么做

### 4.1 准备

```bash
cd /home/mint/works/FastGPT
git switch -c backup/lazycat-<旧版本>      # 先给当前状态打备份分支
git add -A && git commit -m "backup: lazycat <旧版本> 完整状态"
git diff > /tmp/lazycat-oidc-<旧版本>.patch  # 导出 OIDC 补丁（可选，备份分支已够）
```

### 4.2 上游前推

懒猫提交直接压在 `main` 上，**不能用 `merge --ff-only`**（会要求先冲平），用 rebase：

```bash
git switch main
git fetch origin --tags
git rebase v<新 tag>        # 懒猫提交重放到新 tag 之上
```

若某轮上游大改了被碰的文件，rebase 期间逐个 resolve，完成后核对：

```bash
git diff --stat v<新 tag> HEAD   # 应只包含 lazycat/ 与 5 个新增文件 + OIDC 补丁改动的 10 个文件
```

### 4.3 恢复懒猫自有文件

```bash
git checkout backup/lazycat-<旧版本> -- \
  lazycat/ \
  packages/service/support/user/lazycatOidc.ts \
  packages/service/test/support/user/lazycatOidc.test.ts \
  projects/app/src/pages/api/support/user/account/lazycat/ \
  projects/app/test/api/support/user/account/lazycatOidcCallback.test.ts
```

### 4.4 重放 OIDC 前端/契约补丁

按第 2.2 节的 10 个文件表逐个改。**重点**：

- 上游若再动 `getLoginMethodItems` / `LoginMethodItem` / `useLoginMethods.startLogin`，需要重新对齐签名。
- `useLoginMethods.ts` 里用 `const language = i18n?.language`（不能直接 `i18n.language`，测试 mock 的 `useTranslation` 只返回 `{ t }`）。
- API 路由里 import 类型用 `@fastgpt/next/type`，**不是** `@fastgpt/service/type/next`（后者 4.17 已删除）。

### 4.5 检查上游破坏性变更

```bash
# 环境变量 schema 变化
git diff <旧版本>..origin/main -- packages/service/env.ts projects/app/src/env.ts projects/code-sandbox/src/env.ts

# 依赖签名变化
git diff <旧版本>..origin/main -- packages/service/support/user/session.ts \
  packages/service/support/user/controller.ts \
  packages/service/support/user/team/controller.ts \
  packages/service/support/permission/auth/common.ts

# 升级说明
ls document/content/self-host/upgrading/*/ | tail -20

# Dockerfile
git diff <旧版本>..origin/main -- projects/app/Dockerfile
```

### 4.6 更新打包层

- `lazycat/package.yml`：`version`
- `lazycat/Dockerfile.lzc`：与 `projects/app/Dockerfile` 对齐（`diff -u` 应只剩 FROM 的镜像源差异）
- `lazycat/lzc-manifest.yml`：新增/删除的环境变量（**不要加 `usage` 字段，见 3.3**）
- `lazycat/scripts/sync-official-images.sh`：依赖镜像 tag（先 `docker manifest inspect` 确认 tag 真的发布了，见 4.8）
- `lazycat/scripts/sync-release-images.sh`：`VERSION` 默认值

### 4.7 构建与打包
```bash
export PATH="$HOME/.local/bin:$PATH"
cd lazycat

# 1. 构建主应用镜像（会自动回写 manifest 的 fastgpt-app.image）
./scripts/sync-release-images.sh

# 2. 同步依赖镜像（会替换 manifest 里的 registry 地址）
./scripts/sync-official-images.sh

# 3. 校验 + 打包
lzc-cli project lint
lzc-cli project release -o cloud.lazycat.app.fastgpt-<版本>.lpk
```

**踩过的坑**：

- `buildx build --push` 到 ACR 会因 attestation/provenance 清单报 `denied: unknown manifest class for application/vnd.oci.empty.v1+json`。
  脚本里已加 `--provenance=false --sbom=false`，别删。
- `lzc-cli appstore copy-image` 偶发 `TLS handshake timeout`（拉 `aliregistry.oss-cn-hangzhou.aliyuncs.com`）。
  **解法：先 `docker pull --platform linux/amd64 <image>` 把层拉到本地，再跑 copy-image**（命中本地层缓存后基本必成）。也可先看进程 CPU 时间：长时间停在几秒说明已挂住，别傻等（本次 code-sandbox 挂了 20 分钟才动手）。

### 4.7.1 提审

```bash
lzc-cli appstore publish cloud.lazycat.app.fastgpt-<版本>.lpk \
  --clangs zh:changelog/<版本>.zh.md --clangs en:changelog/<版本>.en.md
```

**踩过的坑**：版本语种只接受 `zh` / `en`，写成 `zh-CN` 会被服务端 400 拒绝（`language (zh-CN) is invalid`）。
更新日志含多行时不要用 `-c "..."`，yargs 会把换行后的行当成新参数报「无法识别的选项」，改用 `--clangs` 传文件（历次日志存放在 `lazycat/changelog/`）。

### 4.8 验证

```bash
cd /home/mint/works/FastGPT
export PATH="$HOME/.local/bin:$PATH"

# 类型检查（必须零输出）
(cd projects/app && pnpm run typecheck)

# 懒猫相关测试
(cd packages/service && pnpm test support/user/lazycatOidc)
(cd projects/app && pnpm test test/api/support/user/account/lazycatOidcCallback \
  test/web/support/user/login test/pageComponents/login)

# 检查 LPK 内容
mkdir -p /tmp/lpkcheck && cd /tmp/lpkcheck && rm -rf ./*
tar -xf /home/mint/works/FastGPT/lazycat/cloud.lazycat.app.fastgpt-<版本>.lpk
grep '^version:' package.yml          # 版本号对不对
grep -c 'usage' manifest.yml              # 应为 0
grep -c 'mcp-server' manifest.yml     # 应为 0（或按决定保留）
diff manifest.yml /home/mint/works/FastGPT/lazycat/lzc-manifest.yml   # 应完全一致
```

最后按第 3.2 节的清单做真机验证。

### 4.9 镜像 tag 可用性核对

上游 `deploy/version/main/args.json` 写的 tag **不一定是已发布的**。本次就遇到 `fastgpt-code-sandbox:v4.17.2` 根本不存在。先查：

```bash
docker manifest inspect registry.cn-hangzhou.aliyuncs.com/fastgpt/<image>:<tag> >/dev/null && echo OK || echo MISSING
docker manifest inspect ghcr.io/labring/<image>:<tag> >/dev/null && echo OK || echo MISSING
```

---

## 5. 上游 4.15.x → 4.17.x 破坏性变更速查

| 变更 | 影响 | 处理 |
| --- | --- | --- |
| `/app/data/config.json` 不再读取（v4.15.0 起） | `setup_script` 写 config.json 是死代码 | 删掉，改环境变量 |
| `AGENT_ENGINE` enum 只允许 `fastAgent`/`piAgent` | 旧值 `default` 启动失败 | 改 `fastAgent` |
| `AIPROXY_API_ENDPOINT` + `AIPROXY_API_TOKEN` 必需（v4.17.0） | 缺任一启动校验失败 | manifest 已内置 aiproxy |
| `OPENAI_BASE_URL` / `CHAT_API_KEY` 移除（v4.17.0） | 配了也不生效 | 删掉 |
| `DB_MAX_LINK` clamp 10~1000（v4.17.0） | 5 会被拉到 10 | 用 20 |
| `CSRF_ENABLED` 默认 true（v4.17.0） | 拦截带 `fastgpt_token` cookie 的 GET 且无 web request header 的请求 | OIDC 回调是登录前跳转，无 cookie，不受影响 |
| 沙盒变量大改（v4.16.0/4.16.1） | `AGENT_SANDBOX_{E2B_API_KEY,DISK_MB,MAX_EDIT_DEBUG,OPENSANDBOX_IMAGE_REPO,OPENSANDBOX_IMAGE_TAG}` 已删 | 见 manifest 现状 |
| V4.16.x 一次性升级脚本在 v4.17 全部删除 | `/api/admin/4160/*`、`4161/*`、`4162/*`、`dataClean/*` 都不存在了 | 官方要求**先升 4.16.x 跑完旧脚本再升 4.17**，无法在新版本补做 |
| 系统迁移改为「管理员 > 版本升级」页面 | 自动任务（MongoDB lease + 心跳）；v4.17.2 有 2 个 `manual: true` 任务 | `20261008_migrate_chunk_training` 先、`20261009_migrate_dataset_rebuild_status` 后 |
| 登录页重构 | `FormLayout.tsx` 不再承载 OAuth 列表 | 懒猫入口走 `getLoginMethodItems` + `useLoginMethods.startLogin` |
| `packages/service/type/next.ts` 删除 | `@fastgpt/service/type/next` 不存在 | 改 `@fastgpt/next/type` |
| `createUserSession` 的 `isRoot` 变必填 | — | 懒猫 callback 已显式传 |
| 上游不再编排 `fastgpt-mcp-server`（v4.17.0） | 见第 3.1 节 | 待定 |
| 主应用基础镜像 alpine → debian-slim（v4.17.1） | `Dockerfile.lzc` 需整段对齐 | 已做 |

---

## 6. 关键文件索引

```
lazycat/
├── HANDOFF.md                          本文档
├── README.md                           日常维护说明（目录结构、镜像同步、升级注意）
├── package.yml                         LPK v2 元数据（版本号在这里）
├── lzc-manifest.yml                    运行时结构（服务、路由、环境变量）
├── lzc-build.yml                       release 打包配置
├── lzc-build.dev.yml                   dev 打包配置（package 加 .dev 后缀）
├── lzc-deploy-params.yml               部署参数（当前为空，root_password 已失效）
├── Dockerfile.lzc                      主应用镜像（对齐上游 projects/app/Dockerfile）
├── image-map.release.txt               镜像同步结果（脚本生成）
├── cloud.lazycat.app.fastgpt-v4.17.6.lpk
├── content/mongo-replica-entrypoint.sh mongo 副本集初始化
├── guide.md                            懒猫微服移植通用指南（外部参考资料，勿改）
└── scripts/
    ├── sync-release-images.sh          构建主应用镜像 → ACR → 懒猫 registry → 回写 manifest
    └── sync-official-images.sh         同步依赖镜像 → 替换 manifest 里的地址
```

懒猫 OIDC 相关源码（散落在上游目录里，见第 2.2 节表格）。

---

## 7. 关键配置速查

**OIDC 回调路径**（三处必须一致）：

- `lazycat/lzc-manifest.yml:16` `application.oidc_redirect_path`
- `packages/service/support/user/lazycatOidc.ts:12` `LAZYCAT_OIDC_CALLBACK_PATH`
- 懒猫平台侧应用配置里的回调地址

**OIDC 环境变量**（由懒猫平台注入，5 个全非空才启用）：

```
LAZYCAT_AUTH_OIDC_CLIENT_ID
LAZYCAT_AUTH_OIDC_CLIENT_SECRET
LAZYCAT_AUTH_OIDC_AUTH_URI
LAZYCAT_AUTH_OIDC_TOKEN_URI
LAZYCAT_AUTH_OIDC_USERINFO_URI
```

**账号映射规则**（`packages/service/support/user/lazycatOidc.ts`）：

- `groups` 含 `ADMIN`（大小写不敏感）→ username `root`，`isRoot = true`，meta 写 `lazycatOidcAdmin`
- 其他 → username `lazycat:<sub>`（加前缀避免与已有密码账号隐式绑定），contact `<sub>@lazycat.local`，meta 写 `lazycatOidc`
- 不存在则 `MongoUser.create` + `createDefaultTeam`

**redirect_uri 拼接**：必须用 `x-forwarded-host` / `host` + `x-forwarded-proto`（默认 https），
**不能用容器内 request URL**，否则懒猫 OIDC 换 token 时会因回调地址不匹配被拒。

**root 密码**：从 4.17.3 起 `DEFAULT_ROOT_PSW` 已从代码中删除，manifest **不再传这个变量**，`lzc-deploy-params.yml` 也已清空。
新装 root 初始密码固定 `123456`，首次密码登录需要完成激活改密（`status: inactive` → 改密后转 `active`），重启不再覆盖密码。
日常改密在「账号信息」页；忘密码时用内置 CLI（镜像内 `/app/scripts/reset-root-password.cjs`）。
懒猫用户默认走 OIDC 登录，`inactive` 状态不影响 OIDC（登录只校验 `forbidden`）。

**服务清单（9 个）**：

| 服务 | 镜像 |
| --- | --- |
| fastgpt-vector | `fastgpt/pgvector:c49f426eb2ae2f64` |
| fastgpt-mongo | `fastgpt/mongo:b5466f24fb750601` |
| fastgpt-redis | `fastgpt/redis:c91d0c5bf4723123` |
| fastgpt-minio | `fastgpt/minio:f5c2b60869d75b91` |
| fastgpt-code-sandbox | `fastgpt/fastgpt-code-sandbox:bd52efba18e8e409` |
| fastgpt-plugin | `fastgpt/fastgpt-plugin:eb1407987b7e478b` |
| fastgpt-aiproxy-pg | `fastgpt/pgvector:c49f426eb2ae2f64` |
| fastgpt-aiproxy | `labring/aiproxy:51a0e6c88e388fe6` |
| fastgpt-app | `mint13/fastgpt-fastgpt-app:630c4b2627393f3a` |

（均为 `registry.lazycat.cloud/u34886459/` 前缀的摘要地址）
