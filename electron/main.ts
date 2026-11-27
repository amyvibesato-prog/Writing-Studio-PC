import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1400,
  height: 880,
  isMaximized: false,
};

let mainWindow: BrowserWindow | null = null;

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState(): WindowState {
  try {
    const raw = fsSync.readFileSync(getWindowStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WindowState>;
    return {
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      width:
        typeof parsed.width === 'number' && parsed.width >= 900
          ? parsed.width
          : DEFAULT_WINDOW_STATE.width,
      height:
        typeof parsed.height === 'number' && parsed.height >= 600
          ? parsed.height
          : DEFAULT_WINDOW_STATE.height,
      isMaximized: Boolean(parsed.isMaximized),
    };
  } catch {
    return { ...DEFAULT_WINDOW_STATE };
  }
}

function saveWindowState(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  const state: WindowState = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    isMaximized,
  };
  try {
    fsSync.writeFileSync(
      getWindowStatePath(),
      JSON.stringify(state, null, 2),
      'utf-8'
    );
  } catch {
    // Ignore window state write errors
  }
}

function resolveSafePath(rootPath: string, relSegments: string[]): string {
  const resolvedRoot = path.resolve(rootPath);
  const safeSegments = relSegments.map((seg) => String(seg));
  const target = path.resolve(resolvedRoot, ...safeSegments);
  const relative = path.relative(resolvedRoot, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Неприпустимий шлях за межами робочої папки.');
  }
  return target;
}

async function getDefaultWorkspacePath(): Promise<string> {
  let targetDir = path.join(app.getPath('documents'), 'WritingStudioData');
  if (process.platform === 'win32' && fsSync.existsSync('D:\\')) {
    targetDir = 'D:\\WritingStudioData';
  }
  await fs.mkdir(targetDir, { recursive: true });
  return targetDir;
}

function createMainWindow(): void {
  const state = loadWindowState();
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(__dirname, '..', 'build', 'icon.ico');

  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0E0C0A',
    autoHideMenuBar: true,
    show: false,
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  });

  mainWindow = win;

  try {
    win.webContents.session.setSpellCheckerLanguages(['uk', 'en-US']);
  } catch {
    // Ignore if system spellchecker dictionaries are unavailable
  }

  win.once('ready-to-show', () => {
    if (state.isMaximized) {
      win.maximize();
    }
    win.show();
  });

  win.on('close', () => {
    saveWindowState(win);
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs
    }
    return { action: 'deny' };
  });

  win.webContents.on('context-menu', (_event, params) => {
    if (params.isEditable && params.misspelledWord) {
      win.webContents.send('ws:spellcheck-context-menu', {
        x: params.x,
        y: params.y,
        misspelledWord: params.misspelledWord,
        dictionarySuggestions: params.dictionarySuggestions ?? [],
      });
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    void win.loadFile(indexPath);
  }
}

function registerIpcHandlers(): void {
  ipcMain.on('ws:replace-misspelling', (event, replacement: string) => {
    if (typeof replacement === 'string' && replacement.length > 0) {
      event.sender.replaceMisspelling(replacement);
    }
  });

  ipcMain.on('ws:add-word-to-dictionary', (event, word: string) => {
    if (typeof word === 'string' && word.trim().length > 0) {
      event.sender.session.addWordToSpellCheckerDictionary(word.trim());
    }
  });

  ipcMain.on('ws:open-external', (_event, url: string) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid external links
    }
  });

  ipcMain.handle('ws:pick-document-file', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Обрати повʼязаний документ книги',
      properties: ['openFile'],
      filters: [
        { name: 'Текстові документи', extensions: ['md', 'txt', 'markdown'] },
        { name: 'Усі файли', extensions: ['*'] },
      ],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    return { name: path.basename(filePath), path: filePath };
  });

  ipcMain.handle('ws:read-text-file', async (_event, filePath: string) => {
    return fs.readFile(filePath, 'utf-8');
  });

  ipcMain.handle(
    'ws:write-text-file',
    async (_event, filePath: string, content: string) => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, content, 'utf-8');
    }
  );

  ipcMain.handle('ws:pick-backup-folder', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Обрати папку для резервних копій',
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;
    const folderPath = res.filePaths[0];
    return { name: path.basename(folderPath) || folderPath, path: folderPath };
  });

  ipcMain.handle(
    'ws:write-binary-file',
    async (
      _event,
      folderPath: string,
      fileName: string,
      data: Uint8Array
    ) => {
      const safeName = path.basename(fileName);
      await fs.mkdir(folderPath, { recursive: true });
      const target = path.join(folderPath, safeName);
      await fs.writeFile(target, Buffer.from(data));
    }
  );

  ipcMain.handle('ws:get-default-workspace', async () => {
    return getDefaultWorkspacePath();
  });

  ipcMain.handle('ws:pick-workspace-folder', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Обрати робочу папку для книг',
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;
    const folderPath = res.filePaths[0];
    return { name: path.basename(folderPath) || folderPath, path: folderPath };
  });

  ipcMain.handle(
    'ws:fs-read-text',
    async (_event, rootPath: string, relSegments: string[]) => {
      try {
        const target = resolveSafePath(rootPath, relSegments);
        return await fs.readFile(target, 'utf-8');
      } catch {
        return null;
      }
    }
  );

  ipcMain.handle(
    'ws:fs-write-text',
    async (
      _event,
      rootPath: string,
      relSegments: string[],
      content: string
    ) => {
      const target = resolveSafePath(rootPath, relSegments);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content, 'utf-8');
    }
  );

  ipcMain.handle(
    'ws:fs-remove',
    async (_event, rootPath: string, relSegments: string[]) => {
      try {
        const target = resolveSafePath(rootPath, relSegments);
        await fs.rm(target, { recursive: true, force: true });
      } catch {
        // Ignore if already absent
      }
    }
  );

  ipcMain.handle(
    'ws:fs-list-dir',
    async (_event, rootPath: string, relSegments: string[]) => {
      try {
        const target = resolveSafePath(rootPath, relSegments);
        const entries = await fs.readdir(target, { withFileTypes: true });
        return entries.map((entry) => ({
          name: entry.name,
          isDirectory: entry.isDirectory(),
        }));
      } catch {
        return [];
      }
    }
  );

  ipcMain.handle(
    'ws:fs-exists',
    async (_event, rootPath: string, relSegments: string[]) => {
      try {
        const target = resolveSafePath(rootPath, relSegments);
        await fs.access(target);
        return true;
      } catch {
        return false;
      }
    }
  );
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
