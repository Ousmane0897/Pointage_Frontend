import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StockV2ValorisationService } from './stock-v2-valorisation.service';

describe('StockV2ValorisationService.classerDerive', () => {
  let service: StockV2ValorisationService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(StockV2ValorisationService);
  });

  it('applique les seuils passés, comme le serveur (20 % / 40 %)', () => {
    expect(service.classerDerive(10, 20, 40)).toBeNull();
    expect(service.classerDerive(20, 20, 40)).toBe('ATTENTION');
    expect(service.classerDerive(-39.9, 20, 40)).toBe('ATTENTION');
    expect(service.classerDerive(40, 20, 40)).toBe('CRITIQUE');
  });

  it('suit une valeur programmée différente', () => {
    expect(service.classerDerive(30, 25, 60)).toBe('ATTENTION');
    expect(service.classerDerive(55, 25, 50)).toBe('CRITIQUE');
  });
});
