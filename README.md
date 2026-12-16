# 回声 · Echo

本地离线一体化 AI 交互叙事应用：**小说主舞台 · 雾光液态玻璃剧场 · 时间锚点酒馆**。

## 核心特性
- **纯本地离线（Local-First）**：所有书目、同源故事树（`StoryNode`）、平行分支、记忆、酒馆会话、角色卡头像与生成插画均存储在本地 IndexedDB（Dexie），零云端账号依赖，支持单书（`.txt`/`.md`/`.json`/`.echo.zip`）与全量脱敏备份恢复。
- **6 套浅/深雾光液态玻璃主题 + 5 套独立阅读纸感主题**：`雾松` / `暮蓝` / `晨露` / `深空` / `松烟` / `黑曜`，全局与剧场实时同步。
- **SillyTavern / Tavo 全兼容层**：
  - PNG V2/V3 角色卡（`tEXt` / `zTXt` / `iTXt`，支持 `ccv3` / `chara` 与内嵌 `character_book`）
  - 世界书（关键词 / 副关键词逻辑 / 正则 / 常驻 / 递归扫描 / Token 预算 / 深度插入）
  - 写作预设（`prompt_order`）、正则双阶段清洗、流式 `<think>` 折叠、宏变量 `{{user}}` / `{{char}}`
  - `.txt`（UTF-8 / GB18030）/ `.md` / `.epub` 小说自动分章导入
- **多协议 BYOK 文本与生图网关**：
  - 文本：OpenAI 兼容（含 DeepSeek / OpenRouter / Azure / Ollama / 自定义中转）、Anthropic Messages、Google Gemini / Vertex 原生 SSE 流式 + 随时中止 + 真实测速与拉取模型列表
  - 生图：即梦 Seedream、OpenAI Image、SiliconFlow、Google Imagen（同步直出）与 Flux、ComfyUI（异步轮询状态机）
- **iOS 零 CORS 原生插件**：内置 Swift `EchoHttpStreamPlugin`（`URLSessionDataDelegate`），在 Capacitor iOS 原生壳内直连任意模型与本地服务无浏览器 CORS 限制。

## 本地开发与测试
```bash
npm install
npm run dev      # 启动本地开发预览（内置 /__echo_proxy 开发期跨域透传）
npm test         # 运行全部核心引擎单元测试
npm run build    # 构建生产产物至 dist/
```

## iPhone / iOS 测试安装方式

### 方式一：iPhone Safari PWA（无需 Mac，立即可用）
将 `dist/` 部署到任意静态 HTTPS 站点后，在 iPhone Safari 打开链接，点击底部分享按钮 → **「添加到主屏幕」**，即可获得无地址栏、适配刘海安全区与离线缓存的全屏本地 App。

### 方式二：原生 Capacitor iOS `.ipa` 测试包（零 CORS）
仓库已内置完整 `ios/` 原生工程与自动化构建工作流 `.github/workflows/build-ios-ipa.yml`：
1. 将本仓库推送到 GitHub；
2. 在 GitHub 仓库的 **Actions** 页手动触发 **Build iOS IPA** 工作流（运行于 `macos-15`）；
3. 下载产物 `Echo-iOS-Unsigned-IPA`（内含 `Echo-iOS-Unsigned.ipa`）；
4. 使用 **AltStore / SideStore / TrollStore** 安装至 iPhone，或在 Mac 上打开 `ios/App/App.xcworkspace` 用 Xcode 直接签名运行 / 上传 TestFlight。
