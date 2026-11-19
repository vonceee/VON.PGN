export interface AppEnvironment {
  production: boolean;
  isMobile: boolean;
  offlineMode: boolean;
  apiUrl: string;
  chessMicroserviceUrl: string;
  lichessToken?: string;
  reverbKey: string;
  reverbHost: string;
  reverbPort: number;
  reverbScheme: string;
}

