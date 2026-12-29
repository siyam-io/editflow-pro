/**
 * Lightweight, strictly-typed wrapper around Adobe CEP 12 CSInterface.
 * Designed so the UI layer stays decoupled from CEP and can swap cleanly to UXP.
 */

export interface CepHostEnvironment {
  appName: string;
  appVersion: string;
  appLocale: string;
  appUILocale: string;
  appId: string;
  isAppOnline: boolean;
}

interface RawCSInterface {
  evalScript: (script: string, callback?: (result: string) => void) => void;
  getHostEnvironment: () => CepHostEnvironment | string;
  getSystemPath: (pathType: string) => string;
  openURLInDefaultBrowser?: (url: string) => void;
}

declare global {
  interface Window {
    __adobe_cep__?: {
      evalScript: (script: string, callback?: (result: string) => void) => void;
      getHostEnvironment: () => string;
      getSystemPath: (pathType: string) => string;
      openURLInDefaultBrowser?: (url: string) => void;
    };
    CSInterface?: new () => RawCSInterface;
  }
}

export const SystemPath = {
  USER_DATA: 'userData',
  COMMON_FILES: 'commonFiles',
  MY_DOCUMENTS: 'myDocuments',
  APPLICATION: 'application',
  EXTENSION: 'extension',
  HOST_APPLICATION: 'hostApplication',
} as const;

export function isCepEnvironment(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__adobe_cep__);
}

export function getHostEnvironment(): CepHostEnvironment | null {
  if (!isCepEnvironment() || !window.__adobe_cep__) {
    return null;
  }
  try {
    const raw = window.__adobe_cep__.getHostEnvironment();
    return typeof raw === 'string' ? (JSON.parse(raw) as CepHostEnvironment) : raw;
  } catch {
    return null;
  }
}

export function getExtensionPath(): string {
  if (!isCepEnvironment() || !window.__adobe_cep__) {
    return '';
  }
  try {
    const raw = window.__adobe_cep__.getSystemPath(SystemPath.EXTENSION) || '';
    // Strip file:/// URI prefix and decode %20 spaces for ExtendScript File()/Folder() safety
    const cleaned = decodeURI(raw.replace(/^file:\/{2,3}/i, '')).replace(/\\/g, '/').replace(/\/+$/, '');
    return cleaned;
  } catch {
    return '';
  }
}

export function evalExtendScript(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!isCepEnvironment() || !window.__adobe_cep__) {
      reject(new Error('CEP runtime not detected'));
      return;
    }
    try {
      window.__adobe_cep__.evalScript(script, (result: string) => {
        if (result === 'EvalScript error.') {
          reject(new Error('ExtendScript evaluation failed. Check host script syntax.'));
          return;
        }
        resolve(result);
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/**
 * Safely encodes a JS payload as a single-quoted JSON string literal for ExtendScript.
 */
export function serializeForExtendScript(payload: unknown): string {
  const json = JSON.stringify(payload);
  return json
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
