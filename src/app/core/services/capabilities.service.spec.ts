import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { CapabilitiesService } from './capabilities.service';

describe('CapabilitiesService', () => {
  let service: CapabilitiesService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CapabilitiesService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should expose capability signals', () => {
    expect(typeof service.isOfflineMode()).toBe('boolean');
    expect(typeof service.isMobileApp()).toBe('boolean');
    expect(typeof service.canSyncToCloud()).toBe('boolean');
    expect(typeof service.hasMultiplayerLobby()).toBe('boolean');
    expect(typeof service.hasMainNavigation()).toBe('boolean');
    expect(typeof service.hasFooter()).toBe('boolean');
  });
});
