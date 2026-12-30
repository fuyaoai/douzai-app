# 豆仔 Douzai · shared-meal weight-loss tracker

**English** | [简体中文](./README.zh-CN.md)

A calorie-tracking app for couples, friends and anyone who eats from the same table. Several
independent profiles, one meal log, and one shared meal split by ratio so nobody has to write down
"half of that bowl" twice. Built with Expo / React Native + TypeScript.

![Douzai screens](docs/screenshot.png)

## What it does

- **Independent profiles, one ledger per person.** Each member has their own budget, macro targets
  and today-view; the home screen switches between *only A* / *only B* / *both, side by side*.
- **Shared meals split by ratio.** Log the whole table once (e.g. 150g rice + 120g chicken) and set
  who ate what — `60% / 40%`, or explicit grams per person, or a personal side dish. Nutrition is
  then computed per member, and the totals are validated for weight conservation.
- **Manual logging, precise by default.** Pick foods, then adjust by unit or by weight: grams,
  bowls, pieces, with `0.5`-step steppers. No AI needed for this path.
- **Voice and photo input.** Say what you ate (speech → text → model), or shoot a plate — the model
  breaks it into foods and gram weights which you can review before saving.
- **Nutrition-label OCR.** Photograph a label (or type the numbers) and Douzai turns it into a
  reusable custom food, converting kJ to kcal.
- **BYOK — bring your own model key.** Any OpenAI-compatible endpoint; presets for Zhipu GLM, Qwen,
  OpenAI, Kimi, DeepSeek and a custom URL. Text, vision and speech models are configured separately.
- **7 AI companion personas.** 豆仔, 蜜薯, 阿黑, 豆丁, 豆沙, 豆叔, 小青 — same deterministic math, a
  different tone of coach. They talk; they never do the arithmetic.
- **Everything stays on the phone.** No account, no sync, no analytics — data lives in local
  storage and the only network calls go to the model provider you configured.
- **In-app updates on Android.** Checks GitHub Releases, downloads the APK and hands it to the
  system installer.

## Install (Android)

1. Download the latest `douzai-v*.apk` from
   [Releases](https://github.com/fuyaoai/douzai-app/releases).
2. The APK is signed with the project's release keystore. On Android 8.0+ you will be asked once to
   allow installing from unknown sources for 豆仔; after that, upgrades install straight away.
3. To update from inside the app: **我的 → 更新** (My → Update). It fetches the newest tag, shows the
   release notes and offers "立即下载并安装更新" (download and install).

## Local development

Requires Node 20+ and a JDK only if you build the Android project.

```bash
npm ci                                          # install the monorepo workspaces
npx tsc --noEmit -p apps/mobile/tsconfig.json   # type check
npx vitest run                                   # unit tests (nutrition, sharing, units, drafts)
cd apps/mobile && npx expo start                 # Expo dev server (press a / w for Android / web)
```

Releases are built by `.github/workflows/build-android.yml`: on a `v*` tag (or a manual
`workflow_dispatch`) it bumps the patch version, runs the tests, prebuilds the Android project with
the release keystore from repository secrets, builds a universal release APK and publishes it as a
GitHub Release.

## Configuring BYOK

Nothing is baked in — you paste your own key in 豆仔's settings, or pass it as environment variables
when running the smoke test in `scripts/verify-byok-node.mjs`:

```bash
export WB_API_KEY=sk-...                       # required
export WB_BASE_URL=https://api.openai.com/v1   # required, OpenAI-compatible base URL
export WB_MODEL=deepseek-v4.1-flash            # optional
node scripts/verify-byok-node.mjs              # asks the model for a food breakdown and asserts it
```

## Repository layout

| Path | What's in it |
|---|---|
| `apps/mobile` | Expo / React Native app: today dashboard, diary, manual logging, voice, photo, coach, profile |
| `packages/core` | Pure TypeScript: nutrition math, meal sharing, custom foods, LLM prompts/parsers, seed foods |
| `scripts/` | Release helpers (Android signing/manifest patches) and the BYOK smoke test |

## License

No license file is included in this repository. All rights reserved by the author unless stated
otherwise in the repository.
