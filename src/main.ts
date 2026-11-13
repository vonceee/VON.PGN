import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app.component';
import { environment } from './environments/environment';
import { enableProdMode } from '@angular/core';

if (environment.production && !(environment as any).offlineMode) {
  enableProdMode();
  // Suppress all console logs in production web
  window.console.log = () => {};
  window.console.warn = () => {};
  window.console.debug = () => {};
  window.console.info = () => {};
}

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
