import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: false,
  isMobile: false,
  offlineMode: false,
  apiUrl: 'http://localhost:8000/api',
  chessMicroserviceUrl: 'http://localhost:3000',
  lichessToken: '',
  reverbKey: 'von-chess-key',
  reverbHost: 'localhost',
  reverbPort: 8080,
  reverbScheme: 'ws',
};

