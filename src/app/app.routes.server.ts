import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Dynamic routes with parameters — render on-demand (server-side)
  {
    path: 'user/:id',
    renderMode: RenderMode.Server,
  },
  // Auth-required routes — server-rendered (no session during prerender)
  {
    path: 'profile',
    renderMode: RenderMode.Server,
  },
  // Admin routes — always server-rendered (require auth)
  {
    path: 'admin/**',
    renderMode: RenderMode.Server,
  },
  // All other routes — render on-demand (server-side)
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
