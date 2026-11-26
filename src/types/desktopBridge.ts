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
}

declare global {
  interface Window {
    writingStudioDesktop?: WritingStudioDesktopBridge;
  }
}
