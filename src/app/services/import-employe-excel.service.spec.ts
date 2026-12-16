import { firstValueFrom, of } from 'rxjs';

import { ImportEmployeExcelService } from './import-employe-excel.service';
import { DossierEmployeService } from './dossier-employe.service';

/** Règle du 16/12 : à l'import Excel, l'e-mail est facultatif ; son format est contrôlé quand il est rempli. */
describe('ImportEmployeExcelService — e-mail facultatif', () => {
  const service = new ImportEmployeExcelService({
    getEmployes: () => of({ content: [], totalElements: 0 }),
  } as unknown as DossierEmployeService);

  function ligne(email: string | undefined): Record<string, unknown> {
    const l: Record<string, unknown> = {
      agentId: '9301',
      'Matricule *': 'IMP-001',
      'Nom *': 'Fall',
      'Prénom *': 'Aminata',
      'Date de naissance *': '02/06/1993',
      'Genre *': 'Femme',
      'Nationalité *': 'Sénégalaise',
      'Poste *': 'Agent de propreté',
      'Département *': 'Exploitation',
      'Site affecté *': 'Entrepôt',
      "Date d'embauche *": '01/09/2021',
      'Statut *': 'Actif',
      'Téléphone *': '+221770000002',
      'Adresse *': 'Guédiawaye',
      'Contact urgence - Nom *': 'Awa Fall',
      'Contact urgence - Lien de parenté *': 'Sœur',
      'Contact urgence - Téléphone *': '+221770000003',
    };
    if (email !== undefined) l['Email'] = email;
    return l;
  }

  it('une ligne sans e-mail est valide, sans adresse dans le payload', async () => {
    const resultat = await firstValueFrom(service.validerLignes([ligne(undefined), { ...ligne(''), 'Matricule *': 'IMP-002', agentId: '9302' }]));
    expect(resultat.erreurs).toEqual([]);
    expect(resultat.valides).toBe(2);
    expect(resultat.lignes[0].payload?.email).toBeUndefined();
  });

  it('un e-mail rempli au mauvais format est refusé ; un e-mail valide est repris', async () => {
    const invalide = await firstValueFrom(service.validerLignes([ligne('pas-un-email')]));
    expect(invalide.erreurs.map(e => [e.colonne, e.message])).toEqual([['Email', "Format d'email invalide."]]);

    const valide = await firstValueFrom(service.validerLignes([ligne('aminata.fall@exemple.sn')]));
    expect(valide.erreurs).toEqual([]);
    expect(valide.lignes[0].payload?.email).toBe('aminata.fall@exemple.sn');
  });
});
