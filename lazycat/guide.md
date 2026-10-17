 # 开源项目移植到懒猫微服通用指南 v3.5

> **版本更新说明 v3.5 (2026-06-22)** - 适配懒猫微服 v1.5.0
> - 🔥 **重要变更**：新增 LPK v2 打包格式（tar），`package.yml` + `manifest.yml` 双文件结构
> - 🔥 **重要变更**：所有新提交应用必须支持免密登录（OIDC / Inject 自动填充 / HTTP Header）
> - 🔥 **审核规则更新**：`license` 现在是上架审核必填项，新项目必须在 `package.yml` 中声明许可证
> - ✨ 新增第十三章「集成懒猫 OIDC 登录」完整指南（后端+前端+常见陷阱）
> - ✨ 新增第十四章「v1.5.0 适配指南」
>   - 免密登录三种方案对比（OIDC / Inject / Header）
>   - Inject 脚本注入机制详解（browser / request / response 三阶段）
>   - LPK v2 格式规范、打包命令、v1→v2 迁移步骤
>   - `lzc-cli v2` 统一开发工作流（project deploy/sync/exec）
>   - 文稿访问路径变更、随机默认值、权限收紧等兼容性变更
> - ✨ 新增第十六章「双配置与镜像同步规范」：公网可访问镜像直接同步到懒猫 registry，本地构建镜像才走 `embed:` 测试和 Aliyun ACR → 懒猫仓库同步链路
> - ✨ 新增第十七章「文件选择器自动拦截器」：有文件上传、打开、保存、下载入口的应用，上架前必须支持懒猫文件选择器拦截
> - ✨ 补充文件选择器注入脚本重复执行问题：避免 `customElements.define()` 重复注册导致页面报错
> - ✨ 补充 Dockerfile 构建规范：`apt` / `apk` / `npm` / `PyPI` 等包管理源优先使用国内镜像
> - ✨ 补充 AI/ML 依赖处理规范：懒猫微服无 GPU，PyTorch / ONNXRuntime 等依赖优先使用 CPU-only 版本，移除 CUDA 镜像和 CUDA wheel
> - 📝 新增 `manifest.yml` 仅保留运行结构的示例
> - ⚠️ LPK v2 必须使用 `tar` 格式打包，`zip` 格式会报错
> - ⚠️ 需升级 `lzc-cli v2.0.0+`（`npm install -g @lazycatcloud/lzc-cli`）
>
> **版本更新说明 v3.4 (2025-11-27)** - 基于懒猫微服 v1.4.1 更新
> - 🔥 **重要变更**：`services.[].health_check` 字段已废弃，改用 `healthcheck`
> - ✨ 新增 `healthcheck` 字段，与 docker-compose 保持 100% 兼容
> - ✨ 时间单位必须添加后缀（`s`秒、`m`分、`h`小时），如 `10s`、`3m`
> - ✨ `application.health_check` 新增 `timeout` 字段
> - 📝 更新所有健康检查配置示例为新规范
> - ⚠️ 旧字段 `start_period` 的值会被忽略，务必迁移到新格式
>
> **版本更新说明 v3.3 (2025-11-03)** - 基于PandaWiki移植实践经验
> - 🔥 新增"懒猫平台保留服务名"问题（`app`是保留关键字）
> - 🔥 新增"Nginx配置中硬编码服务名"问题和解决方案
> - 🔥 新增"Nginx配置文件冲突"问题（default.conf优先级）
> - 🔥 新增"Nginx端口和SSL配置错误"问题
> - 🔥 新增"NATS JetStream未启用"问题和配置方法
> - 🔥 新增"Command字段格式错误"详细说明
> - 🔥 新增"服务依赖缺失"问题排查方法
> - ✨ 新增完整的"问题排查与日志调试技巧"章节
>   - 查看服务运行状态的方法
>   - 容器日志查看和分析技巧
>   - 进入容器内部调试方法
>   - 诊断常见问题的具体步骤
>   - 完整的排查流程清单
> - 📝 所有新增内容均来自PandaWiki项目的实际移植案例
>
> **版本更新说明 v3.2 (2025-09-09)**
> - 新增"多语言支持配置"章节，详细说明 locales 字段使用方法
> - 添加 BCP 47 语言代码规范说明
> - 提供多语言配置示例和最佳实践
>
> **版本更新说明 v3.1 (2025-09-01)**
> - 修正环境变量名称：`LZC_APP_DOMAIN` → `LAZYCAT_APP_DOMAIN`
> - 新增"懒猫微服环境变量说明"章节，详细说明系统环境变量使用方法
> - 添加环境变量常见错误和解决方案
> - 补充 command 字段格式说明（必须为字符串，不能是数组）

本指南提供了将开源项目移植到懒猫微服平台的通用步骤和最佳实践。基于大量实践经验，特别是 n8n-workflows 等复杂项目的移植案例，整理出核心要点和解决方案。

## 一、准备工作

### 1. 参考文档

```bash
https://developer.lazycat.cloud/spec/manifest.html
https://developer.lazycat.cloud/spec/build.html
https://developer.lazycat.cloud/app-example-python-description.html
```

### 2. 评估项目兼容性

在开始移植前，评估开源项目是否适合在懒猫微服上运行：

- 确认项目已有Docker容器化支持
- 检查项目对外提供的端口和服务
- 确认项目的数据存储需求和挂载点
- 评估项目的资源需求（CPU、内存等）
- **评估网络绑定方式**：检查应用是否绑定到 `127.0.0.1`（需修改）
- **确认开源许可证**：上架审核要求必须声明 `license`，优先使用源码仓库 `LICENSE` 文件中的 SPDX 标识（如 `MIT`、`Apache-2.0`、`GPL-3.0-only`）

**注意**：
- PowerShell不支持&&语法，命令要分步执行
- PowerShell的Compress-Archive只支持.zip格式

## 二、懒猫微服环境变量说明（重要！）

### 1. 系统环境变量

懒猫微服会自动注入以下系统环境变量，请确保使用正确的变量名：

| 变量名 | 说明 | 使用示例 |
|--------|------|----------|
| `LAZYCAT_APP_DOMAIN` | 应用的动态域名 | `https://${LAZYCAT_APP_DOMAIN}` |
| `LAZYCAT_APP_ID` | 应用的唯一标识符 | `${LAZYCAT_APP_ID}` |
| `LAZYCAT_BOX_NAME` | 微服名称 | `${LAZYCAT_BOX_NAME}` |

### 2. 常见错误和解决方案

**❌ 错误示例**：
```yaml
environment:
  - BASE_URL=https://${LZC_APP_DOMAIN}  # 错误的变量名
  - NEXTAUTH_URL=https://  # URL不完整
```

**✅ 正确示例**：
```yaml
environment:
  - BASE_URL=https://${LAZYCAT_APP_DOMAIN}  # 正确的变量名
  - NEXTAUTH_URL=https://${LAZYCAT_APP_DOMAIN}
  - ALLOWED_HOSTS=${LAZYCAT_APP_DOMAIN}
```

### 3. 环境变量处理注意事项

1. **变量名前缀**：所有懒猫微服系统变量都以 `LAZYCAT_` 开头，不是 `LZC_`
2. **动态性**：这些变量值可能在容器重启时变化，不要硬编码或永久存储
3. **默认值**：建议为自定义环境变量提供默认值：`${MY_VAR:-default_value}`
4. **命令字段格式**：在 manifest.yml 中，`command` 字段必须是字符串，不能是数组

### 4. 在启动脚本中使用环境变量

如果应用启动脚本没有正确处理环境变量，可以通过自定义命令覆盖：

```yaml
services:
  myapp:
    command: /bin/sh -c "echo 'BASE_URL=https://${LAZYCAT_APP_DOMAIN}' >> .env && ./start.sh"
```

## 三、制作Docker镜像

### 1. 获取开源项目的Docker配置

大多数开源项目会提供官方Docker镜像或docker-compose.yml文件：

```bash
# 克隆项目源码
git clone https://github.com/username/opensource-project.git
cd opensource-project

# 查看Docker配置
cat docker-compose.yml  # 如果存在
cat Dockerfile         # 检查网络绑定配置
```

### 2. 检查网络绑定问题（重要！）

检查 Dockerfile 或启动脚本中的网络绑定：

```dockerfile
# 问题配置 - 只能容器内访问
ENTRYPOINT ["python", "app.py", "--host", "127.0.0.1"]

# 正确配置 - 允许外部访问
ENTRYPOINT ["python", "app.py", "--host", "0.0.0.0", "--port", "8000"]
```

### 3. 准备应用图标

为应用准备一个合适的图标，建议尺寸为256×256像素，格式为PNG：

```bash
# 将现有图标复制并重命名
cp project-logo.png lzc-icon.png
```

## 三、创建docker-compose.yml文件

如果项目已有docker-compose.yml文件，进行必要修改；如果没有，则需创建一个：

```yaml
version: '3.8'

services:
  app-name:
    image: project-image:latest
    container_name: app-name
    restart: unless-stopped
    environment:
      - KEY1=VALUE1
      - KEY2=VALUE2
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}  # 新增：动态域名支持
    volumes:
      - ./data:/app/data
    ports:
      - 8080:8080
```

**注意事项**：

- 服务名称应简洁明了，避免特殊字符
- 使用相对路径挂载卷
- 明确暴露需要的端口
- 添加 `BASE_URL` 环境变量支持动态域名
- 设置restart策略为unless-stopped

## 四、使用docker2lzc转换为LPK包

### 1. docker2lzc工具安装

如果还没有安装docker2lzc工具：

```bash
# 使用npm安装
npm install -g docker2lzc

# 或使用yarn安装
yarn global add docker2lzc

# 验证安装
docker2lzc --version
```

### 2. 基本转换

使用docker2lzc工具将docker-compose.yml转换为LPK包：

```bash
docker2lzc -n "应用名称" \
  -p "cloud.lazycat.app.appname" \
  -d "应用详细功能描述，突出核心特性和价值" \
  -a "开发者名称" \
  -s "app-subdomain" \
  -i "lzc-icon.png" \
  -c "docker-compose.yml" \
  --background-task false \
  --multi-instance false \
  --non-interactive
```

**参数说明**：

- `-n`: 应用名称（显示名称）
- `-p`: 应用包名（唯一标识符，反向域名格式）
- `-d`: **详细应用描述**（突出功能特点和价值）
- `-a`: 作者名称
- `-s`: 子域名（访问应用的URL前缀）
- `-i`: 图标路径
- `-c`: docker-compose.yml文件路径
- `--background-task`: 是否后台运行
- `--multi-instance`: 是否支持多实例

### 3. 交互式配置重点

在转换过程中，**关键配置选择**：

- **路由类型**：选择HTTP路由
- **路由路径**：设为"/"
- **服务选择**：选择主要的Web服务（避免选择数据库服务）
- **服务端口**：选择Web界面端口（如8000、8080等）
- **目标路径**：设为"/"
- **镜像推送**：建议选择推送到懒猫微服镜像库
- **卷挂载**：只保留必要的数据目录挂载

## 五、复制镜像到懒猫微服镜像库

为确保其他用户安装应用时能正常拉取镜像，需将公网可访问的镜像复制到懒猫微服镜像库：

### 1. 批量镜像复制

```bash
# 复制主应用镜像
lzc-cli appstore copy-image author/app:latest

# 复制依赖镜像
lzc-cli appstore copy-image mongo:4.0
lzc-cli appstore copy-image redis:alpine
```

执行该命令后，您将获得一个新的镜像地址，格式为：
`registry.lazycat.cloud/yourname/author/app:哈希值`

> 注意：`copy-image` 由懒猫服务端拉取源镜像，源镜像必须公网可访问。Docker Hub、GHCR 等公开镜像不要配置为 `embed:`，直接执行 `lzc-cli appstore copy-image`，再把返回的 `registry.lazycat.cloud/...` 地址写入 manifest。本地构建出来、外部无法直接拉取的镜像，先推送到 Aliyun ACR 等公网可访问仓库，再执行 `copy-image`。

## 六、修改LPK包配置（关键步骤）

### 1. 解压LPK包

```bash
# Linux/Mac
mkdir -p lpk-extract && unzip -q cloud.lazycat.app.appname.lpk -d lpk-extract

# Windows PowerShell
Copy-Item cloud.lazycat.app.appname.lpk cloud.lazycat.app.appname.zip
Expand-Archive -Path cloud.lazycat.app.appname.zip -DestinationPath lpk-extract -Force
```

### 2. 修改manifest.yml - 核心配置

编辑manifest.yml文件，重点关注以下配置：

> **LPK v2 注意**：下面示例是旧版单文件布局。新项目应把 `package`、`version`、`name`、`description`、`license`、`locales`、`author`、`homepage` 等静态元数据放到 `package.yml`，`manifest.yml` / `lzc-manifest.yml` 只保留 `application` 和 `services` 等运行结构。

```yaml
name: "应用名称"
package: "cloud.lazycat.app.appname"          # 必需：包名标识
description: "详细功能描述，突出核心价值"  # 重要：详细描述
version: "1.0.0"
license: "MIT"                              # 必需：按上游 LICENSE 填写 SPDX 标识

# 多语言配置（可选）
locales:
  zh:
    name: "应用中文名称"
    description: "应用中文描述"
  zh_CN:
    name: "应用中文名称"
    description: "应用中文描述"
  en:
    name: "Application Name"
    description: "Application description in English"

application:
  name: "应用名称"
  public_path:
    - /                                 # 公开访问路径
  routes:
    - /=http://服务名:端口               # 关键：使用服务名，不是完整域名
  subdomain: "子域名"                   # 访问子域名
  background_task: true                 # 后台任务标识
unsupported_platforms:
  - ios
  - android
services:
  服务名:
    user: root                          # 避免权限问题
    image: registry.lazycat.cloud/yourname/author/app:哈希值  # 使用复制的镜像
    environment:
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}  # 动态域名支持
    binds:
      - /lzcapp/var/database:/app/database  # 只绑定需要持久化的目录
```

### 3. 关键配置修复

#### 路由配置修复（重要！）

```yaml
# ❌ 错误 - 会导致DNS解析失败
routes:
  - /=http://doc.cloud.lazycat.app.app.lzcapp:8000

# ✅ 正确 - 使用服务名
routes:
  - /=http://doc:8000
```

#### 网络绑定修复

如果 Dockerfile 中绑定到了 `127.0.0.1`，需要在 manifest.yml 中覆盖：

```yaml
services:
  app-name:
    # 移除可能冲突的配置
    # entrypoint: /bin/sh -c              # 删除这行
    # command: "python app.py"            # 删除这行
    
    # 让 Dockerfile 的 ENTRYPOINT 生效，确保绑定到 0.0.0.0
```

#### 数据持久化优化

```yaml
services:
  app-name:
    binds:
      # 只绑定需要持久化的目录
      - /lzcapp/var/database:/app/database
      # 不要绑定包含内置数据的目录，避免覆盖容器内数据
      # - /lzcapp/var/workflows:/app/workflows  # 如果 Dockerfile 已包含，则删除
```
#### 多平台支持

如果此项目支持移动端访问（页面样式正常、美观），则不用加以下代码，如果不支持移动端，需要加上以下代码

```yaml
unsupported_platforms:
  - ios
  - android
```

### 4. 多语言支持配置

通过配置 `locales` 字段，可以让应用支持多语言显示：

#### 配置规范

| 字段名 | 类型 | 描述 |
|--------|------|------|
| `name` | `string` | 应用名称本地化字段 |
| `description` | `string` | 应用描述本地化字段 |
| `usage` | `string` | 应用的使用须知本地化字段（可选） |

#### 语言代码规范

支持的 language key 规范遵循 [BCP 47 标准](https://en.wikipedia.org/wiki/IETF_language_tag)，常用语言代码：

- `zh`: 中文（通用）
- `zh_CN`: 简体中文
- `zh_TW`: 繁体中文
- `en`: 英文
- `ja`: 日文
- `ko`: 韩文

#### 配置示例

```yaml
locales:
  zh:
    name: "WebLLM 聊天"
    description: "基于WebGPU的浏览器内AI对话系统"
    usage: "请确保浏览器支持WebGPU"
  zh_CN:
    name: "WebLLM 聊天"
    description: "基于WebGPU的浏览器内AI对话系统"
  en:
    name: "WebLLM Chat"
    description: "Browser-based AI conversation system powered by WebGPU"
  ja:
    name: "WebLLM チャット"
    description: "WebGPUベースのブラウザ内AIチャットシステム"
```

**注意事项**：
- 如果不配置 `locales`，应用将使用顶层的 `name` 和 `description` 字段
- 配置 `locales` 后，系统会根据用户的语言设置自动选择对应的文本
- 建议至少提供中文（zh 或 zh_CN）和英文（en）两种语言

### 5. 优化配置（推荐）

根据应用类型添加优化配置：

#### Web应用优化

```yaml
services:
  app-name:
    environment:
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}
      - ALLOWED_HOSTS=${LAZYCAT_APP_DOMAIN}
      - CORS_ALLOWED_ORIGINS=https://${LAZYCAT_APP_DOMAIN}
```

#### API服务优化

```yaml
application:
  background_task: true           # 后台运行
  routes:
    - /=http://service:8000      # 主界面
    - /api=http://service:8000/api  # API路径
```

#### 数据库应用优化

```yaml
services:
  app-name:
    environment:
      - DB_PATH=/app/data/database.db
    binds:
      - /lzcapp/var/data:/app/data
```

### 5. LPK包体积优化

删除不必要的文件以减少包体积：

```bash
# 进入解压目录
cd lpk-extract

# 删除源代码包（通常是最大的文件）
rm -f content.tar

# 只保留必要文件
ls -la  # 查看文件，只保留 manifest.yml 和 icon.png
```

### 6. 重新打包

```bash
# Linux/Mac
cd lpk-build && zip -r ../composeyogi.lpk manifest.yml icon.png && cd ..

# Windows PowerShell
cd lpk-extract
Compress-Archive -Path manifest.yml,icon.png -DestinationPath ../app-optimized.zip -Force
cd ..
Move-Item app-optimized.zip app-optimized.lpk
```

**优化效果**：包体积可从几十MB减少到几KB，优化率达99%以上。

## 七、安装测试

### 1. 安装应用

```bash
lzc-cli app install zola.lpk
```

### 2. 检查应用状态

```bash
lzc-cli app status your-package
```

### 3. 查看应用日志

```bash
lzc-cli app log your-package
```

## 八、常见问题与解决方案（重点关注）

### 0. 懒猫平台保留服务名 🔥🔥🔥

**症状**：
```
"app" is not allowed to be service name
```

**根本原因**：`app` 是懒猫平台的保留服务名，不能用于自定义服务

**解决方案**：
```yaml
# ❌ 错误配置
services:
  app:  # app是保留关键字
    image: myimage:latest

# ✅ 正确配置
services:
  wiki-frontend:  # 使用具体的服务名
    image: myimage:latest
```

**其他保留关键字**：建议避免使用过于通用的服务名，如 `service`、`main`、`server` 等

### 1. 域名解析错误 🔥

**症状**：
```
lookup doc.com.xxx.lzcapp on 127.0.0.11:53: server misbehaving
lzc域名 "xxx" 未注册成功
```

**根本原因**：路由配置使用了完整域名而非服务名

**解决方案**：
```yaml
# ❌ 错误配置
routes:
  - /=http://doc.cloud.lazycat.app.app.lzcapp:8000

# ✅ 正确配置
routes:
  - /=http://doc:8000
```

### 2. 连接被拒绝错误 🔥

**症状**：
```
dial tcp 172.28.6.3:8000: connect: connection refused
```

**根本原因**：服务绑定到 `127.0.0.1` 而非 `0.0.0.0`

**解决方案**：
1. 检查 Dockerfile 中的网络绑定配置
2. 移除 manifest.yml 中的 `entrypoint` 和 `command` 冲突配置
3. 确保服务启动时绑定到 `0.0.0.0:端口`

### 3. 数据丢失问题 🔥

**症状**：应用启动后显示 0 数据、空白界面

**根本原因**：卷绑定覆盖了容器内置的数据

**解决方案**：
```yaml
services:
  app-name:
    binds:
      # 只保留需要持久化的目录
      - /lzcapp/var/database:/app/database
      # 移除包含内置数据的目录绑定
      # - /lzcapp/var/workflows:/app/workflows  # 删除此行
```

### 4. 镜像拉取失败

**症状**：安装后应用无法启动，日志显示镜像拉取失败

**解决方案**：
- 确认已经使用`lzc-cli appstore copy-image`命令复制镜像
- 确认manifest.yml中使用了正确的懒猫微服镜像地址

### 5. 权限问题

**症状**：应用无法写入文件，报权限错误

**解决方案**：
```yaml
services:
  app-name:
    user: root  # 设置为root用户避免权限问题
    binds:
      - /lzcapp/var/data:/app/data
```

### 6. Nginx配置中硬编码服务名 🔥

**症状**：
```
host not found in upstream "panda-wiki-api:8000"
```

**根本原因**：Nginx配置文件中硬编码了原项目的服务名，而manifest.yml中使用的是简化的服务名

**解决方案**：
修改Nginx配置文件（如 `server.conf`），将硬编码的服务名改为通用名：

```nginx
# ❌ 错误配置 - 硬编码原项目服务名
upstream backend {
    server panda-wiki-api:8000;  # 硬编码的服务名
}

location ~ ^/static-file/ {
    proxy_pass http://panda-wiki-minio:9000;  # 硬编码的MinIO服务名
}

# ✅ 正确配置 - 使用manifest.yml中的服务名
upstream backend {
    server api:8000;  # 与manifest.yml中的服务名一致
}

location ~ ^/static-file/ {
    proxy_pass http://minio:9000;  # 与manifest.yml中的服务名一致
}
```

**检查方法**：
```bash
# 搜索Nginx配置中的硬编码服务名
grep -r "panda-wiki\|project-name" web/admin/
```

### 7. Nginx配置文件冲突 🔥

**症状**：访问应用显示Nginx默认欢迎页面 "Welcome to nginx!"

**根本原因**：Nginx镜像自带 `default.conf`，与自定义配置文件冲突，且default.conf优先级更高

**解决方案**：

在Dockerfile中直接覆盖default.conf：

```dockerfile
# ❌ 错误 - 两个配置文件会冲突
FROM nginx:alpine
COPY server.conf /etc/nginx/conf.d/server.conf  # 会被default.conf覆盖

# ✅ 正确 - 直接替换默认配置
FROM nginx:alpine
COPY server.conf /etc/nginx/conf.d/default.conf  # 替换默认配置
```

**验证方法**：
```bash
# 检查容器内的配置文件
docker exec <container> ls -la /etc/nginx/conf.d/
```

### 8. Nginx端口和SSL配置错误 🔥

**症状**：容器运行但无法访问，或显示SSL错误

**根本原因**：Nginx配置监听了错误的端口或要求SSL，但懒猫平台内部不需要SSL

**解决方案**：

修改Nginx server配置：

```nginx
# ❌ 错误配置 - 监听8080且要求SSL
server {
    listen 8080 ssl http2;
    ssl_certificate /etc/nginx/ssl/cert.crt;
    ssl_certificate_key /etc/nginx/ssl/cert.key;
    ...
}

# ✅ 正确配置 - 监听80端口，无SSL
server {
    listen 80;
    ...
}
```

**注意**：
- 懒猫平台统一在外层处理SSL，容器内部使用HTTP即可
- 容器暴露的端口要与Nginx监听端口一致

### 9. 应用描述不够详细

**症状**：用户不了解应用功能，安装率低

**解决方案**：
```yaml
description: "高性能n8n工作流文档系统 - 包含2053个精选工作流，涵盖AI自动化、业务流程、数据处理等15大类别，提供毫秒级搜索和可视化文档浏览。支持全文检索、分类筛选和工作流导入，是n8n自动化开发的完整解决方案。"
```

突出：功能特点、数据规模、应用场景、核心价值

### 10. NATS JetStream未启用 🔥

**症状**：
```
panic: failed to ensure streams: failed to create stream task:
nats: no responders available for request
```

**根本原因**：NATS消息队列需要启用JetStream功能，但启动命令中缺少 `-js` 参数

**解决方案**：

```yaml
# ❌ 错误配置 - 未启用JetStream
services:
  nats:
    image: nats:2-alpine
    command: "--user myuser --pass mypass"  # 缺少-js参数

# ✅ 正确配置 - 启用JetStream
services:
  nats:
    image: nats:2-alpine
    command: "-js --user myuser --pass mypass"  # 添加-js启用JetStream
```

**注意**：
- JetStream是NATS的持久化消息流功能
- 如果应用使用JetStream API，必须在启动时启用
- command字段必须是字符串，不能是数组

### 11. Command字段格式错误 🔥

**症状**：服务无法启动或行为异常

**根本原因**：manifest.yml中的 `command` 字段使用了数组格式，但懒猫平台只支持字符串格式

**解决方案**：

```yaml
# ❌ 错误配置 - 数组格式
services:
  myapp:
    command:
      - "--flag1"
      - "value1"
      - "--flag2"

# ✅ 正确配置 - 字符串格式
services:
  myapp:
    command: "--flag1 value1 --flag2"
```

**特殊情况处理**：

```yaml
# 包含引号的命令
services:
  myapp:
    command: "sh -c 'echo \"Starting app...\" && ./start.sh'"

# 多行命令（使用shell -c）
services:
  myapp:
    command: "/bin/sh -c \"sleep 10 && ./app\""
```

### 12. 服务依赖缺失 🔥

**症状**：
```
panic: dial tcp <ip>:4222: i/o timeout
panic: connection refused
```

**根本原因**：manifest.yml中遗漏了必需的依赖服务（如数据库、消息队列、对象存储等）

**检查方法**：

1. 查看原项目的docker-compose.yml，确认所有服务
2. 检查应用代码中的连接配置

```bash
# 搜索代码中的服务连接
grep -r "NATS_SERVER\|REDIS_ADDR\|S3_ENDPOINT" backend/
```

**解决方案**：

确保所有依赖服务都添加到manifest.yml中：

```yaml
services:
  # 主应用
  api:
    depends_on:
      - postgres    # 数据库
      - redis       # 缓存
      - nats        # 消息队列
      - minio       # 对象存储
    environment:
      - PG_DSN=host=postgres user=myuser password=mypass dbname=mydb
      - REDIS_ADDR=redis:6379
      - MQ_NATS_SERVER=nats://nats:4222
      - S3_ENDPOINT=minio:9000

  # 依赖服务
  postgres:
    image: postgres:15-alpine

  redis:
    image: redis:alpine

  nats:
    image: nats:2-alpine
    command: "-js --user myuser --pass mypass"

  minio:
    image: minio/minio:latest
    command: "server /data --console-address :9001"
```

### 13. 健康检查配置错误 🔥

**症状**：
- 容器一直处于 `(health: starting)` 状态
- 容器显示 `(unhealthy)` 状态
- 健康检查配置不生效

**根本原因**：使用了废弃的 `health_check` 字段或时间值没有单位

**解决方案**：

```yaml
# ❌ 错误配置 - 使用废弃字段，时间没有单位
services:
  myapp:
    health_check:         # 废弃字段
      test: ["CMD", "curl", "-f", "http://127.0.0.1:8080/health"]
      start_period: 60    # 没有单位，会被忽略
      timeout: 10         # 没有单位，会被忽略

# ✅ 正确配置 - 使用新字段，添加时间单位
services:
  myapp:
    healthcheck:          # 新字段（无下划线）
      test: ["CMD", "curl", "-f", "http://127.0.0.1:8080/health"]
      interval: 30s       # 检查间隔（必须带单位）
      timeout: 10s        # 超时时间（必须带单位）
      retries: 3          # 重试次数
      start_period: 60s   # 启动宽限期（必须带单位）
      start_interval: 5s  # 启动阶段检查间隔（可选）
```

**时间单位说明**：
- `s`：秒（seconds），如 `10s`、`30s`
- `m`：分（minutes），如 `5m`
- `h`：小时（hours），如 `2h`

**迁移检查清单**：
- [ ] 将 `health_check` 改为 `healthcheck`
- [ ] 为所有时间值添加单位后缀
- [ ] 添加 `interval` 字段（推荐 30s）
- [ ] 添加 `timeout` 字段（推荐 10s）
- [ ] 添加 `retries` 字段（推荐 3）
- [ ] 确保 `start_period` 有足够的时间（根据应用启动时间调整）

**参考文档**：
- [懒猫微服健康检查规范](https://developer.lazycat.cloud/spec/manifest.html#_5-2-healthcheckconfig)
- [Docker Compose Healthcheck 规范](https://docs.docker.com/compose/compose-file/compose-file-v3/#healthcheck)

### 14. setup_script 脚本兼容性问题 🔥

**症状**：
```
等待数据库... (1/60)
等待数据库... (2/60)
...
等待数据库... (60/60)
```
数据库日志已显示 "database system is ready to accept connections"，但脚本仍一直重试直到超时

**根本原因**：使用了 `/dev/tcp/host/port` 语法检测端口，但这是 **bash 特有特性**，Alpine 镜像默认使用的是 **sh (busybox shell)**，不支持此语法

**问题分析**：

大多数 Node.js、Python 等应用的官方镜像基于 Alpine Linux，使用的是 sh shell，而非 bash：

| 镜像类型 | 默认 Shell | 支持 /dev/tcp | 推荐检测命令 |
|---------|-----------|--------------|-------------|
| node:alpine | sh | ❌ | `nc -z host port` |
| python:alpine | sh | ❌ | `nc -z host port` |
| nginx:alpine | sh | ❌ | `nc -z host port` |
| debian/ubuntu | bash | ✅ | `nc -z` 或 `/dev/tcp` |

**错误示例**：

```yaml
services:
  app:
    setup_script: |
      echo "等待数据库启动中..."
      for i in $(seq 1 60); do
        # ❌ 错误：Alpine/sh 不支持 /dev/tcp
        (echo > /dev/tcp/postgres/5432) >/dev/null 2>&1 && break
        echo "等待数据库... ($i/60)"
        sleep 2
      done
      echo "数据库已就绪，启动应用..."
```

**正确解决方案**：

```yaml
services:
  app:
    setup_script: |
      echo "等待数据库启动中..."
      for i in $(seq 1 60); do
        # ✅ 正确：使用 nc 命令（Alpine 自带）
        nc -z postgres 5432 >/dev/null 2>&1 && break
        echo "等待数据库... ($i/60)"
        sleep 2
      done
      echo "数据库已就绪，启动应用..."
```

**多种端口检测方法对比**：

```yaml
# 方法1：nc -z（推荐 - 兼容性最好）
nc -z postgres 5432 >/dev/null 2>&1 && echo "OK"

# 方法2：nc 连接测试
timeout 1 nc postgres 5432 </dev/null >/dev/null 2>&1 && echo "OK"

# 方法3：wget/curl（适用于 HTTP 服务）
wget --spider --timeout=1 http://app:8080/health >/dev/null 2>&1 && echo "OK"

# 方法4：telnet（需要安装 telnet 包）
timeout 1 telnet postgres 5432 >/dev/null 2>&1 && echo "OK"

# 方法5：/dev/tcp（仅 bash 支持，不推荐）
(echo > /dev/tcp/postgres/5432) >/dev/null 2>&1 && echo "OK"
```

**完整的数据库等待脚本示例**：

```yaml
services:
  shopping-list:
    depends_on:
      - shopping-list-db
    setup_script: |
      echo "等待数据库启动中..."
      for i in $(seq 1 60); do
        nc -z shopping-list-db 5432 >/dev/null 2>&1 && break
        echo "等待数据库... ($i/60)"
        sleep 2
      done

      if ! nc -z shopping-list-db 5432 >/dev/null 2>&1; then
        echo "错误：数据库在 120 秒后仍未就绪"
        exit 1
      fi

      echo "数据库已就绪，启动应用..."

  shopping-list-db:
    image: postgres:15-alpine
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "postgres"]
      interval: 30s
      timeout: 20s
      retries: 10
      start_period: 60s
```

**调试技巧**：

```bash
# 1. 检查容器内的 shell 类型
lzc-cli docker exec <container> sh -c "echo \$0"
# 输出 sh 或 bash

# 2. 测试 /dev/tcp 是否支持
lzc-cli docker exec <container> sh -c "(echo > /dev/tcp/8.8.8.8/53) 2>&1"
# 如果不支持会报错：sh: can't create /dev/tcp/8.8.8.8/53: nonexistent directory

# 3. 验证 nc 命令可用性
lzc-cli docker exec <container> which nc
lzc-cli docker exec <container> nc -h

# 4. 手动测试端口连接
lzc-cli docker exec <container> nc -z postgres 5432 && echo "OK" || echo "FAIL"
```

**最佳实践**：

1. **优先使用 `nc -z`**：兼容性最好，Alpine/Debian/Ubuntu 都支持
2. **检查返回值**：脚本末尾检查服务是否真的就绪，失败则 `exit 1`
3. **合理设置超时**：根据依赖服务启动时间调整循环次数和间隔
4. **记录日志**：输出清晰的等待和成功/失败信息
5. **配合健康检查**：依赖服务也要配置 `healthcheck`，确保真正就绪

**相关问题**：
- 问题 12：服务依赖缺失
- 问题 13：健康检查配置错误

### 15. LPK v2 配置文件与图标打包踩坑经验（Stirling Image 移植案例） 🔥

在将项目升级至 LPK v2 格式及通过 `lzc-cli project release` 命令一键打包时，常会遇到旧配置遗留和应用图标(`icon.png`) 无法成功打包进 `.lpk` 的问题。最终需要理清以下核心文件组合及打包原理：

**最终真正起到作用的文件核心组合：**
1. `lazycat/package.yml`：**LPK v2 应用元数据描述文件**，等价于旧版的 package 部分。必须包含 `name`、`version`、`description`（中英文不含违禁/误导短语）、`license`、`locales` 以及 **`icon: lzc-icon.png`** (或 `icon.png`)。
2. `lazycat/manifest.yml`（或 `lzc-manifest.yml`）：**部署描述文件**。从 LPK v2 开始，此文件**仅保留** `application:` 和 `services:` 节点。切勿与旧版 `package` 元数据混写，否则会报 `legacy LPK v1 layout` 警告并改变 lzc-cli 解析规则甚至导致后文的其他配置失效。
3. `icon.png` / `lzc-icon.png`：**应用图标**。放置在打包目标根目录中。
4. `lazycat/lzc-deploy-params.yml`（可选）：定义安装交互过程的环境变量。
5. `lazycat/pkg/content/patches/`：用于利用平台机制透传到 `/lzcapp/pkg/content`，以配合 `setup_script` 脚本强行作为补丁盖掉应用原生文件的外挂挂载目录。
6. `lzc-build.yml`：全局构建配置文件，决定了打包根路径是哪（`src: lazycat` 的话命令就会只看 lazycat 内的包文件）。

**避坑与修复经验梳理：**

* **分离配置文件位置要对齐执行目录**：执行 `lzc-cli migrate` 时有时会在项目根目录生成 `package.yml` 和 `lzc-manifest.yml`。如果 `lzc-build.yml` 的 `src` 指向某个子目录（如 `lazycat/`），则一定要手动确保该**子文件夹内**存在已更新且纯粹分离过的 `package.yml` 和仅保留服务的 `manifest.yml`，否则打包器会一直基于子文件夹的旧未分离文件走老逻辑打包，无视你在项目根目录的所有改动配置！
* **文件修改不生效的假象**：如果你发现在本地替换了 `/dist` 等前端产物包，但打包安装进容器里面后发现死活是**旧版本**，请重点排查打包进 `.lpk` 内 `content.tar` 包含的路径结构：往往是因为你在开发中有**两份副本**老补丁资产（例如 `lazycat/pkg/patches/` 和 `lazycat/pkg/content/patches/`）被一并由于忽略写错而被并入了包内，而你的 `setup_script` 命令恰好拷贝覆盖了**错误（陈旧且未被你的本地新命令刷新）的那个目录**。确保执行前彻底 `rm -rf` 清理老补丁源。
* **图标未打包（`icon is not specified` 报错）的终极处理方案**：当使用 `lzc-cli project release` 打包时，如果你即便在 `package.yml` 写明了 icon，工具仍因为目录结构层级差异丢弃了 `icon.png`（提示 `icon icon is not specified`），作为兜底终极方案，我们可以完全将打包好的 `.lpk` 当做一个标准 linux `tar` 压缩包来进行救场：
  ```bash
  # 1. 解压缺失了图标的有缺陷 lpk 包到空目录
  mkdir repack && tar -xf myapp.lpk -C repack
  # 2. 将本机的物理图标强制覆盖进解压出的根路径
  cp icon.png repack/icon.png 
  # 3. 在 repack 目录底部完全手动重新执行 POSIX 标准打包
  cd repack && tar --format=posix -cf ../fixed.lpk * 
  ```
  通过直接拦截最后一步进行纯手工 `tar` 封入 `icon.png` 并重新安装，能 100% 解决应用详情页和桌面图标出不来的顽固问题，这是我们在打包移植验证流程中最有效的托底绝招。

## 九、问题排查与日志调试技巧

### 1. 查看服务运行状态

```bash
# 查看所有PandaWiki相关容器
lzc-cli docker ps | grep pandawiki

# 查看所有容器（包括已停止的）
lzc-cli docker ps -a | grep pandawiki
```

**重点关注**：
- `STATUS` 列：容器是否在运行
- `PORTS` 列：端口映射是否正确
- 健康状态：`(healthy)` / `(unhealthy)` / `(health: starting)`

### 2. 查看容器日志

```bash
# 查看特定容器的日志（最后50行）
lzc-cli docker logs <container-name> 2>&1 | tail -50

# 实时查看日志
lzc-cli docker logs -f <container-name>

# 查看API服务日志示例
lzc-cli docker logs cloudlazycatapppandawiki-api-1 2>&1 | tail -100
```

**日志分析技巧**：

1. **查找错误关键词**：
```bash
# 查找panic错误
lzc-cli docker logs <container> 2>&1 | grep -i "panic\|error\|fatal"

# 查找连接问题
lzc-cli docker logs <container> 2>&1 | grep -i "connection\|timeout\|refused"
```

2. **检查启动顺序**：
```bash
# 查看容器创建时间
lzc-cli docker ps -a --format "table {{.Names}}\t{{.Status}}\t{{.CreatedAt}}"
```

### 3. 进入容器内部调试

```bash
# 进入容器shell
lzc-cli docker exec -it <container-name> sh

# 在容器内检查进程
lzc-cli docker exec <container> ps aux

# 检查网络连接（使用 nc 命令）
lzc-cli docker exec <container> nc -z postgres 5432 && echo 'OK' || echo 'FAIL'

# 检查配置文件
lzc-cli docker exec <container> cat /etc/nginx/conf.d/default.conf
```

### 4. 诊断常见问题

#### API服务卡在setup_script

**症状**：API容器运行但主进程未启动

**检查方法**：
```bash
# 查看容器进程
lzc-cli docker exec <api-container> ps aux
# 如果看到一直在执行 sleep 2，说明卡在等待依赖
```

**解决方案**：
```yaml
# 简化setup_script，减少等待时间
setup_script: |
  echo "Waiting for dependencies..."
  for i in $(seq 1 10); do  # 减少到10次重试
    nc -z postgres 5432 >/dev/null 2>&1 && break  # 使用 nc 而非 /dev/tcp
    sleep 1  # 减少到1秒
  done
```

#### Consumer服务退出

**症状**：Consumer容器状态为 `Exited (2)`

**检查方法**：
```bash
# 查看退出日志
lzc-cli docker logs <consumer-container> 2>&1

# 常见错误：
# - "nats: no stream matches subject" → NATS JetStream未启用
# - "connection refused" → 依赖服务未就绪
```

#### 健康检查失败

**症状**：容器状态显示 `(unhealthy)`

**检查方法**：
```bash
# 查看健康检查配置
lzc-cli docker inspect <container> | grep -A 10 "Health"

# 手动执行健康检查命令
lzc-cli docker exec <container> nc -z localhost 4222
```

**修复示例（新版格式）**：
```yaml
healthcheck:  # 新版：使用 healthcheck（无下划线）
  test:
    - CMD
    - sh
    - -c
    - "nc -z 127.0.0.1 4222 || exit 1"  # 确保命令正确
  interval: 30s      # 检查间隔（必须带单位）
  timeout: 3s        # 超时时间（必须带单位）
  retries: 5         # 重试次数
  start_period: 10s  # 启动宽限期（必须带单位）
```

**时间单位说明**：
- 所有时间值必须带单位：`s`（秒）、`m`（分）、`h`（小时）
- 旧版不带单位的配置（如 `start_period: 10`）会被忽略

### 5. 镜像问题排查

```bash
# 查看已上传的镜像
lzc-cli appstore my-images | grep pandawiki

# 验证镜像hash是否匹配manifest.yml
cat lpk-extract/manifest.yml | grep "image:"
```

### 6. 完整排查流程

遇到问题时，按以下顺序排查：

1. **检查容器状态** → `lzc-cli docker ps -a`
2. **查看失败容器日志** → `lzc-cli docker logs <container>`
3. **检查依赖服务** → 确认postgres、redis、nats等是否healthy
4. **验证网络连接** → exec进容器测试服务间通信
5. **检查配置文件** → 验证manifest.yml和应用配置
6. **重新构建镜像** → 如果是镜像问题，修复后重新构建

## 十、高级配置技巧

### 1. 健康检查配置（重要更新！）

#### 新版健康检查配置（v1.4.1+）

**重要变更**：从懒猫微服 v1.4.1 开始，健康检查字段已更新：
- ✅ **推荐使用**：`healthcheck`（与 docker-compose 100% 兼容）
- ❌ **已废弃**：`health_check`（下划线版本）

**新版配置示例**：

```yaml
services:
  wordpress:
    image: bitnami/wordpress:5.8.2
    healthcheck:
      test:
        - CMD-SHELL
        - "curl -f http://127.0.0.1:80/ || exit 1"
      interval: 30s      # 检查间隔（必须带单位）
      timeout: 10s       # 超时时间（必须带单位）
      retries: 3         # 重试次数
      start_period: 190s # 启动宽限期（必须带单位）
      start_interval: 5s # 启动阶段检查间隔（可选）
```

**时间单位规范**：
- `s`：秒（seconds），如 `10s`、`30s`
- `m`：分（minutes），如 `5m`
- `h`：小时（hours），如 `2h`
- **注意**：旧版本中不带单位的数字（如 `190`）在新版本中会被忽略

#### 兼容性说明

**迁移步骤**：

```yaml
# ❌ 旧版配置（v1.4.1之前）- 已废弃
services:
  myapp:
    health_check:
      test:
        - CMD
        - curl
        - -f
        - http://127.0.0.1:8080/health
      start_period: 60  # 没有单位，会被忽略

# ✅ 新版配置（v1.4.1+）- 推荐使用
services:
  myapp:
    healthcheck:  # 字段名改为 healthcheck（无下划线）
      test:
        - CMD
        - curl
        - -f
        - http://127.0.0.1:8080/health
      interval: 30s      # 新增：检查间隔
      timeout: 10s       # 新增：超时时间
      retries: 3         # 新增：重试次数
      start_period: 60s  # 必须添加单位后缀
      start_interval: 5s # 可选：启动阶段的检查间隔
```

**兼容性处理**：
- 旧版本 LPK 包中的 `health_check.start_period`（不带单位）会被**静默忽略**
- 建议尽快迁移到新版 `healthcheck` 格式
- 即使未配置健康检查，也会受 Docker 镜像中 HEALTHCHECK 指令的影响

#### 常见健康检查配置

**HTTP 服务检查**：
```yaml
healthcheck:
  test: ["CMD-SHELL", "curl -f http://127.0.0.1:8080/health || exit 1"]
  interval: 30s
  timeout: 10s
  retries: 3
  start_period: 40s
```

**TCP 端口检查**：
```yaml
healthcheck:
  test: ["CMD", "nc", "-z", "127.0.0.1", "4222"]
  interval: 30s
  timeout: 3s
  retries: 5
  start_period: 10s
```

**数据库检查**：
```yaml
healthcheck:
  test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1"]
  interval: 30s
  timeout: 20s
  retries: 10
  start_period: 60s
```

**使用 wget 检查**：
```yaml
healthcheck:
  test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://127.0.0.1:8080/health"]
  interval: 30s
  timeout: 5s
  retries: 3
  start_period: 10s
```

**禁用健康检查**：
```yaml
healthcheck:
  disable: true  # 完全禁用健康检查
```

#### Application 级别健康检查

从 v1.4.1 开始，`application.health_check` 新增 `timeout` 字段：

```yaml
application:
  health_check:
    test_url: /health      # 健康检查URL
    timeout: 30s           # 新增：超时时间（必须带单位）
    interval: 60s          # 检查间隔
```

**注意事项**：
1. **字段名变化**：`health_check` → `healthcheck`（服务级别）
2. **时间单位**：所有时间值必须带单位后缀（`s`、`m`、`h`）
3. **向后兼容**：旧字段仍可识别，但会在未来版本中移除
4. **默认值**：如未配置，app 服务会被强制设置为 `start_period=300s, start_interval=1s`

### 2. 后台任务模式

对于无UI界面的服务类应用：

```yaml
application:
  background_task: true

services:
  service-name:
    restart: unless-stopped
```

### 3. 复杂路由配置

为复杂应用配置多路径路由：

```yaml
application:
  routes:
    - /=http://main-service:8080/
    - /api=http://main-service:8080/api
    - /static=http://main-service:8080/static
  public_path: "/"
```

### 4. 多服务协作配置

包含多个服务的复杂应用：

```yaml
services:
  frontend:
    image: app-frontend:latest
    environment:
      - API_URL=http://backend:8080
  
  backend:
    image: app-backend:latest
    environment:
      - DB_URL=http://database:5432
  
  database:
    image: postgres:15
    binds:
      - /lzcapp/var/db:/var/lib/postgresql/data
```

### 5. 环境变量最佳实践

基于懒猫微服环境特点：

```yaml
services:
  app-name:
    environment:
      # 基础配置
      - APP_NAME=${LAZYCAT_APP_NAME}
      - SECRET_KEY=${LAZYCAT_BOX_NAME}
      
      # 动态域名配置
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}
      - ALLOWED_HOSTS=${LAZYCAT_APP_DOMAIN}
      
      # 数据路径配置
      - DATA_DIR=/app/data
      - CACHE_DIR=/app/cache
      
      # 性能优化
      - THREADS=4
      - WORKERS=2
```

## 十、移植质量检查清单

### 1. 配置验证
- [ ] 应用信息配置完整（name、package、version、description、license）
- [ ] `license` 已按上游源码仓库 `LICENSE` 文件填写，优先使用 SPDX 标识，未留空或写成 unknown
- [ ] 路由使用服务名而非完整域名（`服务名:端口`）
- [ ] 服务绑定到 0.0.0.0（检查网络绑定）
- [ ] 卷绑定策略合理（只绑定需要持久化的目录）
- [ ] 避免 Dockerfile 与 manifest 冲突
- [ ] 环境变量配置正确（包含动态域名支持）
- [ ] 镜像地址已更新为懒猫微服镜像库

### 2. 功能验证
- [ ] 应用能正常启动
- [ ] Web 界面可以访问
- [ ] 核心功能正常工作
- [ ] 数据持久化正常
- [ ] 用户认证正常（如适用）
- [ ] 如有文件上传、打开、保存或下载入口，已接入懒猫文件选择器自动拦截器

### 3. 性能验证
- [ ] 应用启动时间合理
- [ ] 响应速度正常
- [ ] 内存使用合理
- [ ] 包体积已优化（删除不必要文件）

### 4. 安全验证
- [ ] 不必要的端口未暴露
- [ ] 敏感信息未硬编码
- [ ] 权限配置合理
- [ ] 数据访问受限

## 十一、成功案例参考

### BookHaven 项目移植案例

**最终工作配置**：

```yaml
package: cloud.lazycat.app.bookhaven
version: 1.2.3
name: BookHaven
description: 现代化的浏览器端 EPUB 阅读器
license: GPL-3.0-only
usage: 请把对应书籍放在懒猫网盘目录下的book文件夹内（如无，请新建一下个）。首次启动较慢，需要等待5-6分钟后刷新页面即可进入。
author: HrBingR
homepage: https://github.com/HrBingR/BookHaven
locales:
  zh:
    name: BookHaven
    description: 现代化的浏览器端 EPUB 阅读器，支持本地文件管理、元数据编辑、搜索、认证等功能。
  en:
    name: BookHaven
    description: >-
      A modern browser-based EPUB reader with local file management, metadata
      editing, search, and authentication.
application:
  subdomain: bookhaven
  multi_instance: true
  background_task: false
  routes:
    - /=http://bookhaven:5000/
  public_path:
    - /manifest.json
    - /icon.svg
    - /static/
    - /assets/
  ingress:
    - protocol: tcp
      port: 5000
      service: bookhaven
services:
  mysql:
    image: registry.lazycat.cloud/edward/library/mysql:f60cc6d302503aea
    environment:
      - MYSQL_ROOT_PASSWORD=Admin123!
      - MYSQL_DATABASE=epub_library
      - MYSQL_USER=epub_user
      - MYSQL_PASSWORD=Admin123!
    binds:
      - /lzcapp/var/mysql:/var/lib/mysql
    healthcheck:  # 新版：使用 healthcheck（无下划线）
      test:
        - CMD
        - mysqladmin
        - ping
        - '-h'
        - localhost
      interval: 30s       # 检查间隔（必须带单位）
      timeout: 20s        # 超时时间
      retries: 10         # 重试次数
      start_period: 360s  # 启动宽限期（必须带单位）
  redis:
    image: registry.lazycat.cloud/edward/library/redis:630b4b80b5d10832
    binds:
      - /lzcapp/var/redis:/data
  bookhaven:
    image: registry.lazycat.cloud/edward/hrbingr/bookhaven:e514f55291d5e941
    environment:
      - BASE_DIRECTORY=/ebooks
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}
      - >-
        SECRET_KEY=d6e3781e96405fe946f55a94619dbca794e392a2fdd3c72180f2398a7a7c6b8c
      - ADMIN_EMAIL=admin@lazycat.com
      - ADMIN_PASS=Admin123!
      - ADMIN_RESET=true
      - LOG_LEVEL=INFO
      - APP_PORT=5000
      - DB_TYPE=mysql
      - DB_HOST=mysql
      - DB_PORT=3306
      - DB_NAME=epub_library
      - DB_USER=epub_user
      - DB_PASSWORD=Admin123!
      - REDIS_HOST=redis
      - REDIS_PORT=6379
      - REDIS_LIMITER_DB=0
      - REDIS_SCHEDULER_DB=5
      - REDIS_LOCK_DB=6
      - UPLOADS_ENABLED=true
      - UPLOADS_DIRECTORY=/uploads
      - SCHEDULER_ENABLED=true
      - PERIODIC_SCAN_INTERVAL=10
    binds:
      - /lzcapp/run/mnt/home/book:/ebooks
      - /lzcapp/var/uploads:/uploads
    depends_on:
      - mysql
      - redis
    setup_script: >
      echo "Waiting for Redis at redis:6379..."

      for i in $(seq 1 30); do
        nc -z redis 6379 >/dev/null 2>&1 && break
        sleep 2
      done

      echo "Waiting for MySQL at mysql:3306..."

      for i in $(seq 1 90); do
        nc -z mysql 3306 >/dev/null 2>&1 && break
        sleep 2
      done

      mysqladmin ping -hmysql -uepub_user -p"${DB_PASSWORD}" >/dev/null 2>&1 ||
      echo "mysqladmin ping failed, continuing..."

      echo "Dependencies reachable. Starting app."
```

**注意**：以上配置已更新为使用 `nc -z` 命令而非 `/dev/tcp`，确保在 Alpine 镜像中正常工作。详见"问题14：setup_script 脚本兼容性问题"。

**关键解决方案**：
1. **路由配置**：使用 `doc:8000` 而非完整域名
2. **网络绑定**：Dockerfile 配置 `--host 0.0.0.0`
3. **数据策略**：只绑定数据库目录，保留容器内的工作流数据
4. **镜像处理**：推送到懒猫微服镜像库

## 十二、最佳实践总结

### 核心原则
1. **简化路由**：使用服务名而非完整域名
2. **网络开放**：服务必须绑定到 0.0.0.0
3. **数据分离**：区分内置数据和需持久化数据
4. **配置清晰**：避免 Dockerfile 与 manifest 配置冲突
5. **描述详细**：应用描述要突出核心价值和功能特点

### 配置优先级
1. **Dockerfile 优先**：优先使用 Dockerfile 中的 ENTRYPOINT
2. **数据策略**：容器内置数据 + 选择性持久化
3. **网络配置**：服务名通信 + 0.0.0.0 绑定
4. **安全考虑**：root 用户 + 合理的权限配置

### 调试方法
1. 检查路由配置是否使用服务名
2. 确认服务绑定地址（0.0.0.0 vs 127.0.0.1）
3. 验证卷绑定是否合理
4. 查看容器日志定位具体问题
5. 测试镜像是否能正确拉取

### 包体积优化
- 删除 `content.tar` 源代码包
- 只保留 `manifest.yml` 和 `icon.png`
- 优化率可达 99% 以上

遵循以上指南，您可以将几乎任何开源项目成功移植到懒猫微服平台，实现生产级的稳定性和性能。特别注意路由配置、网络绑定和数据持久化策略，这是移植成功的关键要素。

---

## 十三、集成懒猫 OIDC 登录（平台原生认证）

懒猫微服支持 OpenID Connect (OIDC) 单点登录，让用户直接用懒猫账户登录应用，无需单独注册。

> **参考文档**：https://developer.lazycat.cloud/advanced-oidc.html

### 1. manifest.yml 配置

在 `application` 节点添加 `oidc_redirect_path`，在服务环境变量中透传 OIDC 凭据：

```yaml
application:
  subdomain: myapp
  oidc_redirect_path: /auth/oidc/callback   # 告知平台生成 OIDC client 凭据
  routes:
    - /=http://myapp:8000/

services:
  myapp:
    environment:
      # 透传平台自动注入的 OIDC 变量（变量名固定，不能改）
      - LAZYCAT_AUTH_OIDC_CLIENT_ID=${LAZYCAT_AUTH_OIDC_CLIENT_ID}
      - LAZYCAT_AUTH_OIDC_CLIENT_SECRET=${LAZYCAT_AUTH_OIDC_CLIENT_SECRET}
      - LAZYCAT_AUTH_OIDC_AUTH_URI=${LAZYCAT_AUTH_OIDC_AUTH_URI}
      - LAZYCAT_AUTH_OIDC_TOKEN_URI=${LAZYCAT_AUTH_OIDC_TOKEN_URI}
      - LAZYCAT_AUTH_OIDC_USERINFO_URI=${LAZYCAT_AUTH_OIDC_USERINFO_URI}
```

**原理**：平台检测到 `oidc_redirect_path` 后，会自动为该应用生成 OIDC client，并将上述 5 个环境变量注入到容器中。

---

### 2. 后端实现（以 Python/FastAPI 为例）

#### 2.1 读取环境变量

```python
import os

OIDC_CLIENT_ID     = os.environ.get("LAZYCAT_AUTH_OIDC_CLIENT_ID", "")
OIDC_CLIENT_SECRET = os.environ.get("LAZYCAT_AUTH_OIDC_CLIENT_SECRET", "")
OIDC_TOKEN_URI     = os.environ.get("LAZYCAT_AUTH_OIDC_TOKEN_URI", "")
OIDC_USERINFO_URI  = os.environ.get("LAZYCAT_AUTH_OIDC_USERINFO_URI", "")
OIDC_AUTH_URI      = os.environ.get("LAZYCAT_AUTH_OIDC_AUTH_URI", "")
```

#### 2.2 配置查询接口（供前端判断是否启用 OIDC）

```python
@app.get("/auth/oidc/config")
def oidc_config():
    enabled = bool(OIDC_CLIENT_ID and OIDC_CLIENT_SECRET and OIDC_TOKEN_URI and OIDC_AUTH_URI)
    return {
        "enabled": enabled,
        "auth_uri": OIDC_AUTH_URI if enabled else None,
        "client_id": OIDC_CLIENT_ID if enabled else None,
    }
```

#### 2.3 回调处理接口 🔥🔥🔥（核心，陷阱最多）

```python
@app.get("/auth/oidc/callback")
async def oidc_callback(request: Request, code: str = None, error: str = None, db=Depends(get_db)):
    import urllib.request as _req, urllib.parse as _parse, json as _json, base64 as _b64

    if error or not code:
        return redirect_with_error(error or "no_code")

    # ⚠️ 关键：必须用 X-Forwarded-Host 构建 redirect_uri
    # 容器内 request.base_url 是内部地址（如 http://myapp:8000/），
    # 而 OIDC provider 期望的是用户浏览器看到的外部地址
    forwarded_host  = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
    forwarded_proto = request.headers.get("x-forwarded-proto", "https")
    redirect_uri = f"{forwarded_proto}://{forwarded_host}/auth/oidc/callback"

    try:
        # 1. 用 code 换取 access_token
        token_data = _parse.urlencode({
            "grant_type":    "authorization_code",
            "code":          code,
            "redirect_uri":  redirect_uri,
            "client_id":     OIDC_CLIENT_ID,
            "client_secret": OIDC_CLIENT_SECRET,
        }).encode()
        credentials = _b64.b64encode(f"{OIDC_CLIENT_ID}:{OIDC_CLIENT_SECRET}".encode()).decode()
        token_req = _req.Request(OIDC_TOKEN_URI, data=token_data, headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Authorization": f"Basic {credentials}",
        })
        with _req.urlopen(token_req, timeout=10) as r:
            token_resp = _json.loads(r.read())

        access_token = token_resp.get("access_token")
        if not access_token:
            raise ValueError(f"No access_token: {token_resp}")

        # 2. 用 access_token 获取用户信息
        userinfo_req = _req.Request(OIDC_USERINFO_URI,
                                    headers={"Authorization": f"Bearer {access_token}"})
        with _req.urlopen(userinfo_req, timeout=10) as r:
            userinfo = _json.loads(r.read())

        # 3. 从 userinfo 提取身份（字段因平台而异，做好 fallback）
        oidc_sub = userinfo.get("sub") or userinfo.get("preferred_username") or ""
        email    = userinfo.get("email") or f"{oidc_sub}@lazycat.local"
        name     = userinfo.get("name") or userinfo.get("preferred_username") or "LazyCat User"

        if not oidc_sub:
            raise ValueError("Cannot identify user from OIDC userinfo")

        # 4. 查找或创建本地用户（邮箱为唯一键）
        user = db.query(User).filter(User.email == email).first()
        is_first = db.query(User).count() == 0
        if not user:
            user = User(email=email, name=name,
                        password_hash="oidc:" + oidc_sub,  # 标记：不能用密码登录
                        is_admin=True)                       # OIDC 用户视为管理员
            db.add(user); db.commit(); db.refresh(user)
        else:
            user.is_admin = True                            # 确保管理员权限
            db.commit()

        # 5. 生成应用自己的 session/token，写入 localStorage 后跳转
        app_token = create_token(user.id, user.email)
        token_str = _json.dumps(app_token)
        return HTMLResponse(content=f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>登录中...</title></head><body>
<script>
(function() {{
    var token = {token_str};
    try {{ localStorage.setItem('app_token', token); }} catch(e) {{}}
    try {{ sessionStorage.setItem('app_token', token); }} catch(e) {{}}
    setTimeout(function() {{ window.location.replace('/'); }}, 100);
}})();
</script>
<p>正在登录，请稍候...</p>
</body></html>""")

    except Exception as e:
        import urllib.parse as _up
        print(f"[OIDC] callback error: {e}")
        return HTMLResponse(content=f"""<script>
window.location.replace('/?oidc_error={_up.quote(str(e))}');
</script>""")
```
#### 2.4 OIDC 登录用户处理

oidc_sub 是指懒猫微服登录的用户, 邮箱域名后缀统一使用 `lazycat.local`
用户统一用  `{oidc_sub}`
邮箱统一用: `{oidc_sub}@lazycat.local`


---

### 3. 前端实现

#### 3.1 初始化（页面加载时调用）

```javascript
let _oidcConfig = null;

async function initOidc() {
    // 处理 OIDC 错误回调
    const params = new URLSearchParams(window.location.search);
    const err = params.get('oidc_error');
    if (err) {
        showError('OIDC 登录失败: ' + decodeURIComponent(err));
        window.history.replaceState({}, '', window.location.pathname);
    }

    // 查询后端是否启用了 OIDC
    try {
        const res = await fetch('/auth/oidc/config');
        if (res.ok) {
            _oidcConfig = await res.json();
            if (_oidcConfig.enabled) showOidcButton();
        }
    } catch(e) { /* 静默忽略 */ }
}
```

#### 3.2 触发登录

```javascript
function doOidcLogin() {
    if (!_oidcConfig?.enabled) return;
    const redirectUri = encodeURIComponent(`${window.location.origin}/auth/oidc/callback`);
    const scope = encodeURIComponent('openid email profile groups');
    const url = `${_oidcConfig.auth_uri}?response_type=code`
              + `&client_id=${encodeURIComponent(_oidcConfig.client_id)}`
              + `&redirect_uri=${redirectUri}&scope=${scope}`;
    window.location.href = url;
}
```

#### 3.3 UI：登录按钮（默认隐藏）

```html
<!-- 放在密码登录按钮下方 -->
<div id="oidcDivider" class="hidden">
    <div>── 或使用以下方式登录 ──</div>
    <button id="btnOidcLogin" class="hidden" onclick="doOidcLogin()">
        使用懒猫微服账户登录
    </button>
</div>
```

```javascript
function showOidcButton() {
    document.getElementById('oidcDivider')?.classList.remove('hidden');
    document.getElementById('btnOidcLogin')?.classList.remove('hidden');
}
```

---

### 4. 常见陷阱 🔥

#### 陷阱 1：redirect_uri 不匹配（最常见！）

| 场景 | 值 |
|------|----|
| 前端发给 OIDC provider 的 redirect_uri | `https://myapp.xxx.heiyu.space/auth/oidc/callback` |
| 后端用 `request.base_url` 构建的（❌ 错误） | `http://myapp:8000/auth/oidc/callback` |

**症状**：Grant Access 后回到登录页，没有报错（异常被 catch 静默处理）。

**修复**：必须使用 `X-Forwarded-Host` + `X-Forwarded-Proto` 请求头构建：
```python
forwarded_host  = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
forwarded_proto = request.headers.get("x-forwarded-proto", "https")
redirect_uri = f"{forwarded_proto}://{forwarded_host}/auth/oidc/callback"
```

#### 陷阱 2：镜像架构不匹配

Mac 本地 Docker build 默认生成 arm64 镜像，懒猫设备是 amd64：
```bash
# ❌ 默认构建（arm64，懒猫设备无法运行）
docker build -t myapp:latest .

# ✅ 必须指定 amd64
docker buildx build --platform linux/amd64 -t myapp:amd64 --load .
```

复制镜像也要指定架构：
```bash
lzc-cli appstore copy-image myimage:tag --arch amd64
```

#### 陷阱 3：token 写入 localStorage 后立即跳转导致丢失

```html
<!-- ❌ 立即跳转，localStorage 可能未写完 -->
<script>
localStorage.setItem('token', '...');
window.location.href = '/';
</script>

<!-- ✅ 100ms 延迟确保写入完成 -->
<script>
localStorage.setItem('token', '...');
setTimeout(function() { window.location.replace('/'); }, 100);
</script>
```

#### 陷阱 4：Docker Hub 被懒猫设备封锁

平台设备无法直接拉取 Docker Hub 镜像，必须先复制到懒猫 registry：
```bash
# 推到 Docker Hub
docker push myusername/myapp:tag

# 复制到懒猫 registry（结果中会给出新地址）
lzc-cli appstore copy-image myusername/myapp:tag --arch amd64
# → uploaded: registry.lazycat.cloud/xxx/myusername/myapp:哈希值

# 在 manifest.yml 中使用新地址
image: registry.lazycat.cloud/xxx/myusername/myapp:哈希值
```

---

### 5. OIDC 集成完整检查清单

- [ ] `manifest.yml` 的 `application` 节点添加了 `oidc_redirect_path`
- [ ] 5 个 `LAZYCAT_AUTH_OIDC_*` 环境变量透传到服务容器
- [ ] 后端有 `/auth/oidc/config` 接口（供前端检测 OIDC 是否可用）
- [ ] 后端有 `/auth/oidc/callback` 接口（路径与 `oidc_redirect_path` 一致）
- [ ] `redirect_uri` 使用 `X-Forwarded-Host` + `X-Forwarded-Proto` 头构建（**非 `request.base_url`**）
- [ ] 回调成功后写入 token 到 localStorage，使用 `setTimeout` 延迟 100ms 再跳转
- [ ] OIDC 用户默认设为管理员（`is_admin=True`）
- [ ] 前端 OIDC 按钮默认隐藏，仅当后端返回 `enabled: true` 时显示
- [ ] 镜像使用 `--platform linux/amd64` 构建
- [ ] 镜像通过 `lzc-cli appstore copy-image --arch amd64` 复制到懒猫 registry

---

## 十四、懒猫微服 v1.5.0 适配指南（2026-04 新增）

> ⚠️ **升级提醒**：LPK v2 需配合 `lzc-cli v2.0.0+`，执行 `npm install -g @lazycatcloud/lzc-cli` 升级。

### 1. 免密登录（上架必须）🔥🔥🔥

**从 2026 年 4 月 7 日起，所有新提交的应用必须支持免密登录**，否则无法通过审核。

> 参考文档：https://developer.lazycat.cloud/store-submission-guide.html

> **选型原则**：被移植应用同时具备注册和登录能力时，优先接入 OIDC；仅有登录入口、无注册/账号创建流程的应用，才优先考虑 Inject 自动填充、HTTP Header 身份注入等其他免密登录方案。

#### 实现方案对比

| 方案 | 适用场景 | 改动量 | 推荐度 |
|------|---------|--------|--------|
| **OIDC 登录**（本文第十三章） | 应用有注册/登录账号体系，可改代码 | 中等，需后端+前端 | ⭐⭐⭐ |
| **Inject 自动填充**（`builtin://simple-inject-password`） | 不想改源码，固定密码场景 | 极低，仅改 manifest | ⭐⭐⭐ |
| **HTTP Header 身份注入** | 应用支持信任代理头方式 | 低 | ⭐⭐ |

#### 方案 A：OIDC 登录（推荐，已在第十三章详述）

用户点击"使用懒猫微服账户登录" → OIDC 授权 → 自动创建/关联本地账户 → 免密进入。

#### 方案 B：Inject 自动填充（不改源码）🔥

适用于：应用有固定的默认账号密码，或通过部署参数配置。

**步骤 1**：创建 `lzc-deploy-params.yml`（放在 LPK 包内）

```yaml
params:
  - id: login_user
    type: string
    name: "登录用户名"
    description: "应用默认登录用户名"
    default_value: "admin"
  - id: login_password
    type: secret
    name: "登录密码"
    description: "应用默认登录密码"
    default_value: "$random(len=20)"    # v1.5.0+ 支持随机默认值
```

**步骤 2**：在 `lzc-manifest.yml`（或 `manifest.yml`）中添加 `injects`

```yaml
application:
  injects:
    # 在登录页自动填充账号密码
    - id: login-autofill
      when:
        - /#login         # hash 路由登录页
        - /#signin
        - /login*         # 路径类登录页
        - /auth*
      do:
        - src: builtin://simple-inject-password
          params:
            user: "{{ index .U \"login_user\" }}"
            password: "{{ index .U \"login_password\" }}"
```

**步骤 3**：验证

安装应用后打开登录页，账号密码输入框应被自动填充并自动提交。

#### 方案 C：三阶段联动（高级，自动学习密码变更）

适用于：用户首次使用时自行创建密码，后续可能修改密码的应用。

**核心思路**：
1. **request 阶段**：拦截登录/注册/改密 API，从请求体提取用户名和密码存入 `ctx.flow`
2. **response 阶段**：仅在响应成功（2xx）时，将 `ctx.flow` 中的值持久化到 `ctx.persist`
3. **browser 阶段**：登录页从 `ctx.persist` 读取并自动填充

```yaml
application:
  injects:
    # 1. request 阶段：捕获登录/注册请求中的用户名密码
    - id: capture-credentials
      auth_required: false
      on: request
      when:
        - /api/login*
        - /api/auth*
      do: |
        let payload = null;
        try { payload = ctx.body.getJSON(); } catch { return; }
        if (!payload) return;
        const user = payload.username || payload.email || "";
        const pass = payload.password || "";
        if (user) ctx.flow.set("pending_user", user);
        if (pass) ctx.flow.set("pending_pass", pass);

    # 2. response 阶段：成功时持久化
    - id: commit-credentials
      auth_required: false
      on: response
      when:
        - /api/login*
        - /api/auth*
      do: |
        if (ctx.status < 200 || ctx.status >= 300) return;
        const user = ctx.flow.get("pending_user");
        const pass = ctx.flow.get("pending_pass");
        if (user) ctx.persist.set("app.username", user);
        if (pass) ctx.persist.set("app.password", pass);

    # 3. browser 阶段：自动填充
    - id: login-autofill
      when:
        - /login*
        - /#login*
      do:
        - src: builtin://simple-inject-password
          params:
            user:
              $persist: app.username
            password:
              $persist: app.password
```

> **详细文档**：https://developer.lazycat.cloud/advanced-inject-passwordless-login.html

---

### 2. 脚本注入机制（injects）

v1.5.0 新增的核心能力，支持在 **不修改应用源码** 的前提下修改行为。

#### 三个阶段

| 阶段 | `on` 值 | 执行环境 | 典型用途 |
|------|---------|---------|---------|
| **浏览器** | `browser`（默认） | 页面真实浏览器 | 自动填充、UI 修改、隐藏元素 |
| **请求** | `request` | lzcinit 沙盒（转发前） | 注入认证头、请求改写、动态路由 |
| **响应** | `response` | lzcinit 沙盒（收到响应后） | 修改响应头、CORS 调整 |

#### 匹配规则要点

- `when` 支持 `*` 后缀通配：`/api/*`、`/#login`
- `#hash` 仅 `browser` 阶段有效，`request`/`response` 阶段无法匹配 hash
- `auth_required` 默认 `true`，未认证请求会跳过 inject

#### 快速示例：注入 Basic Auth Header

```yaml
application:
  injects:
    - id: inject-basic-auth
      auth_required: false
      on: request
      when:
        - /api/*
      do: |
        ctx.headers.set("Authorization", "Basic " + ctx.base64.encode("admin:admin123"));
```

> **详细文档**：https://developer.lazycat.cloud/advanced-injects.html

---

### 3. LPK v2 格式与 package.yml

v1.5.0 引入了 **LPK v2**（tar 格式），将静态包元数据从 `manifest.yml` 拆分到 `package.yml`。

#### LPK v1 vs v2 对比

| 特性 | LPK v1（zip） | LPK v2（tar） |
|------|-------------|-------------|
| 包格式 | zip | tar |
| 元数据位置 | 全在 `manifest.yml` | 静态字段在 `package.yml` |
| 内嵌镜像 | 不支持 | `images/` + `images.lock` |
| 工具要求 | `lzc-cli v1.x` | `lzc-cli v2.0.0+` |
| 兼容性 | 继续兼容 | 需 lzcos v1.5.0+ |

#### LPK v2 目录结构

```
.
├── manifest.yml          # 仅运行结构（application、services、ext_config）
├── package.yml           # 静态元数据（package、version、name、license、locales 等）
├── content.tar.gz        # 可选内容归档
├── images/               # OCI layout 内嵌镜像
├── images.lock           # 镜像 digest 锁定文件
└── META/                 # 归档元信息
```

#### package.yml 示例

```yaml
package: cloud.lazycat.app.myapp
version: 1.0.0
name: MyApp
description: "应用描述"
license: MIT
locales:
  zh:
    name: "我的应用"
    description: "应用中文描述"
  en:
    name: MyApp
    description: "Application description"
author: developer
homepage: https://github.com/xxx/myapp
min_os_version: 1.5.0
unsupported_platforms:
  - ios
  - android
```

`license` 已是上架审核必填项，必须写在 `package.yml` 中。不要随手填 `MIT` 或 `unknown`，应以源项目仓库的 `LICENSE` / `COPYING` 文件为准，优先使用 SPDX 标识；常见值包括 `MIT`、`Apache-2.0`、`GPL-3.0-only`、`AGPL-3.0-only`、`BSD-3-Clause`。

#### manifest.yml 示例（LPK v2，仅保留运行结构）

```yaml
application:
  subdomain: myapp
  multi_instance: false
  background_task: false
  routes:
    - /=http://myapp:8000/
  public_path:
    - /

services:
  myapp:
    user: root
    image: registry.lazycat.cloud/xxx/myapp:哈希值
    environment:
      - ENV_MODE=production
    binds:
      - /lzcapp/var/myapp-data:/data
    healthcheck:
      test:
        ["CMD", "curl", "-f", "http://127.0.0.1:8000/health"]
      interval: 30s
      timeout: 10s
      retries: 5
      start_period: 120s
```

> **注意**：LPK v2 的 `manifest.yml` 中**不再包含** `package`、`version`、`name`、`description`、`license`、`locales`、`author`、`homepage`、`unsupported_platforms` 等静态字段，这些全部移到 `package.yml`。

#### 打包命令

LPK v2 **必须使用 `tar` 格式**（不是 zip），否则会报错：`embedded images require tar format, zip package is not supported`。

```bash
# ❌ 错误：zip 格式（LPK v1）
zip -r myapp.lpk manifest.yml package.yml icon.png

# ✅ 正确：tar 格式（LPK v2）
cd lazycat-build
tar cf ../myapp.lpk package.yml manifest.yml icon.png
cd ..

# 安装
lzc-cli app install myapp.lpk
```

最小打包只需 3 个文件：

| 文件 | 必需 | 说明 |
|------|------|------|
| `package.yml` | ✅ | 静态元数据（包名、版本、描述、许可证、多语言） |
| `manifest.yml` | ✅ | 运行结构（路由、服务、环境变量） |
| `icon.png` | ✅ | 应用图标 |

#### 从 LPK v1 迁移到 v2

**步骤 1**：从 `manifest.yml` 中提取静态字段到 `package.yml`

以下字段应移到 `package.yml`：
- `package`、`version`、`name`、`description`、`license`
- `author`、`homepage`、`usage`
- `locales`（所有语言的 name/description）
- `unsupported_platforms`
- `min_os_version`

**步骤 2**：`manifest.yml` 仅保留运行结构

保留的字段：
- `application`（subdomain、routes、public_path、oidc_redirect_path、injects 等）
- `services`（镜像、环境变量、绑定卷、healthcheck、setup_script 等）
- `ext_config`（如有）

**步骤 3**：改用 `tar` 打包

```bash
# 旧方式（LPK v1）
zip -r myapp.lpk manifest.yml icon.png

# 新方式（LPK v2）
tar cf myapp.lpk package.yml manifest.yml icon.png
```

#### 迁移建议

对于 **已有 LPK v1 项目**：
- v1（zip 格式）**继续兼容**，现有项目无需立即迁移
- 新项目建议使用 LPK v2，将 `package`、`version`、`name`、`description`、`license`、`locales`、`author` 等静态字段从 `manifest.yml` 移到 `package.yml`
- `manifest.yml` 仅保留 `application`、`services`、`ext_config` 等运行结构

---

### 4. lzc-cli v2 统一开发工作流

v1.5.0 新增 `lzc-cli project` 命令集，覆盖完整开发部署流程：

```bash
# 升级 lzc-cli
npm install -g @lazycatcloud/lzc-cli

# 部署项目到设备
lzc-cli project deploy

# 查看项目运行信息
lzc-cli project info

# 启动/重启应用
lzc-cli project start

# 进入容器调试
lzc-cli project exec <service> -- sh

# 复制文件到/从容器
lzc-cli project cp local-file <service>:/remote/path

# 查看日志
lzc-cli project log <service>

# 同步本地代码到设备
lzc-cli project sync

# 发布 LPK
lzc-cli project release
```

> 旧的 `lzc-cli lpk install` / `lzc-cli app install` 方式仍然可用。

---

### 5. 其他兼容性变更

#### 文稿访问路径变更

```yaml
# ❌ 旧路径（deprecated，仍兼容但建议迁移）
binds:
  - /lzcapp/run/mnt/home:/data/documents

# ✅ 新路径（v1.5.0+）
binds:
  - /lzcapp/documents:/data/documents
```

#### 随机默认值

`lzc-deploy-params.yml` 的 `default_value` 支持 `$random(len=...)` 语法：

```yaml
params:
  - id: secret_key
    type: secret
    name: "Secret Key"
    default_value: "$random(len=32)"    # 自动生成 32 位随机字符串
```

#### 用户文稿访问权限收紧

v1.5.0 默认 **禁用** 应用访问用户文稿的能力。如确实需要，需显式配置：

```yaml
ext_config:
  enable_document_access: true
```

---

### 6. v1.5.0 移植检查清单

- [ ] 已安装 `lzc-cli v2.0.0+`（`npm install -g @lazycatcloud/lzc-cli`）
- [ ] 应用支持免密登录（OIDC / Inject 自动填充 / HTTP Header 认证，三选一）
- [ ] 如需访问用户文稿，已配置 `ext_config.enable_document_access: true`
- [ ] 文稿路径已迁移到 `/lzcapp/documents`（如适用）
- [ ] `package.yml` 元数据完整（name、description、license、locales 多语言）
- [ ] 应用在真实环境中测试通过，启动时间 ≤ 5 分钟

## 十五、PocketBase 应用移植专题（基于 Zublo 实践）

> 本章基于 Zublo（订阅管理应用）的移植经验，总结 PocketBase 类应用在懒猫微服环境下的特有问题和解决方案。适用于所有使用 PocketBase 作为后端的项目。

### 1. Goja JS 引擎的 ES6 语法限制 🔥🔥🔥

PocketBase 的 JSVM 使用的是 **Goja 引擎**（Go 语言实现的 JS 运行时），**不是 Node.js**，不支持许多现代 ES6+ 语法。

**不支持的语法（会导致运行时崩溃）：**

```javascript
// ❌ 对象展开运算符 — Goja 直接报语法错误
var headers = { "Content-Type": "application/json", ...customHeaders };

// ❌ for...of 循环 — 在部分 Goja 版本中不稳定
for (const item of array) { ... }

// ❌ 模板字符串 — 部分版本不支持
var url = `https://${domain}/api`;

// ❌ 解构赋值
var { name, value } = obj;
```

**安全的替代写法：**

```javascript
// ✅ 显式赋值代替展开运算符
var headers = { "Content-Type": "application/json" };
if (apiKey) headers["Authorization"] = "Bearer " + apiKey;

// ✅ 传统 for 循环
for (var i = 0; i < array.length; i++) { ... }

// ✅ 字符串拼接
var url = "https://" + domain + "/api";

// ✅ 逐个取值
var name = obj.name;
var value = obj.value;
```

**排查方法：**
```bash
# 搜索项目中的 ES6 语法
grep -rn '\.\.\.' apps/backend/pb_hooks/ --include="*.js"    # 展开运算符
grep -rn 'for.*of ' apps/backend/pb_hooks/ --include="*.js"  # for...of
grep -rn '`' apps/backend/pb_hooks/ --include="*.js"          # 模板字符串
```

> ⚠️ **陷阱：** PocketBase 的 hooks 路由文件（`*.pb.js`）和 `require()` 引入的库文件**都运行在 Goja 中**，不仅仅是 hooks 入口文件。

---

### 2. PocketBase Hidden 字段的 CRUD 陷阱 🔥🔥🔥

**症状：** 前端调用 PocketBase SDK 的 `create()` / `update()` 保存数据，界面显示"保存成功"，但数据库中对应字段始终为空。

**根本原因：** PocketBase 的 `hidden: true` 字段不仅在**读取**时不返回给客户端，在**写入**时也会被标准 SDK CRUD 端点**静默丢弃**。

**典型场景：**
```javascript
// Migration 中将敏感字段设为 hidden（出于安全考虑）
for (const f of col.fields) {
  if (f.name === "api_key") {
    f.hidden = true;  // 读取时不返回 — 符合预期
                       // 但写入时也会被丢弃 — 这是陷阱！
  }
}
```

**解决方案：** 创建自定义后端路由，使用**服务器端 Record API** 直接写入：

```javascript
// pb_hooks/routes_custom.pb.js
routerAdd("POST", "/api/custom/settings", function (e) {
  if (!e.auth) throw new ForbiddenError("Authentication required");

  var body = e.requestInfo().body || {};
  var record = $app.findRecordsByFilter("settings", "user = {:uid}", "", 1, 0, 
    { uid: e.auth.id })[0];

  // 服务器端 Record API 可以写入 hidden 字段！
  if (body.api_key) {
    record.set("api_key", String(body.api_key).trim());  // ✅ 能成功写入
  }
  
  $app.save(record);
  return e.json(200, { success: true });
});
```

前端改为调用自定义路由：
```typescript
// ❌ 标准 SDK — hidden 字段被丢弃
pb.collection("settings").update(id, { api_key: "sk-xxx" });

// ✅ 自定义路由 — 绕过 hidden 限制
fetch("/api/custom/settings", {
  method: "POST",
  headers: { Authorization: `Bearer ${token}` },
  body: JSON.stringify({ api_key: "sk-xxx" })
});
```

---

### 3. "官方镜像 + 本地补丁挂载"部署模式 🔥

当上游项目已提供官方 Docker 镜像，但你需要做少量修改（OIDC 登录、Bug 修复、前端汉化等）时，**不需要重新构建整个镜像**。

**核心思路：** 将官方镜像推送到懒猫镜像库，修改过的文件打包在 LPK 中，运行时通过 `binds` 挂载覆盖。

```yaml
# manifest.yml
services:
  myapp:
    image: registry.lazycat.cloud/yourname/app:hash  # 官方镜像
    binds:
      - /lzcapp/var/data:/app/data                         # 数据持久化
      # 以下是补丁文件挂载 ——————
      - /lzcapp/pkg/patches/oidc.pb.js:/app/hooks/oidc.pb.js      # OIDC 插件
      - /lzcapp/pkg/patches/bugfix.js:/app/hooks/lib/bugfix.js     # Bug 修复
      - /lzcapp/pkg/dist:/app/public                               # 修改过的前端
```

**LPK 打包时包含补丁文件：**
```bash
tar -cf myapp.lpk package.yml manifest.yml icon.png patches/ dist/
```

**优势：**
- 免去漫长的 Docker 镜像构建和推送（尤其是 ARM64 交叉编译）
- 补丁更新只需重新打包 LPK 并安装，秒级生效
- 上游镜像升级时，只需验证补丁兼容性即可

---

### 4. PocketBase Strict Enum 字段验证 🔥

**症状：** 前端提交表单时，后端返回 400 Bad Request，但前端可能没有正确显示错误提示，导致用户以为保存成功。

**根本原因：** PocketBase 的 Select 类型字段严格验证输入值是否在允许列表中。

```javascript
// 数据库 Schema 定义的允许值
type: Select, values: ["chatgpt", "gemini", "openrouter", "ollama"]

// ❌ 前端提交了不在列表中的值
{ type: "DeepSeek" }  // → 400 Bad Request，整条记录保存失败

// ✅ 映射到允许值
{ type: "chatgpt" }   // DeepSeek 也是 OpenAI 兼容格式，统一用 chatgpt
```

**建议：** 在前端提交前做枚举映射，或在后端自定义路由中添加 fallback：

```javascript
var allowedTypes = ["chatgpt", "gemini", "openrouter", "ollama"];
var typeValue = String(body.type || "chatgpt");
if (allowedTypes.indexOf(typeValue) === -1) {
  typeValue = "chatgpt"; // 未知类型统一 fallback
}
record.set("type", typeValue);
```

---

### 5. i18n 国际化插值变量名不能翻译

**症状：** 前端错误信息中本应显示具体错误详情的位置显示为空或原始变量标记。

**根本原因：** 翻译 JSON 文件中，将插值变量名本身也翻译了。

```json
// ❌ 错误 — 变量名 {{error}} 被翻译成了 {{错误}}
{
  "chat.error_message": "出了点问题。({{错误}})"
}

// ✅ 正确 — 变量名必须保持英文原样
{
  "chat.error_message": "出了点问题。({{error}})"
}
```

> **规则：** `{{ }}` 内的变量名是代码中的标识符，**永远不要翻译**，只翻译 `{{ }}` 外面的文案。

---

### 6. BBDuck 移植经验：打包文件集中目录 + 外部镜像发布闭环 🔥

> 本节来自 BBDuck（FastAPI + React/Vite 图片压缩工具）移植实践。适用于已经有生产 `Dockerfile`，前后端最终合并为单容器单端口应用的项目。

#### 6.1 懒猫打包文件建议集中放到独立目录

不要把 `package.yml`、`lzc-manifest.yml`、`lzc-build.yml`、`icon.png`、`.lpk` 等打包产物散落在仓库根目录。推荐统一放到 `lazycat/` 目录：

```text
project-root/
├── Dockerfile
├── docker-compose.yml
├── backend/
├── frontend/
├── docs/
└── lazycat/
    ├── package.yml
    ├── lzc-manifest.yml
    ├── lzc-build.yml
    ├── lzc-build.dev.yml
    ├── lzc-icon.png
    └── cloud.lazycat.app.xxx.lpk
```

这样做有几个好处：

- 懒猫打包配置和应用源码边界清晰。
- 不会让仓库根目录堆满平台专用文件。
- 后续重新打包时只需要进入 `lazycat/` 执行 `lzc-cli project build`。
- 多平台部署文件可以并存，例如 `docker/`、`k8s/`、`lazycat/`，互不干扰。
- 避免误把旧版根目录配置和新版 LPK v2 配置混用。

对应构建命令：

```bash
cd lazycat
lzc-cli project lint
lzc-cli project build -o cloud.lazycat.app.xxx.lpk
```

#### 6.2 `lzc-build.yml` 里的路径要按打包目录重写

如果 `lzc-build.yml` 放在 `lazycat/` 目录内，路径应该相对 `lazycat/` 写：

```yaml
manifest: ./lzc-manifest.yml
pkgout: ./
icon: ./lzc-icon.png
```

不要继续写成根目录路径，除非你明确从根目录执行并用 `-f lazycat/lzc-build.yml` 指定构建文件。最稳妥的方式是进入 `lazycat/` 后执行构建。

#### 6.3 `unsupported_platforms` 属于 `package.yml`

LPK v2 中，`unsupported_platforms` 是静态包元数据，应写在 `package.yml`，不要写进 `lzc-manifest.yml`。

如果应用不适配手机端，可以这样声明：

```yaml
unsupported_platforms:
  - ios
  - android
```

注意：`lzc-manifest.yml` 只放运行结构，例如 `application`、`services`、路由、挂载、健康检查等。

#### 6.4 图标用源项目素材生成，最终图标小于 200KB

图标建议从项目已有 Logo 生成 256x256 PNG，并放到打包目录中：

```bash
sips -s format png -z 256 256 frontend/public/app-logo.png --out lazycat/lzc-icon.png
```

生成后检查：

```bash
file lazycat/lzc-icon.png
ls -lh lazycat/lzc-icon.png
```

期望结果：

```text
PNG image data, 256 x 256
小于 200KB
```

#### 6.5 外部镜像发布推荐完整闭环：公网镜像直连 / 本地镜像 ACR 中转

不使用 `embed:` 发布时，先判断镜像来源：

- Docker Hub、GHCR、Quay 等公网可访问镜像：不要重新包一层镜像，也不要走 `embed:`，直接同步到懒猫 Registry。
- 本地 Dockerfile 构建、二次补丁或只存在于本机的镜像：先推送到 Aliyun ACR 等公网可访问仓库，再同步到懒猫 Registry。

公网镜像直接同步示例：

```bash
lzc-cli appstore copy-image redis:7-alpine --arch amd64
```

本地构建镜像中转示例：

```bash
# 1. 构建并推送 AMD64 镜像到 Aliyun ACR
ACR_IMAGE=crpi-sboagovpd8ni9xzn.cn-hangzhou.personal.cr.aliyuncs.com/mint13/your-app:lazycat-0.1.0-amd64

docker buildx build \
  --platform linux/amd64 \
  -t "${ACR_IMAGE}" \
  --push \
  .

# 2. 从 ACR 复制到懒猫官方镜像库
lzc-cli appstore copy-image "${ACR_IMAGE}" --arch amd64
```

`copy-image` 完成后会返回类似：

```text
uploaded: registry.lazycat.cloud/yourname/mint13/your-app:hash
```

然后必须把 `lzc-manifest.yml` 中的镜像改成这个懒猫 registry 地址：

```yaml
services:
  app:
    image: registry.lazycat.cloud/yourname/mint13/your-app:hash
```

不要在最终上架包里继续使用 Docker Hub、GHCR、ACR、`docker.1ms.run` 或 `docker.m.daocloud.io` 地址，否则商店 lint 或设备拉取稳定性可能出问题。

#### 6.6 Mac 上必须显式构建 AMD64

Mac 本机常见架构是 ARM64，如果直接执行：

```bash
docker build -t your-app .
```

很容易产出 ARM64 镜像，懒猫设备可能无法运行。移植时应固定：

```bash
docker buildx build --platform linux/amd64 ...
```

并用以下命令确认镜像平台：

```bash
docker buildx imagetools inspect your-dockerhub-user/your-app:tag
```

输出中应看到：

```text
Platform: linux/amd64
```

#### 6.7 安装调试优先用 release 包验证

完成 LPK 后，建议直接安装最终包调试：

```bash
lzc-cli app install lazycat/cloud.lazycat.app.xxx.lpk --apk n
```

安装后查看状态：

```bash
lzc-cli app status cloud.lazycat.app.xxx
```

如果要进入 release 项目的服务容器，注意显式指定 `--release`，避免 CLI 默认读取 `lzc-build.dev.yml`：

```bash
lzc-cli project start --release
lzc-cli project info --release
lzc-cli project exec -s app --release --tty false -- sh -lc 'uname -m && pwd'
```

如果不加 `--release`，当存在 `lzc-build.dev.yml` 时，`lzc-cli project info/log/exec` 可能会去找 `.dev` 包 ID，导致出现 `don't find app info` 之类的误判。

#### 6.8 调试检查清单

安装后至少检查：

```bash
# 应用是否 Running，容器是否 healthy
lzc-cli project info --release

# 容器内健康接口
lzc-cli project exec -s app --release --tty false -- \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=5).read().decode())"

# 容器架构
lzc-cli project exec -s app --release --tty false -- uname -m

# 关键依赖是否存在
lzc-cli project exec -s app --release --tty false -- sh -lc 'which gifsicle pngquant cwebp cjpeg jpegtran zopflipng'

# 持久化目录是否可写
lzc-cli project exec -s app --release --tty false -- sh -lc 'ls -la /lzcapp/var/data'
```

实际服务名用 `lzc-manifest.yml` 里的 `services` 名称替换，例如 BBDuck 中服务名是 `bbduck`：

```bash
lzc-cli project exec -s bbduck --release --tty false -- uname -m
```

#### 6.9 网关鉴权行为要明确记录

如果应用不配置 `public_path`，外部未登录访问应用 URL 或 API 会被懒猫网关跳转到登录页：

```text
HTTP/2 307
location: https://<box-domain>/sys/login?redirect=...
```

这是正常现象，不是 API 故障。调试 API 时应在容器内访问 `127.0.0.1:<port>`，或登录后从浏览器访问。

对于工具型应用，如果没有公开分享需求，建议初版不要配置 `public_path`，默认让懒猫网关保护整个应用。

#### 6.10 应用商店描述单独写成 Markdown

移植过程中建议额外准备用户向的应用描述文档，例如：

```text
docs/lazycat-app-description.md
```

内容重点不应只写技术特性，而要写“用户如何使用”：

- 如何打开应用。
- 如何上传文件。
- 支持哪些格式。
- 如何查看处理结果。
- 如何下载结果。
- 数据保存在哪里。
- 有哪些限制和使用建议。
- 隐私和鉴权说明。

这个文档后续可以直接转化为应用商店描述、README 部署说明或发布公告。

---

## 十六、双配置与镜像同步规范（本地测试 / Release）

迁移开源项目时，懒猫配置统一维护两套：一套用于本地迁移测试，一套用于 release 发布。这样可以做到调试阶段快速迭代，正式发布阶段镜像来源稳定、可审核、可复现。

### 1. 核心约定

- **本地迁移测试**：使用 `lzc-build.dev.yml`，只有本地构建或打补丁后的镜像写成 `embed:<alias>`，通过 LPK v2 内嵌镜像安装测试。
- **Release 发布**：使用 `lzc-build.yml`，服务镜像必须改成 `registry.lazycat.cloud/...`，不要在最终上架包中保留 Docker Hub、GitHub Container Registry、`docker.1ms.run` 或 `docker.m.daocloud.io` 地址。
- **公网镜像直连**：Docker Hub、GHCR、Quay 等懒猫服务端可公网拉取的镜像，不要走 `embed:` 和 `lzc-build.dev.yml images:`，直接执行 `lzc-cli appstore copy-image <image> --arch amd64`，使用返回的懒猫 registry 地址。
- **本地镜像中转**：本地 Dockerfile 构建、二次打补丁或只存在于本机的镜像，先构建 AMD64 并推送到 Aliyun ACR，再用 `lzc-cli appstore copy-image` 同步到懒猫官方仓库。
- **外部镜像加速**：Dockerfile 构建阶段的上游基础镜像可通过 `docker.1ms.run` 加速，例如 `docker.1ms.run/library/node:20-alpine`；如果该前缀下某些镜像失效，可替换为 `docker.m.daocloud.io`，例如 `docker.m.daocloud.io/library/node:20-alpine`。直接 `copy-image` 的公网镜像优先使用原始公开镜像名，例如 `redis:7-alpine`。
- **包管理源加速**：Dockerfile 中的 `apt` / `apk` / `npm` / `pnpm` / `yarn` / `pip` / Poetry / maven 等安装源优先改为国内镜像，避免构建阶段卡在默认国外源。
- **镜像来源标记**：同步结果要区分 `public` 与 `local` 两类来源，`public` 表示公网镜像直接同步，`local` 表示本地构建镜像经 ACR 中转后同步。
- **配置分流原则**：`lzc-cli project deploy` 默认优先读取 `lzc-build.dev.yml`；`lzc-cli project release` 只读取 `lzc-build.yml`。

推荐目录结构：

```text
project-root/
├── Dockerfile.lzc
├── src/
└── lazycat/
    ├── package.yml
    ├── lzc-manifest.yml
    ├── lzc-build.yml              # release 配置
    ├── lzc-build.dev.yml          # 本地迁移测试配置
    ├── lzc-icon.png
    ├── image-map.release.txt      # 同步脚本生成，区分 public/local 并记录懒猫 registry 地址
    └── scripts/
        └── sync-release-images.sh # release 镜像同步脚本模板
```

### 2. `lzc-manifest.yml` 中用 build 宏区分镜像来源

`lzc-manifest.yml` 只维护一份，通过 `#@build if profile=dev` / `#@build else` 切换 dev 与 release 镜像：

```yaml
application:
  subdomain: myapp
  routes:
    - /=http://web:8080/

services:
  web:
    user: root
    #@build if profile=dev
    image: embed:web
    #@build else
    image: registry.lazycat.cloud/yourname/mint13/myapp-web:hash
    #@build end
    environment:
      - BASE_URL=https://${LAZYCAT_APP_DOMAIN}
    binds:
      - /lzcapp/var/data:/app/data

  redis:
    image: registry.lazycat.cloud/yourname/library/redis:hash
    binds:
      - /lzcapp/var/redis:/data
```

注意：

- 本地构建镜像才需要 `#@build if profile=dev` 切到 `embed:<alias>`；例如上面的 `web`。
- 公网可访问镜像不走 `embed:`，dev 和 release 可以共用 `copy-image` 返回的懒猫 registry 地址；例如上面的 `redis`。
- 所有 `registry.lazycat.cloud/...` 必须使用同步脚本或 `lzc-cli appstore copy-image` 返回的最终地址，不能手写猜测 hash。

### 3. 本地测试配置 `lzc-build.dev.yml`

本地迁移测试阶段只把本地构建镜像放进 `images:`。自建镜像使用 `Dockerfile.lzc`，公网可访问的官方依赖镜像先执行 `copy-image`，不要再用 `dockerfile-content` 包一层 `FROM ...` 做成 embed：

```yaml
package_override:
  package: cloud.lazycat.app.myapp.dev
manifest: ./lzc-manifest.yml
pkgout: ./
icon: ./lzc-icon.png
envs:
  - DEV_MODE=1
images:
  web:
    dockerfile: ../Dockerfile.lzc
    context: ..
    upstream-match: docker.1ms.run  # 如改用 docker.m.daocloud.io，这里也同步改成 docker.m.daocloud.io
```

`Dockerfile.lzc` 中也要统一使用代理源作为上游基础镜像：

```dockerfile
FROM docker.1ms.run/library/node:20-alpine AS build
WORKDIR /app
```

如果 `docker.1ms.run` 下某个镜像无法拉取，可以把同一镜像前缀替换为 `docker.m.daocloud.io`，并同步更新 `lzc-build.dev.yml` 中的 `upstream-match`：

```dockerfile
FROM docker.m.daocloud.io/library/node:20-alpine AS build
WORKDIR /app
```

Dockerfile 内部安装系统包或语言依赖时，也要优先切换为国内镜像源。常用写法：

```dockerfile
# Debian / Ubuntu: apt 源
RUN sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Alpine: apk 源
RUN sed -i 's|dl-cdn.alpinelinux.org|mirrors.aliyun.com|g' /etc/apk/repositories \
    && apk add --no-cache curl ca-certificates

# npm / pnpm / yarn
RUN npm config set registry https://registry.npmmirror.com
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com

# PyPI / pip
RUN pip config set global.index-url https://mirrors.aliyun.com/pypi/simple/ \
    && pip config set install.trusted-host mirrors.aliyun.com
```

注意：不同基础镜像的源文件路径可能不同，例如 Debian 12 常见是 `/etc/apt/sources.list.d/debian.sources`，旧版 Debian / Ubuntu 可能是 `/etc/apt/sources.list`。移植时以实际镜像为准。

### 4. GPU / CUDA 依赖要改成 CPU-only

懒猫微服设备本身没有可用 GPU，移植 AI/ML 项目时不要保留 CUDA 运行时、CUDA 基础镜像或 GPU 版本 Python wheel。常见需要处理的依赖包括 `torch`、`torchvision`、`torchaudio`、`onnxruntime-gpu`、`tensorflow-gpu`、`bitsandbytes`、`xformers`、`nvidia-*`、`cupy-cuda*` 等。

推荐处理原则：

- 基础镜像不要使用 `nvidia/cuda:*`，改为普通 `python:*`、`debian:*` 或应用官方 CPU 镜像。
- PyTorch 使用 CPU wheel，不安装 `cu118`、`cu121`、`cu124` 等 CUDA 版本。
- `onnxruntime-gpu` 改为 `onnxruntime`。
- `tensorflow-gpu` 改为 `tensorflow` 或项目支持的 CPU 包。
- 删除 requirements / lock 文件中的 `nvidia-cublas-*`、`nvidia-cudnn-*`、`nvidia-cuda-*` 等 CUDA 运行库，除非包管理器确实需要且不会触发 GPU 运行时依赖。
- 如果上游默认开启 GPU 检测，启动参数或环境变量要强制走 CPU，例如 `DEVICE=cpu`、`CUDA_VISIBLE_DEVICES=""`。

PyTorch CPU-only 示例：

```dockerfile
# requirements.txt 中不要写 torch==x.y.z+cu121 这类 CUDA 版本
RUN pip install --no-cache-dir \
    --index-url https://download.pytorch.org/whl/cpu \
    torch torchvision torchaudio

# 其他普通 PyPI 依赖继续走国内镜像
RUN pip install --no-cache-dir \
    -i https://mirrors.aliyun.com/pypi/simple/ \
    --trusted-host mirrors.aliyun.com \
    -r requirements.txt
```

如果必须使用 `requirements.txt`，建议把 AI/ML 大依赖单独拆出来，避免 `-r requirements.txt` 又把 GPU 版本装回去：

```text
requirements.txt           # 普通依赖
requirements-cpu.txt       # torch / onnxruntime 等 CPU-only 依赖
```

```dockerfile
RUN pip install --no-cache-dir -r requirements-cpu.txt
RUN pip install --no-cache-dir -i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com -r requirements.txt
```

常见错误示例：

```text
torch==2.4.0+cu121
onnxruntime-gpu
tensorflow-gpu
cupy-cuda12x
nvidia-cublas-cu12
nvidia-cudnn-cu12
```

这些依赖会显著增大镜像体积，并且在无 GPU 环境中可能启动失败或退化异常。除非项目明确需要远程 GPU 服务，否则上架懒猫时都应改为 CPU-only。

本地测试命令：

```bash
cd lazycat
lzc-cli project deploy
lzc-cli project info
lzc-cli project log web
```

### 5. Release 配置 `lzc-build.yml`

Release 配置只负责正式打包，不再声明 `images:`，避免把 embed 镜像直接带进最终上架包：

```yaml
manifest: ./lzc-manifest.yml
pkgout: ./
icon: ./lzc-icon.png
```

如果应用确实需要打包静态文件或补丁文件，可以保留 `contentdir`；但服务镜像仍然建议使用懒猫官方 registry 地址。

```yaml
manifest: ./lzc-manifest.yml
contentdir: ./pkg/content
pkgout: ./
icon: ./lzc-icon.png
```

Release 打包前必须先完成镜像同步，并把 `image-map.release.txt` 中的 `registry.lazycat.cloud/...` 地址填回 `lzc-manifest.yml`。公网镜像地址直接填到服务 `image:`，本地构建镜像地址填到对应 release 分支。

### 6. 同步 release 镜像：公网镜像直连，本地镜像走 ACR

将下面脚本保存为 `lazycat/scripts/sync-release-images.sh`。它的作用是：

- 对公网可访问镜像，直接调用 `lzc-cli appstore copy-image`，拿到懒猫 registry 地址。
- 对本地构建镜像，按 `lzc-build.dev.yml` 的同一份 Dockerfile 重新构建 AMD64 镜像，推送到 Aliyun ACR，再调用 `copy-image` 同步到懒猫官方仓库。
- 在 `image-map.release.txt` 中标记 `public` / `local` 来源，避免把两类镜像混在一起。

```bash
#!/usr/bin/env bash
set -euo pipefail

ACR_REGISTRY="${ACR_REGISTRY:-crpi-sboagovpd8ni9xzn.cn-hangzhou.personal.cr.aliyuncs.com}"
ACR_NAMESPACE="${ACR_NAMESPACE:-mint13}"
APP_NAME="${APP_NAME:-your-app}"
VERSION="${VERSION:-0.1.0}"
ARCH="${ARCH:-amd64}"
PLATFORM="linux/${ARCH}"
OUT_FILE="${OUT_FILE:-image-map.release.txt}"

mkdir -p "$(dirname "${OUT_FILE}")"
: > "${OUT_FILE}"

copy_to_lazycat() {
  local kind="$1"
  local alias="$2"
  local source_image="$3"
  local output lazycat_image

  output="$(lzc-cli appstore copy-image "${source_image}" --arch "${ARCH}")"
  printf '%s\n' "${output}"

  lazycat_image="$(printf '%s\n' "${output}" | grep -o 'registry\.lazycat\.cloud[^[:space:]]*' | tail -n 1 || true)"
  if [ -n "${lazycat_image}" ]; then
    printf '%s %s %s -> %s\n' "${kind}" "${alias}" "${source_image}" "${lazycat_image}" | tee -a "${OUT_FILE}"
  else
    printf 'WARN: 未从 copy-image 输出中解析到懒猫镜像地址: %s\n' "${source_image}" >&2
  fi
}

copy_public_image() {
  local alias="$1"
  local public_image="$2"

  copy_to_lazycat "public" "${alias}" "${public_image}"
}

build_local_and_sync() {
  local alias="$1"
  local dockerfile="$2"
  local context="$3"
  local acr_image="${ACR_REGISTRY}/${ACR_NAMESPACE}/${APP_NAME}-${alias}:${VERSION}-${ARCH}"

  docker buildx build \
    --platform "${PLATFORM}" \
    -f "${dockerfile}" \
    -t "${acr_image}" \
    --push \
    "${context}"

  copy_to_lazycat "local" "${alias}" "${acr_image}"
}

# 公网可访问镜像：不要写入 lzc-build.dev.yml images，也不要做 embed
copy_public_image redis redis:7-alpine
# copy_public_image postgres postgres:16-alpine

# 自建应用镜像：与 lzc-build.dev.yml 的 images.web 保持一致
build_local_and_sync web ../Dockerfile.lzc ..

printf '\n已写入 %s。将右侧 registry.lazycat.cloud 地址填回 lzc-manifest.yml。\n' "${OUT_FILE}"
```

项目内按实际镜像替换脚本尾部即可。例如 YourRAG 这类应用可以这样写：

```bash
APP_NAME="${APP_NAME:-yourrag}"
VERSION="${VERSION:-0.1.1}"

# 本地构建镜像：走 Aliyun ACR -> 懒猫 Registry
build_local_and_sync rag-app ../Dockerfile ..

# 公网可访问依赖镜像：直接 copy-image -> 懒猫 Registry，不要 mirror_and_sync
copy_public_image db pgvector/pgvector:pg16
copy_public_image redis redis:latest
copy_public_image pgbouncer edoburu/pgbouncer
```

执行前准备：

```bash
docker login crpi-sboagovpd8ni9xzn.cn-hangzhou.personal.cr.aliyuncs.com
cd lazycat
chmod +x scripts/sync-release-images.sh
ACR_NAMESPACE=mint13 APP_NAME=myapp VERSION=0.1.0 ./scripts/sync-release-images.sh
```

注意事项：

- 公网可访问镜像必须走 `copy_public_image`，不要为了上架把它们写进 `images:` 做 embed。
- 本地构建镜像才需要 Aliyun ACR 中转；ACR 仓库必须允许懒猫服务端公网拉取，如果仓库是私有的，`lzc-cli appstore copy-image` 可能无法拉取。
- `docker.1ms.run` / `docker.m.daocloud.io` 只作为 Dockerfile 构建阶段的上游加速源，不应出现在 release 包最终的 `lzc-manifest.yml` 中，也不建议作为 `copy_public_image` 的源镜像名。
- 旧脚本中的 `mirror_and_sync` 会把公网镜像重新包一层再推 ACR；普通依赖镜像不要这样做，只有确实需要二次打补丁时才按本地构建镜像处理。
- 每次修改 Dockerfile、基础镜像版本或公网依赖镜像版本后，都要重新执行同步脚本并更新 release 镜像地址。
- Mac / ARM64 机器必须固定 `ARCH=amd64`，避免构建出懒猫设备无法运行的 ARM64 镜像。

### 7. 双配置发布检查清单

- [ ] `lzc-cli project deploy` 使用 dev 配置安装成功，本地构建镜像为 `embed:<alias>`，公网依赖镜像为懒猫 registry 地址。
- [ ] 公网可访问镜像没有写入 `lzc-build.dev.yml images:`，已通过 `lzc-cli appstore copy-image --arch amd64` 直接同步。
- [ ] `Dockerfile.lzc` 中的外部基础镜像使用 `docker.1ms.run/...`、`docker.m.daocloud.io/...` 或其他可用加速源。
- [ ] Dockerfile 中的 `apt` / `apk` / `npm` / `PyPI` 等安装源已优先切换到国内镜像。
- [ ] AI/ML 项目已移除 CUDA 基础镜像、GPU wheel 和 `nvidia-*` 运行库，PyTorch / ONNXRuntime 等已改为 CPU-only 版本。
- [ ] `scripts/sync-release-images.sh` 已在 `image-map.release.txt` 中区分 `public` 和 `local` 来源。
- [ ] 所有 `local` 镜像已推送到 Aliyun ACR，再同步到懒猫 registry。
- [ ] `lzc-cli appstore copy-image` 已返回所有 `registry.lazycat.cloud/...` 地址。
- [ ] `lzc-manifest.yml` 的 release 分支已替换为懒猫 registry 地址。
- [ ] `lzc-build.yml` 不再声明调试用 `images:`，除非明确要发布内嵌镜像包。
- [ ] `lzc-cli project release` 打出的 LPK 已安装验证，并用 `lzc-cli project info --release` 检查运行状态。

---

## 十七、文件选择器自动拦截器（有文件上传必须支持）

当前上架审核要求：只要应用存在文件上传、打开、保存、下载等文件入口，就必须支持懒猫文件选择器自动拦截器，让用户可以在“本地文件系统 / 懒猫微服”之间选择文件来源或保存位置。

参考文档：https://developer.lazycat.cloud/lazycat-file-picker-auto-intercept.html

### 1. 适用场景

- 应用页面里有 `<input type="file">` 文件上传控件。
- 应用使用浏览器 File System Access API，例如 `showOpenFilePicker()` / `showSaveFilePicker()`。
- 应用提供“打开文件”“导入文件”“上传文件”“保存文件”“导出文件”“下载结果”等入口。
- 不想改上游源码，希望通过懒猫 `injects` 注入方式完成接入。

如果应用本身没有任何文件入口，可以在移植说明或审核备注中明确说明“不涉及文件上传/打开/保存能力”。

### 2. 打包拦截器脚本

将官方脚本放进 LPK 的 `contentdir`，推荐路径：

```text
lazycat/
├── lzc-build.yml
├── lzc-manifest.yml
└── pkg/content/
    └── lazycat-injects/
        └── lzc-file-chooser-inject.js
```

`lzc-build.yml` 需要包含 `contentdir`：

```yaml
manifest: ./lzc-manifest.yml
contentdir: ./pkg/content
pkgout: ./
icon: ./lzc-icon.png
```

脚本来源使用官方文档提供的 `lzc-file-chooser-inject.js`，不要自己重写同名逻辑；后续如果官方脚本更新，应同步替换本地文件。

### 3. `lzc-manifest.yml` 注入配置

在 `application.injects` 中注入文件选择器脚本。最小配置如下：

```yaml
application:
  subdomain: myapp
  routes:
    - /=http://myapp:8080/
  injects:
    - id: open-save-chooser
      on: browser
      when:
        - /*
      do:
        - src: file:///lzcapp/pkg/content/lazycat-injects/lzc-file-chooser-inject.js
          params:
            diskRoot: /_lzc/files/home
            fallbackMime: application/octet-stream
            locale: auto
            hooks:
              fileSystemAccess: true
              fileInput: true
```

关键点：

- `hooks.fileInput: true` 用于接管 `<input type="file">`。
- `hooks.fileSystemAccess: true` 用于接管 `showOpenFilePicker()` / `showSaveFilePicker()`。
- `when` 通常先用 `/*` 覆盖全站；如果注入影响页面行为，再收窄到上传、编辑器或文件处理页面。
- `diskRoot` 默认可用 `/_lzc/files/home`，对应用户懒猫网盘根路径。

### 4. 避免注入脚本重复执行导致自定义元素重复注册 🔥

**症状**：应用页面打开后文件选择器无法弹出，浏览器控制台出现类似错误：

```text
Failed to execute 'define' on 'CustomElementRegistry':
the name "lazycat-file-chooser" has already been used with this registry
```

**根本原因**：`lzc-file-chooser-inject.js` 可能在 SPA 路由切换、页面热更新、重复匹配多条 `injects` 规则或 iframe/局部刷新场景中被重复执行。如果脚本内部没有做幂等保护，再次执行 `customElements.define("lazycat-file-chooser", ...)` 时就会抛错，后续拦截逻辑也可能中断。

**优先解决方案 1：减少重复注入来源**

```yaml
application:
  injects:
    - id: open-save-chooser
      on: browser
      when:
        - /*
      do:
        - src: file:///lzcapp/pkg/content/lazycat-injects/lzc-file-chooser-inject.js
          params:
            hooks:
              fileSystemAccess: true
              fileInput: true
```

检查点：

- 同一个脚本只保留一条 `injects` 规则，避免多个 `id` 都注入同一个文件。
- `when` 不要同时写 `/*`、`/upload*`、`/editor*` 等会重复命中同一页面的规则。
- 如果只在文件处理页面需要拦截，就把 `when` 收窄到实际页面，减少 SPA 页面切换时的重复执行机会。

**优先解决方案 2：给本地脚本加幂等保护**

如果使用的官方脚本版本还没有内置保护，可以在本地打包的 `lzc-file-chooser-inject.js` 外层增加一次性执行标记，并在注册自定义元素前先判断：

```javascript
(function () {
  if (window.__LAZYCAT_FILE_CHOOSER_INJECTED__) return;
  window.__LAZYCAT_FILE_CHOOSER_INJECTED__ = true;

  const elementName = "lazycat-file-chooser";
  if (!customElements.get(elementName)) {
    customElements.define(elementName, LazyCatFileChooser);
  }

  // 原有文件选择器拦截逻辑继续放在这里
})();
```

注意事项：

- `customElements.get(elementName)` 是关键保护，避免重复调用 `customElements.define()`。
- 一次性标记建议挂在 `window` 上，名称要足够唯一，避免和应用自己的全局变量冲突。
- 如果页面确实有多个独立 frame，每个 frame 都有自己的 `window` 和 `customElements` registry，需要分别保护。
- 后续同步官方新版本脚本时，要确认本地幂等补丁没有被覆盖。

### 5. 中文文案配置

如果应用主要面向中文用户，建议显式配置中文文案，避免默认语言判断不稳定：

```yaml
application:
  injects:
    - id: open-save-chooser
      on: browser
      when:
        - /*
      do:
        - src: file:///lzcapp/pkg/content/lazycat-injects/lzc-file-chooser-inject.js
          params:
            locale: zh-CN
            text:
              openTitle: 打开
              saveTitle: 保存
              openLocal: 从本地打开
              openLazyCat: 从懒猫微服打开
              saveLocal: 保存至本地
              saveLazyCat: 保存至懒猫微服
              cancel: 取消
            hooks:
              fileSystemAccess: true
              fileInput: true
```

### 6. 文件关联可选配置

如果应用支持打开特定文件类型，建议同时配置 `file_handler`，让懒猫文件管理器可以直接把文件交给应用处理：

```yaml
application:
  file_handler:
    mime:
      - application/pdf
      - image/png
      - image/jpeg
    actions:
      open: /?fileUrl=/%u
```

`file_handler` 不是替代拦截器；有上传/打开/保存入口时，仍然要配置 `injects` 注入拦截器。

### 7. 验证方法

安装 release 包后至少验证以下流程：

1. 打开应用页面，点击上传、打开、导入或保存按钮。
2. 页面弹出“本地文件系统 / 懒猫微服”的选择框。
3. 选择“懒猫微服”后能打开懒猫文件选择器。
4. 选择本地文件系统后，应用原有上传或保存流程仍然正常。
5. 如果配置了 `file_handler`，从懒猫文件管理器打开对应类型文件，能跳转到应用并正确加载。
6. 打开浏览器控制台，确认没有 `CustomElementRegistry` / `customElements.define` 重复注册报错。

### 8. 上架检查清单

- [ ] 已确认应用是否存在上传、打开、保存、下载等文件入口。
- [ ] 如存在文件入口，`lzc-file-chooser-inject.js` 已打包到 `contentdir`。
- [ ] `application.injects` 已配置 `open-save-chooser`。
- [ ] `<input type="file">` 场景已验证 `hooks.fileInput: true` 生效。
- [ ] `showOpenFilePicker()` / `showSaveFilePicker()` 场景已验证 `hooks.fileSystemAccess: true` 生效。
- [ ] 浏览器控制台无文件选择器脚本重复注入或自定义元素重复注册报错。
- [ ] 如应用支持特定文件类型打开，已按需配置 `file_handler`。
- [ ] 审核前已在 release 包中完成真实上传、打开、保存流程测试。

---

## 文档信息

- **版本**: v3.5
- **更新日期**: 2026-06-22
- **维护者**: mint
- **适用平台**: 懒猫微服 (Lazycat Microservice) v1.4.1+ / v1.5.0+
- **实践案例**: PandaWiki、BookHaven、n8n-workflows、Audiarr、Zest、Jellyfin、Zublo、BBDuck 等
- **相关文档**:
  - [懒猫微服开发文档](https://developer.lazycat.cloud/)
  - [应用上架审核指南](https://developer.lazycat.cloud/store-submission-guide.html)
  - [免密登录专题](https://developer.lazycat.cloud/advanced-inject-passwordless-login.html)
  - [自动拦截文件选择器](https://developer.lazycat.cloud/lazycat-file-picker-auto-intercept.html)
  - [脚本注入（injects）](https://developer.lazycat.cloud/advanced-injects.html)
  - [OIDC 集成指南](https://developer.lazycat.cloud/advanced-oidc.html)
  - [LPK v2 格式规范](https://developer.lazycat.cloud/spec/lpk-format.html)
  - [package.yml 规范](https://developer.lazycat.cloud/spec/package.html)
  - [lzc-deploy-params.yml](https://developer.lazycat.cloud/spec/deploy-params.html)
  - [懒猫微服高级环境变量](https://developer.lazycat.cloud/advanced-envs.html)
  - [Manifest 规范](https://developer.lazycat.cloud/spec/manifest.html)
  - [系统变更日志](https://developer.lazycat.cloud/changelog.html)
