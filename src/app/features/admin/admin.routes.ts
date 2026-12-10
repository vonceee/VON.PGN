import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./admin-dashboard/admin-dashboard').then((m) => m.AdminDashboardComponent),
        title: 'Admin Dashboard - CHESS.PGN',
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./user-list/user-list.component').then((m) => m.UserListComponent),
        title: 'User Management - CHESS.PGN',
      },
      {
        path: 'coaches',
        loadComponent: () =>
          import('./coach-management/coach-management.component').then((m) => m.CoachManagementComponent),
        title: 'Coach Management - CHESS.PGN',
      },
      {
        path: 'coach/new',
        loadComponent: () =>
          import('./coach-editor/coach-editor.component').then((m) => m.CoachEditorComponent),
        title: 'New Coach Profile',
      },
      {
        path: 'coach/:coachId',
        loadComponent: () =>
          import('./coach-editor/coach-editor.component').then((m) => m.CoachEditorComponent),
        title: 'Edit Coach Profile',
      },

      {
        path: 'academy-enrollments',
        loadComponent: () =>
          import('./academy-enrollments/academy-enrollments.component').then((m) => m.AcademyEnrollmentsComponent),
        title: 'Academy Enrollments - CHESS.PGN',
      },
      {
        path: 'world-championships-editor',
        loadComponent: () =>
          import('./world-championships-list/world-championships-list.component').then(
            (m) => m.WorldChampionshipsListComponent
          ),
        title: 'World Championships Management - Admin',
      },
      {
        path: 'world-championships-editor/new',
        loadComponent: () =>
          import('../world-championships/matchup-editor/matchup-editor.component').then(
            (m) => m.MatchupEditorComponent
          ),
        title: 'New World Championship Story - Admin',
      },
      {
        path: 'world-championships-editor/:id',
        loadComponent: () =>
          import('../world-championships/matchup-editor/matchup-editor.component').then(
            (m) => m.MatchupEditorComponent
          ),
        title: 'Edit World Championship Story - Admin',
      },
      {
        path: 'pcap',
        loadComponent: () =>
          import('./pcap-management/pcap-management.component').then(
            (m) => m.PcapManagementComponent
          ),
        title: 'PCAP League Management - Admin',
      },
    ],
  },
];