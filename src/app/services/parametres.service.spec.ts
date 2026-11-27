import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ParametresService, dureeEnTexte, nombreParametre } from './parametres.service';
import { environment } from '../../environments/environment';

describe('ParametresService', () => {
  let service: ParametresService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/parametres`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ParametresService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('ne demande les valeurs d\'un module qu\'une fois par session', () => {
    const recues: unknown[] = [];
    service.valeurs('stock').subscribe(v => recues.push(v));
    service.valeurs('stock').subscribe(v => recues.push(v));

    const req = http.expectOne(r => r.url === `${base}/valeurs` && r.params.get('module') === 'stock');
    req.flush({ 'stock.tableauBord.dormance': 'P6M' });

    expect(recues.length).toBe(2);
    expect(recues[0]).toEqual({ 'stock.tableauBord.dormance': 'P6M' });
  });

  it('vide le cache après une programmation', () => {
    service.valeurs('stock').subscribe();
    http.expectOne(`${base}/valeurs?module=stock`).flush({});

    service.programmer('stock.valorisation.seuilDerivePct', { valeur: 25, dateEffet: '2099-01-01', motif: 'Motif de test' })
      .subscribe();
    const post = http.expectOne(`${base}/stock.valorisation.seuilDerivePct/versions`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ valeur: 25, dateEffet: '2099-01-01', motif: 'Motif de test' });
    post.flush({});

    service.valeurs('stock').subscribe();
    http.expectOne(`${base}/valeurs?module=stock`).flush({});
  });

  it('annule une version avec son motif', () => {
    service.annuler('v1', 'Décision reportée').subscribe();
    const req = http.expectOne(`${base}/versions/v1/annuler`);
    expect(req.request.body).toEqual({ motif: 'Décision reportée' });
    req.flush({});
  });

  it('lit les listes de choix proposées à une date', () => {
    service.liste('entreprise.modesPaiement', '2026-06-01').subscribe();
    const req = http.expectOne(r => r.url === `${environment.apiUrl}/listes-choix/entreprise.modesPaiement`);
    expect(req.request.params.get('date')).toBe('2026-06-01');
    req.flush({ id: 'entreprise.modesPaiement', elements: [] });
  });
});

describe('dureeEnTexte / nombreParametre', () => {
  it('traduit les durées ISO 8601', () => {
    expect(dureeEnTexte('P6M')).toBe('6 mois');
    expect(dureeEnTexte('P90D')).toBe('90 jours');
    expect(dureeEnTexte('P1D')).toBe('1 jour');
    expect(dureeEnTexte('P1Y')).toBe('1 an');
    expect(dureeEnTexte('P2Y3M')).toBe('2 ans 3 mois');
    expect(dureeEnTexte(undefined)).toBe('');
  });

  it('ne renvoie un nombre que pour une valeur numérique', () => {
    expect(nombreParametre({ a: 20 }, 'a')).toBe(20);
    expect(nombreParametre({ a: '20' }, 'a')).toBeUndefined();
    expect(nombreParametre({}, 'a')).toBeUndefined();
  });
});
