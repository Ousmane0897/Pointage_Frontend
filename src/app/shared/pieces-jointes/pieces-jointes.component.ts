import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Subject, finalize, takeUntil } from 'rxjs';

import { FichierDto } from '../../api/models/fichier-dto';
import { FichiersService } from '../../api/services/fichiers.service';
import { DroitsService } from '../../services/droits.service';
import { ParametresService } from '../../services/parametres.service';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
} from '../desactivation-dialog/desactivation-dialog.component';
import {
  CLE_ECRITURE,
  CategorieFichier,
  LIBELLES_CATEGORIE,
  TypeProprietaireFichier,
  accept,
  controlerFichier,
  estImage,
  estPdf,
  formatsAdmis,
  formaterTaille,
  messageErreurFichier,
  tailleMaxMo,
  telechargerBlob,
} from './fichiers.util';

/** Aperçu ouvert : URL locale du blob (libérée à la fermeture). */
interface Apercu {
  fichier: FichierDto;
  url: string;
  sure: SafeResourceUrl;
  image: boolean;
}

/**
 * Pièces jointes d'un propriétaire (lot 1 / 1i, F007) : liste, aperçu (image ou PDF), téléchargement,
 * dépôt, remplacement et retrait motivé.
 *
 * Tout passe par `/api/fichiers` avec le jeton (lecture en blob, jamais de lien direct). La liste
 * montre tous les fichiers du propriétaire, y compris ceux déposés depuis sa fiche (photo, fiche
 * technique) ; seules les **pièces libres** (`libre`, catégorie `categorie`) se remplacent ou se
 * retirent ici, les autres se changent depuis le formulaire du propriétaire. Les actions d'écriture
 * s'affichent avec la SAISIE sur la sous-rubrique du propriétaire (`CLE_ECRITURE`) ; le serveur
 * tranche (403, périmètre, 413, 415) et son message est affiché.
 */
@Component({
  selector: 'app-pieces-jointes',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './pieces-jointes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PiecesJointesComponent implements OnInit, OnChanges, OnDestroy {

  @Input({ required: true }) proprietaireType!: TypeProprietaireFichier;
  @Input({ required: true }) proprietaireId!: string;
  /** Catégorie des pièces déposées ici (pièce libre) ; sans elle, le bloc est en lecture. */
  @Input() categorie: CategorieFichier | null = null;
  @Input() lectureSeule = false;
  @Input() titre = 'Pièces jointes';
  /** Préfixe des `data-testid` (plusieurs blocs sur un même écran). */
  @Input() testId = 'pieces-jointes';

  fichiers: FichierDto[] = [];
  chargement = false;
  envoi = false;
  erreur: string | null = null;
  historique = false;
  apercu: Apercu | null = null;
  maxMo: number | undefined;

  readonly LIBELLES_CATEGORIE = LIBELLES_CATEGORIE;
  readonly formaterTaille = formaterTaille;

  private readonly destroy$ = new Subject<void>();
  private readonly recharge$ = new Subject<void>();

  constructor(
    private readonly api: FichiersService,
    private readonly droits: DroitsService,
    private readonly parametres: ParametresService,
    private readonly dialog: MatDialog,
    private readonly toastr: ToastrService,
    private readonly sanitizer: DomSanitizer,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    tailleMaxMo(this.parametres).pipe(takeUntil(this.destroy$)).subscribe(m => {
      this.maxMo = m;
      this.cdr.markForCheck();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['proprietaireType'] || changes['proprietaireId']) {
      this.fermerApercu();
      this.charger();
    }
  }

  ngOnDestroy(): void {
    this.fermerApercu();
    this.recharge$.next();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Dépôt, remplacement et retrait ouverts (le serveur reste juge). */
  get peutEcrire(): boolean {
    return !this.lectureSeule && !!this.categorie && this.droits.peut(CLE_ECRITURE[this.proprietaireType], 'SAISIE');
  }

  get accept(): string {
    return this.categorie ? accept(this.categorie) : '';
  }

  get formats(): string {
    return this.categorie ? formatsAdmis(this.categorie) : '';
  }

  /** Pièce libre active : la seule qui se remplace ou se retire ici. */
  modifiable(f: FichierDto): boolean {
    return this.peutEcrire && !!f.libre && f.statut === 'ACTIF';
  }

  actif(f: FichierDto): boolean {
    return f.statut === 'ACTIF';
  }

  basculerHistorique(): void {
    this.historique = !this.historique;
    this.charger();
  }

  charger(): void {
    if (!this.proprietaireType || !this.proprietaireId) return;
    this.recharge$.next();
    this.chargement = true;
    this.erreur = null;
    this.api.listerFichiers({
      proprietaireType: this.proprietaireType,
      proprietaireId: this.proprietaireId,
      historique: this.historique,
    }).pipe(
      finalize(() => { this.chargement = false; this.cdr.markForCheck(); }),
      takeUntil(this.recharge$),
      takeUntil(this.destroy$),
    ).subscribe({
      next: liste => { this.fichiers = liste; },
      error: err => {
        this.fichiers = [];
        this.erreur = messageErreurFichier(err, 'Impossible de lire les pièces jointes.');
      },
    });
  }

  choisir(evt: Event, remplace?: FichierDto): void {
    const champ = evt.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier || !this.categorie) return;
    const refus = controlerFichier(fichier, this.categorie, this.maxMo);
    if (refus) {
      this.toastr.warning(refus);
      return;
    }
    this.envoi = true;
    this.cdr.markForCheck();
    const envoi$ = remplace?.id
      ? this.api.remplacerFichier({ id: remplace.id, body: { fichier } })
      : this.api.deposerFichier({
        proprietaireType: this.proprietaireType,
        proprietaireId: this.proprietaireId,
        categorie: this.categorie,
        body: { fichier },
      });
    envoi$.pipe(
      finalize(() => { this.envoi = false; this.cdr.markForCheck(); }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: () => {
        this.toastr.success(remplace ? 'Fichier remplacé.' : 'Fichier déposé.');
        if (remplace && this.apercu?.fichier.id === remplace.id) this.fermerApercu();
        this.charger();
      },
      error: err => this.toastr.error(messageErreurFichier(err, 'Dépôt impossible.')),
    });
  }

  retirer(f: FichierDto): void {
    const id = f.id;
    if (!id) return;
    this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: 'Retirer la pièce jointe',
          libelle: f.nomOriginal ?? null,
          consequences: ["La pièce n'est plus servie ni téléchargeable."],
          action: 'Retirer',
          rappel: "Rien n'est supprimé : la pièce retirée reste dans l'historique, avec son motif.",
        },
      })
      .afterClosed()
      .pipe(takeUntil(this.destroy$))
      .subscribe(res => {
        if (!res) return;
        this.api.retirerFichier({ id, body: { motif: res.motif } }).pipe(takeUntil(this.destroy$)).subscribe({
          next: () => {
            this.toastr.success('Pièce jointe retirée.');
            if (this.apercu?.fichier.id === id) this.fermerApercu();
            this.charger();
          },
          error: err => this.toastr.error(messageErreurFichier(err, 'Retrait impossible.')),
        });
      });
  }

  telecharger(f: FichierDto): void {
    if (!f.id) return;
    this.api.lireFichier({ id: f.id, telecharger: true }).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => telechargerBlob(blob, f.nomOriginal ?? 'fichier'),
      error: err => this.toastr.error(messageErreurFichier(err, 'Téléchargement impossible.')),
    });
  }

  /** Aperçu dans la page : image ou PDF ; un autre type se télécharge. */
  ouvrirApercu(f: FichierDto): void {
    if (!f.id) return;
    if (!estImage(f.mimeType) && !estPdf(f.mimeType)) {
      this.telecharger(f);
      return;
    }
    this.api.lireFichier({ id: f.id }).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => {
        this.fermerApercu();
        const url = URL.createObjectURL(blob);
        this.apercu = {
          fichier: f,
          url,
          sure: this.sanitizer.bypassSecurityTrustResourceUrl(url),
          image: estImage(f.mimeType),
        };
        this.cdr.markForCheck();
      },
      error: err => this.toastr.error(messageErreurFichier(err, 'Aperçu impossible.')),
    });
  }

  fermerApercu(): void {
    if (this.apercu) URL.revokeObjectURL(this.apercu.url);
    this.apercu = null;
    this.cdr.markForCheck();
  }

  libelleStatut(f: FichierDto): string {
    switch (f.statut) {
      case 'REMPLACE': return 'Remplacé';
      case 'RETIRE': return 'Retiré';
      case 'ARCHIVE': return 'Archivé';
      default: return 'Actif';
    }
  }
}
