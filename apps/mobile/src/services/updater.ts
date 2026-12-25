// GitHub Releases 一键检查与下载安装更新（Android 原生）
// 设计：公开仓库无需 Token 即可读最新 Release；下载走官方 asset 直链（浏览器跟随重定向下载 APK）
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

export const UPDATE_REPO = 'fuyaoai/douzai-app';
export const UPDATE_REPO_URL = `https://github.com/${UPDATE_REPO}`;

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  apkUrl: string | null;
  releaseNotes: string;
  htmlUrl: string;
}

export interface DownloadProgress {
  fraction: number; // 0..1
}

export function currentAppVersion(): string {
  return (
    Constants.nativeAppVersion ||
    (Constants.expoConfig?.version as string) ||
    Application.nativeApplicationVersion ||
    '0.1.0'
  );
}

/** 语义化版本比较：a > b 返回 1，相等 0，小于 -1（支持 v1.2.3 / 1.2.3-beta.1 前缀清理） */
export function compareVersions(a: string, b: string): number {
  const clean = (v: string) => v.trim().replace(/^v/i, '').split('-')[0].split('.').map((x) => parseInt(x, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export async function checkForUpdate(repo: string = UPDATE_REPO): Promise<UpdateCheckResult> {
  const cur = currentAppVersion();
  if (Platform.OS === 'web') {
    return { currentVersion: cur, latestVersion: cur, hasUpdate: false, apkUrl: null, releaseNotes: '当前为网页预览版，请安装安卓 App 使用一键更新。', htmlUrl: UPDATE_REPO_URL };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const resp = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: ctrl.signal,
    });
    if (resp.status === 404) {
      throw new Error('还没有发布过正式安装包版本（GitHub Release 尚未创建）');
    }
    if (!resp.ok) {
      throw new Error(`检查更新失败（GitHub 返回 ${resp.status}），请检查网络后重试`);
    }
    const data: any = await resp.json();
    const latestTag: string = String(data.tag_name || '').replace(/^v/i, '');
    const assets: any[] = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.apk') && a.name.toLowerCase().includes('douzai')) || assets.find((a) => String(a.name || '').endsWith('.apk'));
    return {
      currentVersion: cur,
      latestVersion: latestTag || cur,
      hasUpdate: compareVersions(latestTag, cur) > 0 && !!apkAsset,
      apkUrl: apkAsset?.browser_download_url || null,
      releaseNotes: String(data.body || '').trim().slice(0, 1200),
      htmlUrl: String(data.html_url || UPDATE_REPO_URL),
    };
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('检查更新超时，请检查手机网络或科学上网设置（访问 GitHub 需要稳定网络）');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function launchApkInstaller(contentUri: string): Promise<void> {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1 | 268435456, // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
  });
}

export async function downloadAndInstallApk(
  apkUrl: string,
  onProgress?: (fraction: number) => void
): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('一键下载安装仅支持安卓手机；iOS 请通过 TestFlight 或系统更新渠道安装');
  }
  const fileUri = `${FileSystem.cacheDirectory || ''}douzai-update.apk`;
  try {
    const info = await FileSystem.getInfoAsync(fileUri);
    if (info.exists) await FileSystem.deleteAsync(fileUri, { idempotent: true });
  } catch {}

  const task = FileSystem.createDownloadResumable(
    apkUrl,
    fileUri,
    {
      headers: {
        Accept: 'application/octet-stream, */*',
        'User-Agent': 'Douzai-Android-Updater',
      },
    },
    (p) => {
      if (p.totalBytesExpectedToWrite > 0 && onProgress) {
        onProgress(Math.min(1, p.totalBytesWritten / p.totalBytesExpectedToWrite));
      }
    }
  );
  const res = await task.downloadAsync();
  if (!res || res.status !== 200) {
    throw new Error(`安装包下载失败（HTTP ${res?.status ?? '网络中断'}），请重试`);
  }
  onProgress?.(1);

  const contentUri = await FileSystem.getContentUriAsync(res.uri);
  try {
    await launchApkInstaller(contentUri);
  } catch (e: any) {
    // 大概率是「安装未知应用」权限未开：引导去权限设置页，并提示用户开启后回来再点「安装已下载的包」
    try {
      await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
        data: 'package:com.douzai.app',
      });
      throw new Error('系统需要先允许「豆仔」安装未知来源应用：我已帮你打开权限页，请开启「允许来自此来源的应用」后返回，再点一次检查更新。');
    } catch (inner: any) {
      if (inner?.message?.includes('安装未知来源')) throw inner;
      throw new Error(`调起系统安装器失败：${e?.message || e}。也可去 GitHub Releases 页面下载安装包手动安装。`);
    }
  }
}

export async function openReleasePage(url: string): Promise<void> {
  const { Linking } = require('react-native');
  await Linking.openURL(url);
}
