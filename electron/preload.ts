import { contextBridge, ipcRenderer } from 'electron';

// Query main process synchronously during early init for cold-start PGN
let initialPgnData: { name: string; pgn: string } | null = null;
try {
  initialPgnData = ipcRenderer.sendSync('desktop:get-initial-pgn');
} catch (e) {
  console.warn('[Preload] Failed to get initial PGN:', e);
}

const nativeBridge = {
  isDesktop: true,
  getPendingPgn: (): string | null => {
    if (initialPgnData && initialPgnData.pgn) {
      const pgn = initialPgnData.pgn;
      initialPgnData = null; // Consume once
      return pgn;
    }
    return null;
  },
  getPendingFileName: (): string => {
    return initialPgnData?.name || 'Imported Study';
  },
  openFileDialog: async (): Promise<{ name: string; pgn: string } | null> => {
    return ipcRenderer.invoke('desktop:open-file-dialog');
  },
};

// Expose on window object
contextBridge.exposeInMainWorld('NativePgnBridge', nativeBridge);

// Forward warm-start or menu-opened PGN events to window DOM
ipcRenderer.on('desktop:open-pgn', (_event, data: { name: string; pgn: string }) => {
  window.dispatchEvent(new CustomEvent('nativePgnOpened', { detail: data }));
});
