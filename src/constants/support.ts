import '../types/desktopBridge';

export const MONOBANK_JAR_URL = 'https://send.monobank.ua/jar/9FbyKfoC5S';

/**
 * Opens the author's Monobank Jar URL in the system browser (when running in
 * Electron desktop shell) or in a new browser tab via a safe anchor click.
 */
export function openMonobankSupportJar(): void {
  if (
    typeof window !== 'undefined' &&
    typeof window.writingStudioDesktop?.openExternal === 'function'
  ) {
    window.writingStudioDesktop.openExternal(MONOBANK_JAR_URL);
    return;
  }

  if (typeof document !== 'undefined') {
    const link = document.createElement('a');
    link.href = MONOBANK_JAR_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
