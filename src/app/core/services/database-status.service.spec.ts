import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DatabaseStatusService } from './database-status.service';
import { CapabilitiesService } from './capabilities.service';
import { environment } from '../../../environments/environment';

describe('DatabaseStatusService', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('pings both backend services on browser startup when backend checks are enabled', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: CapabilitiesService, useValue: { requiresBackendHealthCheck: () => true } },
      ],
    });

    const service = TestBed.inject(DatabaseStatusService);
    service.wakeBackendServices();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(`${environment.apiUrl}/ping`, {
      method: 'GET',
      cache: 'no-store',
    });
    expect(fetchMock).toHaveBeenCalledWith(`${environment.chessMicroserviceUrl}/ping`, {
      method: 'GET',
      cache: 'no-store',
    });
  });

  it('does not ping on the server (SSR)', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: CapabilitiesService, useValue: { requiresBackendHealthCheck: () => true } },
      ],
    });

    const service = TestBed.inject(DatabaseStatusService);
    service.wakeBackendServices();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not ping when backend health checks are disabled (offline mode)', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: CapabilitiesService, useValue: { requiresBackendHealthCheck: () => false } },
      ],
    });

    const service = TestBed.inject(DatabaseStatusService);
    service.wakeBackendServices();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('swallows fetch rejections silently without setting offline state', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network error'));
    globalThis.fetch = fetchMock as typeof fetch;

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: CapabilitiesService, useValue: { requiresBackendHealthCheck: () => true } },
      ],
    });

    const service = TestBed.inject(DatabaseStatusService);
    expect(() => service.wakeBackendServices()).not.toThrow();
    await Promise.resolve();
    expect(service.isOffline()).toBe(false);
  });
});
