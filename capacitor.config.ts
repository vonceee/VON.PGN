import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'net.vonchess.app',
  appName: 'VON CHESS',
  webDir: 'dist/von-pgn/browser',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#FFFFFFFF',
    },
  },
};

export default config;

