# 豆仔 Douzai · 双人共餐减脂管理 App

主打「多人独立档案 + 共同进餐按比例分账」，支持手动选食物（默认单位/克重可改）、语音、拍照识实物与拍营养表、自配大模型 API（BYOK），以及 7 位可选豆仔家族 AI 搭子。

## 安卓安装与一键更新
- 仓库：`https://github.com/fuyaoai/douzai-app`
- 安装包下载页（Releases）：`https://github.com/fuyaoai/douzai-app/releases`
- 手机端一键更新入口：`我的 → 更新`（检查 GitHub Releases 最新 tag，有新版则显示更新日志与「立即下载并安装更新」按钮）
  - 首次安装来自 APK 时，安卓 8.0+ 会要求允许「豆仔」安装未知来源应用，授权一次以后升级都能直接调起系统安装器。
  - 访问与下载 GitHub Release 在国内需要手机网络能正常连接 GitHub。
- 每次发布新版（GitHub Actions 自动执行）：
  - 云端自动 patch 版本号（只升 patch 第三位），用同一把正式 keystore 签名编译 `app-release.apk`，发布到 GitHub Releases。
  - 签名钥匙备份：宿主机 `~/.config/douzai-signing/douzai-release.keystore` 与 `~/.config/secrets/douzai-release.keystore`（密码在 `~/.config/secrets/douzai_keystore_pass`），**切勿丢失或更换，否则旧版无法覆盖安装**。

## 本地工程命令
- 类型检查：`npx tsc --noEmit -p apps/mobile/tsconfig.json`
- 单元测试：`npx vitest run`
- 网页预览：`cd apps/mobile && npx expo start --web --port 8088` 或 `npx expo export --platform web`
