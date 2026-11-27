import { contextBridge, ipcRenderer } from 'electron';
import type {
  NativeDirEntry,
  NativeSpellcheckPayload,
  WritingStudioDesktopBridge,
} from '../src/types/desktopBridge';

const desktopBridge: WritingStudioDesktopBridge = {
  isDesktopApp: true,

  onSpellcheckContextMenu: (cb: (payload: NativeSpellcheckPayload) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: NativeSpellcheckPayload
    ) => {
      cb(payload);
    };
    ipcRenderer.on('ws:spellcheck-context-menu', listener);
    return () => {
      ipcRenderer.removeListener('ws:spellcheck-context-menu', listener);
    };
  },

  replaceMisspelling: (replacement: string) => {
    ipcRenderer.send('ws:replace-misspelling', replacement);
  },

  addWordToDictionary: (word: string) => {
    ipcRenderer.send('ws:add-word-to-dictionary', word);
  },

  pickDocumentFile: () => ipcRenderer.invoke('ws:pick-document-file'),

  readTextFile: (filePath: string) =>
    ipcRenderer.invoke('ws:read-text-file', filePath),

  writeTextFile: (filePath: string, content: string) =>
    ipcRenderer.invoke('ws:write-text-file', filePath, content),

  pickBackupFolder: () => ipcRenderer.invoke('ws:pick-backup-folder'),

  writeBinaryFile: (folderPath: string, fileName: string, data: Uint8Array) =>
    ipcRenderer.invoke('ws:write-binary-file', folderPath, fileName, data),

  openExternal: (url: string) => {
    ipcRenderer.send('ws:open-external', url);
  },

  getDefaultWorkspacePath: () => ipcRenderer.invoke('ws:get-default-workspace'),

  pickWorkspaceFolder: () => ipcRenderer.invoke('ws:pick-workspace-folder'),

  fs: {
    readText: (rootPath: string, relSegments: string[]) =>
      ipcRenderer.invoke('ws:fs-read-text', rootPath, relSegments),
    writeText: (rootPath: string, relSegments: string[], content: string) =>
      ipcRenderer.invoke('ws:fs-write-text', rootPath, relSegments, content),
    remove: (rootPath: string, relSegments: string[]) =>
      ipcRenderer.invoke('ws:fs-remove', rootPath, relSegments),
    listDir: (
      rootPath: string,
      relSegments: string[]
    ): Promise<NativeDirEntry[]> =>
      ipcRenderer.invoke('ws:fs-list-dir', rootPath, relSegments),
    exists: (rootPath: string, relSegments: string[]) =>
      ipcRenderer.invoke('ws:fs-exists', rootPath, relSegments),
  },
};

contextBridge.exposeInMainWorld('writingStudioDesktop', desktopBridge);
