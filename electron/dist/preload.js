"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// Query main process synchronously during early init for cold-start PGN
let initialPgnData = null;
try {
    initialPgnData = electron_1.ipcRenderer.sendSync('desktop:get-initial-pgn');
}
catch (e) {
    console.warn('[Preload] Failed to get initial PGN:', e);
}
const nativeBridge = {
    isDesktop: true,
    getPendingPgn: () => {
        if (initialPgnData && initialPgnData.pgn) {
            const pgn = initialPgnData.pgn;
            initialPgnData = null; // Consume once
            return pgn;
        }
        return null;
    },
    getPendingFileName: () => {
        return initialPgnData?.name || 'Imported Study';
    },
    openFileDialog: async () => {
        return electron_1.ipcRenderer.invoke('desktop:open-file-dialog');
    },
};
// Expose on window object
electron_1.contextBridge.exposeInMainWorld('NativePgnBridge', nativeBridge);
// Forward warm-start or menu-opened PGN events to window DOM
electron_1.ipcRenderer.on('desktop:open-pgn', (_event, data) => {
    window.dispatchEvent(new CustomEvent('nativePgnOpened', { detail: data }));
});
