# FastGPT 懒猫微服打包说明

当前打包版本：FastGPT **4.17.6**（上游 tag `v4.17.6`）。

## 目录结构

懒猫打包配置集中维护在 `lazycat/` 目录，避免和根目录源码、Docker、Kubernetes 配置混用。

- `package.yml`: LPK v2 元数据和权限声明
- `lzc-manifest.yml`: 运行时服务、路由、OIDC 回调和环境变量
- `lzc-build.yml`: release 打包配置
- `lzc-build.dev.yml`: 本地迁移测试配置
- `Dockerfile.lzc`: 主应用镜像构建文件（与上游 `projects/app/Dockerfile` 保持同步，仅替换基础镜像源）
- `scripts/sync-release-images.sh`: 构建本地 FastGPT 主镜像，并同步到懒猫 registry
- `scripts/sync-official-images.sh`: 同步依赖服务官方镜像到懒猫 registry
- `image-map.release.txt`: release 镜像同步结果，脚本生成

## 与上游的差异

懒猫适配属于本仓库的自定义层，上游没有对应代码。升级上游版本时需要重放以下改动：

1. **懒猫 OIDC 登录**（后端）：`packages/service/support/user/lazycatOidc.ts`、`projects/app/src/pages/api/support/user/account/lazycat/oidc/{config,callback}.ts`、`packages/global/openapi/support/user/account/login/{api,index}.ts`。
2. **懒猫 OIDC 登录**（前端）：`projects/app/src/web/support/user/login/utils.ts`（`LoginMethodItem` 增加 `lazycat` 分支）、`projects/app/src/pageComponents/login/LoginForm/useLoginMethods.ts`（拉取配置并拼授权地址）、`projects/app/src/pageComponents/login/LoginForm/LoginForm.tsx`（回显登录失败）、`projects/app/src/web/support/user/api.ts`、三个语言的 `login.json`。
3. **打包层**：本目录。

上游 4.17 把登录页重构成 `LoginContainer` + `LoginMethodSelection` + `LoginFormPanel` + `useLoginMethods`，懒猫入口必须通过 `getLoginMethodItems` / `useLoginMethods.startLogin` 扩展，不能再改 `FormLayout.tsx`。

## 镜像同步

FastGPT 主服务包含本仓库源码改动，属于本地构建镜像。Release 前需要按 amd64 构建并通过 Aliyun ACR 中转，再同步到懒猫 registry：

```bash
cd lazycat
./scripts/sync-release-images.sh
```

脚本会：

1. 使用 `Dockerfile.lzc` 构建 `linux/amd64` 镜像。
2. 推送到 Aliyun ACR。
3. 调用 `lzc-cli appstore copy-image --arch amd64` 同步到懒猫 registry。
4. 写入 `image-map.release.txt`。
5. 将 `lzc-manifest.yml` 的 `fastgpt-app.image` 回写为 `registry.lazycat.cloud/...`。

依赖服务镜像已经使用懒猫 registry 地址。依赖镜像版本变更时，改 `scripts/sync-official-images.sh` 里的列表后执行：

```bash
cd lazycat
./scripts/sync-official-images.sh
```

### 当前依赖镜像版本

| 服务 | 镜像 tag | 说明 |
| --- | --- | --- |
| fastgpt-vector / fastgpt-aiproxy-pg | `pgvector:0.8.0-pg15` | |
| fastgpt-mongo | `mongo:5.0.32` | |
| fastgpt-redis | `redis:7.2-alpine` | |
| fastgpt-minio | `minio:RELEASE.2025-09-07T16-13-09Z` | |
| fastgpt-code-sandbox | `fastgpt-code-sandbox:v5.0.0` | 4.17.6 `args.json` 指定；`env.ts` 与 4.17.x 一致 |
| fastgpt-plugin | `fastgpt-plugin:v1.2.0` | |
| fastgpt-aiproxy | `aiproxy:v0.7.7` | |
| fastgpt-app | 本地构建 | `lazycat-oidc-<版本>-amd64` |

> MCP Server 容器已移除。上游从 **v4.17.0** 起不再在部署模板中编排该服务（见下方说明），MCP 改由主应用内建的 `/api/mcp/app/<key>/mcp`（Streamable HTTP）提供，不再需要单独的 SSE 代理服务。

### 关于 MCP Server 的移除时点

- 移除提交：`92335ba31` `docs: finalize V4.16 deployment and release notes (#7627)`，它从 `deploy/version/main/{args.json,docker-compose.template.yml}` 里删掉了 `fastgpt-mcp_server` 镜像条目与 `fastgpt-mcp-server` 服务（同时删了 `SSE_MCP_SERVER_PROXY_ENDPOINT` 那行注释项）。
- 该提交**首次出现在 tag v4.17.0**，v4.16.2 及以前都不包含（`v4.16.1`/`v4.16.2` 的 compose 模板里仍有 4 处 `fastgpt-mcp-server`）。所以准确说法是「**从 4.17.0 起默认不再编排**」。
- **没有任何升级说明/changelog 提到这件事**。`document/content/self-host/upgrading/4-17/4170.mdx` 只讲了 `OPENAI_BASE_URL`/`CHAT_API_KEY` 移除与 AIPROXY 必填，没提 MCP。唯一相关痕迹是 `4-16/4162.mdx` 的镜像列表里从来没有 mcp_server 条目（历史遗留），以及 `self-host/deploy/docker.mdx` 把 3003 端口的描述改成「FastGPT SSE MCP server 服务，不需要的话可以不开通」。
- 服务本身**没有被废弃**：`projects/mcp_server/` 仍在上游主干持续维护（最新提交 `cec8b279a`，2026-10-16），`SSE_MCP_SERVER_PROXY_ENDPOINT` 仍被 `projects/app/src/env.ts:8`、`projects/app/src/service/common/system/index.ts:145`、`projects/app/.env.template:47` 读取，`document/content/guide/build/publish/mcp_server.mdx` 也仍在教用户手动加这个容器。所以「不编排」只是「默认部署不再带它」，属于可选组件。
- 镜像可用性：`fastgpt-mcp_server` 最新**正式**发布 tag 是 `v4.14.23`（ghcr 上还有 `v4.14.24`/`v4.14.25`/`v4.14.26-test`/`v4.15.0-beta1..4`，但阿里云 `registry.cn-hangzhou.aliyuncs.com/fastgpt/fastgpt-mcp_server` 这些都没同步，实测 MISSING）。

## 生成 LPK

```bash
cd lazycat
lzc-cli project lint
lzc-cli project release -o cloud.lazycat.app.fastgpt-v4.17.6.lpk
```

## 本地调试

```bash
cd lazycat
lzc-cli project deploy
lzc-cli project info
```

如果同时存在 dev 和 release 配置，查看 release 应用状态时应显式使用 release 命令参数，避免 CLI 默认读取 dev 包 ID。

## 升级注意事项（4.15.x → 4.17.x）

- **AI Proxy 变为必需依赖**：`AIPROXY_API_ENDPOINT` / `AIPROXY_API_TOKEN` 缺失会导致启动校验失败，本 manifest 已内置 AI Proxy 服务。`OPENAI_BASE_URL`、`CHAT_API_KEY` 已弃用移除。
- **`/app/data/config.json` 已不再读取**：从 4.15.0 起社区版配置迁移到环境变量，旧 `setup_script` 写 `config.json` 是死代码，已删除；对应配置改为 manifest 环境变量（`DATASET_PARSE_MAX_PROCESS` 等）。
- **`AGENT_ENGINE` 只接受 `fastAgent` / `piAgent`**，旧值 `default` 会导致校验失败。
- **`DB_MAX_LINK` 被 clamp 到 10~1000**，manifest 取上游模板默认值 20。
- **已删除的沙盒变量**：`AGENT_SANDBOX_E2B_API_KEY`、`AGENT_SANDBOX_DISK_MB`、`AGENT_SANDBOX_OPENSANDBOX_IMAGE_REPO`、`AGENT_SANDBOX_OPENSANDBOX_IMAGE_TAG`；`AGENT_SANDBOX_MAX_EDIT_DEBUG` 改名为 `AGENT_SANDBOX_MAX`。
- **CSRF**：4.17.0 起 `CSRF_ENABLED` 默认 true，只拦截带 `fastgpt_token` cookie 的 GET 请求，懒猫 OIDC 回调（登录前无 cookie）不受影响。
- **V4.16.x 的一次性升级脚本在 4.17 中已全部移除**（`/api/admin/4160/*`、`4161/*`、`4162/*`、`dataClean/*` 等），改为「管理员 > 版本升级」页面驱动的自动迁移任务（MongoDB lease 抢占）。4.17.2 的 `20261008_migrate_chunk_training` 与 `20261009_migrate_dataset_rebuild_status` 是手动任务，需按列表自下而上顺序启动。

## 升级注意事项（4.17.3 → 4.17.6）

- **`DEFAULT_ROOT_PSW` 已从代码删除**：root 初始密码固定 `123456`，首次密码登录需激活改密，重启不再覆盖。manifest 已不再传该变量，`lzc-deploy-params.yml` 清空。懒猫 OIDC 登录不受影响。
- **`MARKETPLACE_URL` 默认值改为 v3**：manifest 已跟随改成 `https://v3.marketplace.fastgpt.cn`。
- **依赖镜像**：code-sandbox `v4.17.0` → `v5.0.0`、plugin `v1.1.4` → `v1.2.0`、aiproxy `v0.7.5` → `v0.7.7`。
- **新增可选变量**（已写入 manifest）：`AUXILIARY_GENERATION_SHOW_RUN_DETAIL`、`AGENT_SANDBOX_CPU_OVERCOMMIT_FACTOR`、`AGENT_SANDBOX_MEMORY_OVERCOMMIT_FACTOR`。
- **登录埋点收窄**：`pushTrack.login` 只接受账号级信息（`uid`），懒猫 OIDC 回调里的 `teamId`/`tmbId` 已移除，否则 typecheck 报错。

