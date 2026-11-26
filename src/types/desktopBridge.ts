export interface NativeSpellcheckPayload {
  x: number;
  y: number;
  misspelledWord: string;
  dictionarySuggestions: string[];
}

export interface WritingStudioDesktopBridge {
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
}

declare global {
  interface Window {
    writingStudioDesktop?: WritingStudioDesktopBridge;
  }
}
