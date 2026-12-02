declare global {
  interface Window {
    __YINGQU_CUSTOM_TITLEBAR__?: boolean;
    __YINGQU_PLATFORM__?: 'windows' | 'macos';
  }
}

// Supplied by the native window before the frontend loads.
export const isMacOS = window.__YINGQU_PLATFORM__ === 'macos';
export const titlebarHeight = window.__YINGQU_CUSTOM_TITLEBAR__ ? (isMacOS ? 40 : 32) : 0;
export const revealLabel = isMacOS ? '在访达中显示' : '在文件资源管理器中显示';
