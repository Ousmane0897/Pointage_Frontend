import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { StockV2BonEntreeService } from './stock-v2-bon-entree.service';
import { StockV2BonSortieService } from './stock-v2-bon-sortie.service';
import { StockV2InventaireService } from './stock-v2-inventaire.service';
import { environment } from '../../environments/environment';

/**
 * Refonte V3, lot 1 / 1b : bons et inventaires ne se suppriment plus. Un brouillon s'abandonne,
 * une pièce validée s'annule avec un motif ; aucun appel DELETE ni `suppression-definitive`.
 */
describe('Pièces de stock : abandon et annulation (1b)', () => {
  let http: HttpTestingController;

  interface ServicePiece {
    abandonner(id: string): Observable<unknown>;
    annuler(id: string, motif: string): Observable<unknown>;
  }

  const cas: { nom: string; jeton: unknown; chemin: string }[] = [
    { nom: 'bons d’entrée', jeton: StockV2BonEntreeService, chemin: 'stock/bons-entree' },
    { nom: 'bons de sortie', jeton: StockV2BonSortieService, chemin: 'stock/bons-sortie' },
    { nom: 'inventaires', jeton: StockV2InventaireService, chemin: 'stock/inventaires' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  cas.forEach(({ nom, jeton, chemin }) => {
    describe(nom, () => {
      const base = `${environment.apiUrl}/${chemin}`;
      let service: ServicePiece;

      beforeEach(() => {
        service = TestBed.inject(jeton as never) as ServicePiece;
      });

      it('abandonne un brouillon par POST /{id}/abandonner', () => {
        service.abandonner('42').subscribe();
        const req = http.expectOne(`${base}/42/abandonner`);
        expect(req.request.method).toBe('POST');
        req.flush({ id: '42', statut: 'ABANDONNE' });
      });

      it('annule par POST /{id}/annuler avec le motif', () => {
        service.annuler('42', 'Saisie en double du même bon').subscribe();
        const req = http.expectOne(`${base}/42/annuler`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ motif: 'Saisie en double du même bon' });
        req.flush({ id: '42', statut: 'ANNULE' });
      });

      it('n’expose plus de suppression', () => {
        const s = service as unknown as Record<string, unknown>;
        expect(s['supprimer']).toBeUndefined();
        expect(s['supprimerDefinitivement']).toBeUndefined();
      });
    });
  });
});
