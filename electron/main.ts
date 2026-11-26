import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

let mainWindow: BrowserWindow | null = null;
let initialPgnData: { name: string; pgn: string } | null = null;

function findPgnArg(args: string[]): string | null {
  for (const arg of args) {
    if (arg && typeof arg === 'string' && arg.toLowerCase().endsWith('.pgn')) {
      try {
        if (fs.existsSync(arg)) {
          return arg;
        }
      } catch {
        // Ignore unreadable paths
      }
    }
  }
  return null;
}

function loadPgnFile(filePath: string): { name: string; pgn: string } | null {
  try {
    const pgn = fs.readFileSync(filePath, 'utf-8');
    const name = path.basename(filePath);
    return { name, pgn };
  } catch (err) {
    console.error('[Main] Failed to read PGN file:', filePath, err);
    return null;
  }
}

// Check cold-start argv
const coldStartPgnPath = findPgnArg(process.argv);
if (coldStartPgnPath) {
  initialPgnData = loadPgnFile(coldStartPgnPath);
}

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();

      const pgnPath = findPgnArg(commandLine);
      if (pgnPath) {
        const fileData = loadPgnFile(pgnPath);
        if (fileData) {
          mainWindow.webContents.send('desktop:open-pgn', fileData);
        }
      }
    }
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 850,
    minHeight: 600,
    backgroundColor: '#ffffff',
    title: 'VON CHESS',
    icon: path.join(__dirname, '../icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // External URLs opened in browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const indexPath = path.resolve(__dirname, '../../dist/von-pgn/browser/index.html');
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers
ipcMain.on('desktop:get-initial-pgn', (event) => {
  event.returnValue = initialPgnData;
  initialPgnData = null; // Consume once
});

ipcMain.handle('desktop:open-file-dialog', async () => {
  if (!mainWindow) return null;

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select PGN Chess File',
    filters: [
      { name: 'PGN Chess Files', extensions: ['pgn'] },
      { name: 'All Files', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    const chosenPath = result.filePaths[0];
    return loadPgnFile(chosenPath);
  }
  return null;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
