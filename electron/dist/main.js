"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
let mainWindow = null;
let initialPgnData = null;
function findPgnArg(args) {
    for (const arg of args) {
        if (arg && typeof arg === 'string' && arg.toLowerCase().endsWith('.pgn')) {
            try {
                if (fs.existsSync(arg)) {
                    return arg;
                }
            }
            catch {
                // Ignore unreadable paths
            }
        }
    }
    return null;
}
function loadPgnFile(filePath) {
    try {
        const pgn = fs.readFileSync(filePath, 'utf-8');
        const name = path.basename(filePath);
        return { name, pgn };
    }
    catch (err) {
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
const gotTheLock = electron_1.app.requestSingleInstanceLock();
if (!gotTheLock) {
    electron_1.app.quit();
}
else {
    electron_1.app.on('second-instance', (_event, commandLine) => {
        if (mainWindow) {
            if (mainWindow.isMinimized())
                mainWindow.restore();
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
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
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
            electron_1.shell.openExternal(url);
        }
        return { action: 'deny' };
    });
    const devUrl = process.env.ELECTRON_START_URL;
    if (devUrl) {
        mainWindow.loadURL(devUrl);
    }
    else {
        const indexPath = path.resolve(__dirname, '../../dist/von-pgn/browser/index.html');
        mainWindow.loadFile(indexPath);
    }
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
// IPC Handlers
electron_1.ipcMain.on('desktop:get-initial-pgn', (event) => {
    event.returnValue = initialPgnData;
    initialPgnData = null; // Consume once
});
electron_1.ipcMain.handle('desktop:open-file-dialog', async () => {
    if (!mainWindow)
        return null;
    const result = await electron_1.dialog.showOpenDialog(mainWindow, {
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
electron_1.app.whenReady().then(() => {
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
