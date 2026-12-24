import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Subject, finalize, takeUntil } from 'rxjs';

import { FichiersService } from '../../../api/services/fichiers.service';
import { RapprochementFichierDto } from '../../../api/models/rapprochement-fichier-dto';
import {
  LIBELLES_CATEGORIE,
  LIBELLES_PROPRIETAIRE,
  estImage,
  estPdf,
  formaterTaille,
  messageErreurFichier,
  telechargerBlob,
} from '../../../shared/pieces-jointes/fichiers.util';

type Action = 'CONSERVER' | 'RETIRER';
type Statut = 'A_TRAITER' | 'TRAITE';

/** Longueur minimale du motif d'une décision : même règle que le serveur. */
export const MOTIF_DECISION_MIN = 10;

export const LIBELLES_MOTIF_FICHIER: Record<string, string> = {
  TYPE_INCONNU: 'Type non reconnu',
  TYPE_NON_ADMIS: 'Type non admis pour cette catégorie',
  TYPE_DIVERGENT: 'Type différent du type annoncé',
  TROP_VOLUMINEUX: 'Au-delà de la taille maximale',
  ECHEC_COPIE: 'Copie impossible lors de la reprise',
};

export const LIBELLES_ACTION_FICHIER: Record<Action, string> = {
  CONSERVER: 'Conserver',
  RETIRER: 'Retirer',
};

/**
 * « Fichiers à vérifier » (lot 1 / 1i, Q4 : un écran commun à tous les modules). Les fichiers repris
 * par la migration 0055 au contenu douteux sont copiés et restent servis ; chaque module les conserve
 * ou les retire ici. Le serveur ne montre que les cas des fichiers que le compte peut lire et ne
 * laisse décider (`peutDecider`) qu'avec VALIDATION sur le module du propriétaire. Une copie
 * impossible (`ECHEC_COPIE`) ne se décide pas ici : elle se règle par une migration de rattrapage.
 */
@Component({
  selector: 'app-fichiers-a-verifier',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './fichiers-a-verifier.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FichiersAVerifierComponent implements OnInit, OnDestroy {

  readonly LIBELLES_MOTIF = LIBELLES_MOTIF_FICHIER;
  readonly LIBELLES_ACTION = LIBELLES_ACTION_FICHIER;
  readonly LIBELLES_CATEGORIE = LIBELLES_CATEGORIE;
  readonly LIBELLES_PROPRIETAIRE = LIBELLES_PROPRIETAIRE;
  readonly MOTIF_MIN = MOTIF_DECISION_MIN;
  readonly formaterTaille = formaterTaille;

  statut: Statut = 'A_TRAITER';
  cas: RapprochementFichierDto[] = [];
  chargement = false;
  erreur: string | null = null;

  courant: RapprochementFichierDto | null = null;
  decision: { action: Action | null; motif: string } = { action: null, motif: '' };
  envoi = false;
  erreurDecision: string | null = null;
  apercu: { url: string; sure: SafeResourceUrl; image: boolean } | null = null;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly api: FichiersService,
    private readonly toastr: ToastrService,
    private readonly sanitizer: DomSanitizer,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.charger();
  }

  ngOnDestroy(): void {
    this.fermerApercu();
    this.destroy$.next();
    this.destroy$.complete();
  }

  basculerTraites(): void {
    this.statut = this.statut === 'TRAITE' ? 'A_TRAITER' : 'TRAITE';
    this.fermer();
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.listerFichiersAVerifier({ statut: this.statut }).pipe(
      finalize(() => { this.chargement = false; this.cdr.markForCheck(); }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: l => { this.cas = l; },
      error: err => {
        this.cas = [];
        this.erreur = messageErreurFichier(err, 'Impossible de lire les fichiers à vérifier.');
      },
    });
  }

  motif(c: RapprochementFichierDto): string {
    return (c.motif && this.LIBELLES_MOTIF[c.motif]) || c.motif || '—';
  }

  /** Type reconnu, et type annoncé quand il diffère. */
  types(c: RapprochementFichierDto): string {
    const reconnu = c.mimeType || 'inconnu';
    return c.mimeTypeDeclare && c.mimeTypeDeclare !== c.mimeType ? `${reconnu} (annoncé : ${c.mimeTypeDeclare})` : reconnu;
  }

  actions(c: RapprochementFichierDto): Action[] {
    return (c.actions ?? []).filter((a): a is Action => a === 'CONSERVER' || a === 'RETIRER');
  }

  ouvrir(c: RapprochementFichierDto): void {
    this.fermerApercu();
    this.courant = c;
    const actions = this.actions(c);
    this.decision = { action: actions.length === 1 ? actions[0] : null, motif: '' };
    this.erreurDecision = null;
  }

  fermer(): void {
    this.fermerApercu();
    this.courant = null;
    this.erreurDecision = null;
  }

  decisionValide(): boolean {
    return !!this.decision.action && this.decision.motif.trim().length >= MOTIF_DECISION_MIN;
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decision.action || !this.decisionValide()) return;
    this.envoi = true;
    this.erreurDecision = null;
    this.api.deciderFichierAVerifier({
      id: c.id,
      body: { action: this.decision.action, motif: this.decision.motif.trim(), version: c.version },
    }).pipe(
      finalize(() => { this.envoi = false; this.cdr.markForCheck(); }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: () => {
        this.toastr.success('Décision enregistrée.');
        this.fermer();
        this.charger();
      },
      error: err => { this.erreurDecision = messageErreurFichier(err, 'Décision refusée.'); },
    });
  }

  /** Contenu du fichier, lu avec le jeton : aperçu (image, PDF), sinon téléchargement. */
  voir(c: RapprochementFichierDto): void {
    if (!c.fichierId) return;
    this.api.lireFichier({ id: c.fichierId }).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => {
        const type = blob.type || c.mimeType || '';
        if (!estImage(type) && !estPdf(type)) {
          telechargerBlob(blob, c.nomOriginal ?? 'fichier');
          return;
        }
        this.fermerApercu();
        const url = URL.createObjectURL(blob);
        this.apercu = { url, sure: this.sanitizer.bypassSecurityTrustResourceUrl(url), image: estImage(type) };
        this.cdr.markForCheck();
      },
      error: err => this.toastr.error(messageErreurFichier(err, 'Lecture impossible.')),
    });
  }

  fermerApercu(): void {
    if (this.apercu) URL.revokeObjectURL(this.apercu.url);
    this.apercu = null;
    this.cdr.markForCheck();
  }
}
