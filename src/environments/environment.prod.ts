import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: true,
  isMobile: false,
  offlineMode: false,
  apiUrl: 'https://von-pgn-be.onrender.com/api',
  chessMicroserviceUrl: 'https://von-pgn-microservice.onrender.com',
  lichessToken: '',
  reverbKey: 'von-chess-key',
  reverbHost: 'von-pgn-be.onrender.com',
  reverbPort: 443,
  reverbScheme: 'wss',
};

