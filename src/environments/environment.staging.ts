import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: true, // matches prod build behavior (tree-shaking, AOT, etc.)
  isMobile: false,
  offlineMode: false,
  apiUrl: 'http://localhost:8000/api',
  chessMicroserviceUrl: 'http://localhost:3000',
  lichessToken: '',
  reverbKey: 'von-chess-key',
  reverbHost: '127.0.0.1',
  reverbPort: 8080,
  reverbScheme: 'ws',
};

