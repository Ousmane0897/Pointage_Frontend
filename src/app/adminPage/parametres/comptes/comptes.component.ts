import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { ComptesService } from '../../../api/services/comptes.service';
import { ProfilsService } from '../../../api/services/profils.service';
import { CompteDto } from '../../../api/models/compte-dto';
import { ProfilDto } from '../../../api/models/profil-dto';
import { ReferenceDto } from '../../../api/models/reference-dto';
import { DroitsService } from '../../../services/droits.service';
import { messageErreurServeur } from '../message-erreur';

/** Formulaire de création (CDC §13.1 : un compte part d'une fiche du Personnel, ou EXTERNE daté). */
interface FormulaireCreation {
  type: 'INTERNE' | 'EXTERNE';
  employeId: string;
  email: string;
  prenom: string;
  nom: string;
  dateExpiration: string;
  motDePasseInitial: string;
}

/** Fenêtre de modification des droits d'un compte. */
interface Edition {
  compte: CompteDto;
  profilIds: Set<string>;
  siteIds: Set<string>;
  dateExpiration: string;
}

/**
 * Paramètres et accès › Comptes (lot 1 / 1g, CDC §13.1) : liste des comptes (nom, matricule,
 * profils, périmètre, état, dernière connexion), création depuis une fiche du Personnel ou
 * compte EXTERNE avec date de fin, profils et périmètre, désactivation motivée, réactivation,
 * nouveau mot de passe provisoire.
 *
 * Le serveur tranche tout (gardes D9) ; l'écran affiche son message : 403 `RESERVE_DIRECTION`
 * (seule la Direction attribue DIRECTION, ADMIN ou un droit sensible), 403 `AUTO_MODIFICATION`,
 * 409 `DERNIERE_DIRECTION`, 409 `CONFLIT_VERSION`.
 */
@Component({
  selector: 'app-comptes',
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './comptes.component.html',
})
export class ComptesComponent implements OnInit {

  private readonly comptesApi = inject(ComptesService);
  private readonly profilsApi = inject(ProfilsService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);

  readonly MOTIF_MIN = 10;
  readonly MOT_DE_PASSE_MIN = 8;

  comptes: CompteDto[] = [];
  profils: ProfilDto[] = [];
  fiches: ReferenceDto[] = [];
  sites: ReferenceDto[] = [];
  chargement = false;
  recherche = '';
  erreur: string | null = null;

  /** Saisie ouverte (SAISIE sur `parametres.utilisateurs`) ; sinon l'écran est en lecture. */
  readonly peutSaisir = this.droits.peut('parametres.utilisateurs', 'SAISIE');

  creationOuverte = false;
  creation: FormulaireCreation = this.creationVide();
  creationProfils = new Set<string>();
  creationSites = new Set<string>();

  edition: Edition | null = null;

  desactivation: { compte: CompteDto; motif: string } | null = null;
  reinitialisation: { compte: CompteDto; motDePasse: string } | null = null;
  /** Numéro du second facteur d'un autre compte (lot 1 / 1k) : DIRECTION seule, motif obligatoire. */
  telephone: { compte: CompteDto; numero: string; motif: string } | null = null;

  /** Seul un compte DIRECTION change le numéro d'un autre compte (le serveur le vérifie : 403 RESERVE_DIRECTION). */
  readonly estDirection = (this.droits.compte?.profils ?? []).includes('DIRECTION');

  envoi = false;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    forkJoin({
      comptes: this.comptesApi.listerComptes(),
      profils: this.profilsApi.listerProfils(),
      sites: this.comptesApi.sitesDesComptes(),
    }).subscribe({
      next: r => {
        this.comptes = r.comptes;
        this.profils = r.profils.filter(p => p.actif);
        this.sites = r.sites;
        this.chargement = false;
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = messageErreurServeur(e, 'Chargement des comptes impossible.');
        this.chargement = false;
      },
    });
  }

  get comptesFiltres(): CompteDto[] {
    const q = this.recherche.trim().toLowerCase();
    if (!q) return this.comptes;
    return this.comptes.filter(c =>
      [c.nom, c.prenom, c.email, c.matricule, ...(c.profils ?? [])]
        .some(v => (v ?? '').toLowerCase().includes(q)));
  }

  nomComplet(c: CompteDto): string {
    return [c.prenom, c.nom].filter(Boolean).join(' ') || c.email || '—';
  }

  perimetre(c: CompteDto): string {
    const n = c.siteIds?.length ?? 0;
    if (n === 0) return 'Tous les sites';
    return n === 1 ? (this.libelleSite(c.siteIds![0])) : `${n} sites`;
  }

  libelleSite(id: string): string {
    return this.sites.find(s => s.id === id)?.libelle ?? id;
  }

  etat(c: CompteDto): 'ACTIF' | 'DESACTIVE' | 'VERROUILLE' {
    if (!c.actif) return 'DESACTIVE';
    if (c.verrouilleJusqua && new Date(c.verrouilleJusqua).getTime() > Date.now()) return 'VERROUILLE';
    return 'ACTIF';
  }

  // ─── Création ───────────────────────────────────────────────────────────────

  ouvrirCreation(): void {
    this.creation = this.creationVide();
    this.creationProfils = new Set();
    this.creationSites = new Set();
    this.creationOuverte = true;
    this.erreur = null;
    this.comptesApi.fichesSansCompte().subscribe({
      next: f => (this.fiches = f),
      error: () => (this.fiches = []),
    });
  }

  basculer(ensemble: Set<string>, id: string | undefined): void {
    if (!id) return;
    if (ensemble.has(id)) ensemble.delete(id); else ensemble.add(id);
  }

  creationValide(): boolean {
    const c = this.creation;
    if (c.motDePasseInitial.length < this.MOT_DE_PASSE_MIN) return false;
    if (c.type === 'INTERNE') return !!c.employeId;
    return !!c.email.trim() && !!c.nom.trim() && !!c.dateExpiration;
  }

  creer(): void {
    if (!this.creationValide() || this.envoi) return;
    const c = this.creation;
    this.envoi = true;
    this.erreur = null;
    this.comptesApi.creerCompte({
      body: {
        type: c.type,
        employeId: c.type === 'INTERNE' ? c.employeId : undefined,
        email: c.type === 'EXTERNE' ? c.email.trim() : undefined,
        prenom: c.type === 'EXTERNE' ? c.prenom.trim() : undefined,
        nom: c.type === 'EXTERNE' ? c.nom.trim() : undefined,
        dateExpiration: c.type === 'EXTERNE' ? c.dateExpiration : undefined,
        profilIds: [...this.creationProfils],
        siteIds: [...this.creationSites],
        motDePasseInitial: c.motDePasseInitial,
      },
    }).subscribe({
      next: cree => {
        this.envoi = false;
        this.creationOuverte = false;
        this.toastr.success(`Compte créé pour ${this.nomComplet(cree)}.`, 'Comptes');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Création du compte impossible.');
      },
    });
  }

  // ─── Modification des droits ────────────────────────────────────────────────

  ouvrirEdition(c: CompteDto): void {
    this.erreur = null;
    this.edition = {
      compte: c,
      profilIds: new Set(c.profilIds ?? []),
      siteIds: new Set(c.siteIds ?? []),
      dateExpiration: c.dateExpiration ?? '',
    };
  }

  enregistrerEdition(): void {
    const e = this.edition;
    if (!e?.compte.id || this.envoi) return;
    this.envoi = true;
    this.erreur = null;
    this.comptesApi.modifierCompte({
      id: e.compte.id,
      body: {
        profilIds: [...e.profilIds],
        siteIds: [...e.siteIds],
        dateExpiration: e.compte.type === 'EXTERNE' ? e.dateExpiration || undefined : undefined,
        version: e.compte.version,
      },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.edition = null;
        this.toastr.success('Droits du compte enregistrés.', 'Comptes');
        this.charger();
      },
      error: (err: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(err, 'Modification impossible.');
      },
    });
  }

  // ─── Désactivation, réactivation, mot de passe ──────────────────────────────

  ouvrirDesactivation(c: CompteDto): void {
    this.erreur = null;
    this.desactivation = { compte: c, motif: '' };
  }

  desactiver(): void {
    const d = this.desactivation;
    if (!d?.compte.id || d.motif.trim().length < this.MOTIF_MIN || this.envoi) return;
    this.envoi = true;
    this.comptesApi.desactiverCompte({ id: d.compte.id, body: { motif: d.motif.trim() } }).subscribe({
      next: () => {
        this.envoi = false;
        this.desactivation = null;
        this.toastr.success('Compte désactivé.', 'Comptes');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Désactivation impossible.');
      },
    });
  }

  reactiver(c: CompteDto): void {
    if (!c.id || this.envoi) return;
    this.envoi = true;
    this.erreur = null;
    this.comptesApi.reactiverCompte({ id: c.id }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Compte réactivé.', 'Comptes');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Réactivation impossible.');
      },
    });
  }

  ouvrirReinitialisation(c: CompteDto): void {
    this.erreur = null;
    this.reinitialisation = { compte: c, motDePasse: '' };
  }

  reinitialiser(): void {
    const r = this.reinitialisation;
    if (!r?.compte.id || r.motDePasse.length < this.MOT_DE_PASSE_MIN || this.envoi) return;
    this.envoi = true;
    this.comptesApi.reinitialiserMotDePasse({ id: r.compte.id, body: { motDePasse: r.motDePasse } }).subscribe({
      next: () => {
        this.envoi = false;
        this.reinitialisation = null;
        this.toastr.success('Mot de passe provisoire enregistré : à changer à la prochaine connexion.', 'Comptes');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Réinitialisation impossible.');
      },
    });
  }

  /** Bouton « Numéro » : DIRECTION, jamais pour soi (le titulaire passe par « Mon numéro de sécurité »). */
  peutChangerTelephone(c: CompteDto): boolean {
    return this.estDirection && !!c.email && c.email.trim().toLowerCase() !== this.droits.email();
  }

  /** Colonne « Second facteur » : exigé ou non, numéro masqué si on a le droit de le voir. */
  secondFacteur(c: CompteDto): string {
    const numero = c.telephoneSecurite || (c.telephoneSecuriteRenseigne ? 'numéro renseigné' : 'aucun numéro');
    return (c.doubleAuthentification ? 'Exigé · ' : '') + numero;
  }

  ouvrirTelephone(c: CompteDto): void {
    this.erreur = null;
    this.telephone = { compte: c, numero: '', motif: '' };
  }

  telephoneValide(): boolean {
    const t = this.telephone;
    return !!t && t.numero.trim().length >= 9 && t.motif.trim().length >= this.MOTIF_MIN;
  }

  enregistrerTelephone(): void {
    const t = this.telephone;
    if (!t?.compte.id || !this.telephoneValide() || this.envoi) return;
    this.envoi = true;
    this.comptesApi.changerTelephoneSecuriteCompte({
      id: t.compte.id, body: { telephone: t.numero.trim(), motif: t.motif.trim() },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.telephone = null;
        this.toastr.success('Numéro du second facteur enregistré.', 'Comptes');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Enregistrement du numéro impossible.');
      },
    });
  }

  private creationVide(): FormulaireCreation {
    return { type: 'INTERNE', employeId: '', email: '', prenom: '', nom: '', dateExpiration: '', motDePasseInitial: '' };
  }
}
