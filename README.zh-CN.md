# 豆仔 Douzai · 双人共餐减脂管理 App

**简体中文** | [English](./README.md)

给情侣、室友、饭搭子用的热量管理 App。多人各有各的独立档案，一桌菜只录一次、按比例分摊，不用再有人
手写「那碗饭我吃了半个」。Expo / React Native + TypeScript。

![豆仔 界面](docs/screenshot.png)

## 特性

- **多人独立档案，各记各的账。** 每个成员有自己的预算、三大营养素目标和今日视图；首页可以在
  「只看 A / 只看 B / 两人对比」之间切换。
- **共餐按比例分账。** 一整桌只录一次（比如 杂粮饭 150g + 鸡胸肉 120g），再设谁吃多少——`60% / 40%`，
  或按人指定克重，或单独加一份「只属于他」的菜。营养按成员分别计算，克重守恒有校验。
- **手动记录，默认精确。** 选食物后按单位或按克重调：克、碗、个，`0.5` 步进加减。这条路完全不依赖 AI。
- **语音和拍照。** 说一句吃了什么（语音 → 文字 → 模型），或拍一张餐盘——模型拆成食物和克重，
  保存前可以逐条复核。
- **营养成分表识别。** 拍营养表（或手输数字）生成可复用的自定义食物，千焦自动换算成千卡。
- **BYOK：自带模型 Key。** 任意 OpenAI 兼容接口，内置智谱 GLM、通义千问、OpenAI、Kimi、DeepSeek
  和自定义地址预设；文本模型、视觉模型、语音模型分开配置。
- **7 位 AI 豆仔家族搭子。** 豆仔、蜜薯、阿黑、豆丁、豆沙、豆叔、小青——算账的标准完全一样，
  只是陪你说话的语气不同；它们只聊天，不做计算。
- **数据全在手机里。** 不要账号、不同步、不埋点；唯一的网络请求发往你自己配置的模型服务商。
- **安卓端一键更新。** 检查 GitHub Releases、下载 APK、交给系统安装器。

## 安装（Android）

1. 在 [Releases](https://github.com/fuyaoai/douzai-app/releases) 下载最新的 `douzai-v*.apk`。
2. 安装包用项目自己的正式 keystore 签名。安卓 8.0+ 首次会要求为「豆仔」授予一次「安装未知来源
   应用」权限，授权之后升级可以直接调起安装器。
3. 手机内更新：**我的 → 更新**。它会读取最新 tag、显示更新说明，并提供「立即下载并安装更新」。

## 本地开发

需要 Node 20+；只有构建安卓工程时才需要 JDK。

```bash
npm ci                                          # 安装 monorepo 工作区
npx tsc --noEmit -p apps/mobile/tsconfig.json    # 类型检查
npx vitest run                                   # 单元测试（营养、分账、单位换算、拍照草稿）
cd apps/mobile && npx expo start                 # Expo 开发服务器（a / w 切安卓 / 网页）
```

发版由 `.github/workflows/build-android.yml` 完成：推送 `v*` tag（或手动 `workflow_dispatch`）时，
自动升 patch 版本、跑测试门禁、用仓库 secrets 里的正式 keystore 做 prebuild、编出全架构 release
APK，并发布成 GitHub Release。

## 配置 BYOK

不内置任何 Key——在豆仔的设置里填自己的，或跑 `scripts/verify-byok-node.mjs` 冒烟测试时用环境变量：

```bash
export WB_API_KEY=sk-...                       # 必填
export WB_BASE_URL=https://api.openai.com/v1   # 必填，OpenAI 兼容的 base URL
export WB_MODEL=deepseek-v4.1-flash            # 可选
node scripts/verify-byok-node.mjs              # 让模型拆解一餐食物并断言结果
```

## 仓库结构

| 路径 | 内容 |
|---|---|
| `apps/mobile` | Expo / React Native App：今日仪表盘、日记、手动选食物、语音、拍照、搭子、我的 |
| `packages/core` | 纯 TypeScript：营养计算、共餐分账、自定义食物、LLM 提示与解析、种子食物库 |
| `scripts/` | 发版辅助脚本（安卓签名 / manifest 补丁）与 BYOK 冒烟测试 |

## 许可

本仓库没有附带 LICENSE 文件。除仓库另有说明外，版权归作者所有。
