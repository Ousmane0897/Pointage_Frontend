import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { HistoriqueDisciplinaireComponent } from './historique-disciplinaire.component';
import { DossierEmployeService } from '../../../../../services/dossier-employe.service';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { DossierEmploye } from '../../../../../models/dossier-employe.model';
import { SanctionDto } from '../../../../../api/models/sanction-dto';

/**
 * Lot 1 / 1d-2 : l'historique disciplinaire lit /api/developpement-rh/sanctions/historique/{employeId}
 * par le client généré (l'ancien service appelait /employe/{id}, route inexistante).
 */
describe('HistoriqueDisciplinaireComponent', () => {
  it("charge l'historique de l'employé par historiqueSanction", () => {
    const api = creerEspion<DeveloppementRhService>('DeveloppementRhService', ['historiqueSanction']);
    api.historiqueSanction.mockReturnValue(of([
      { id: 's1', employeId: 'fiche-1', type: 'BLAME', statut: 'EXECUTEE' },
      { id: 's2', employeId: 'fiche-1', type: 'BLAME', statut: 'CONVOCATION' },
    ] as SanctionDto[]));
    const dossiers = creerEspion<DossierEmployeService>('DossierEmployeService', ['getEmployeById']);
    dossiers.getEmployeById.mockReturnValue(of({ id: 'fiche-1', nom: 'Diop', prenom: 'Moussa' } as DossierEmploye));
    TestBed.configureTestingModule({
      imports: [HistoriqueDisciplinaireComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ employeId: 'fiche-1' }) } } },
        { provide: DeveloppementRhService, useValue: api },
        { provide: DossierEmployeService, useValue: dossiers },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    });

    const fixture = TestBed.createComponent(HistoriqueDisciplinaireComponent);
    fixture.detectChanges();

    expect(api.historiqueSanction).toHaveBeenCalledWith({ employeId: 'fiche-1' });
    expect(fixture.componentInstance.sanctions).toHaveLength(2);
    expect(fixture.componentInstance.totalParType).toEqual([{ type: 'Blâme', count: 2 }]);
  });
});
