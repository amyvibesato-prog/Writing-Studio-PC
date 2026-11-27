export interface NativeSpellcheckPayload {
  x: number;
  y: number;
  misspelledWord: string;
  dictionarySuggestions: string[];
}

export interface NativeDirEntry {
  name: string;
  isDirectory: boolean;
}

export interface NativeWorkspaceFsBridge {
  readText: (rootPath: string, relSegments: string[]) => Promise<string | null>;
  writeText: (
    rootPath: string,
    relSegments: string[],
    content: string
  ) => Promise<void>;
  remove: (rootPath: string, relSegments: string[]) => Promise<void>;
  listDir: (
    rootPath: string,
    relSegments: string[]
  ) => Promise<NativeDirEntry[]>;
  exists: (rootPath: string, relSegments: string[]) => Promise<boolean>;
}

export interface WritingStudioDesktopBridge {
  isDesktopApp?: boolean;
  onSpellcheckContextMenu?: (
    cb: (payload: NativeSpellcheckPayload) => void
  ) => () => void;
  replaceMisspelling?: (replacement: string) => void;
  addWordToDictionary?: (word: string) => void;
  pickDocumentFile?: () => Promise<{ name: string; path: string } | null>;
  readTextFile?: (path: string) => Promise<string>;
  writeTextFile?: (path: string, content: string) => Promise<void>;
  pickBackupFolder?: () => Promise<{ name: string; path: string } | null>;
  writeBinaryFile?: (
    folderPath: string,
    fileName: string,
    data: Uint8Array
  ) => Promise<void>;
  openExternal?: (url: string) => void;
  getDefaultWorkspacePath?: () => Promise<string>;
  pickWorkspaceFolder?: () => Promise<{ name: string; path: string } | null>;
  fs?: NativeWorkspaceFsBridge;
}

declare global {
  interface Window {
    writingStudioDesktop?: WritingStudioDesktopBridge;
  }
}
