import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, forkJoin, catchError, takeUntil } from 'rxjs';

import { FormationService } from '../../../../../../services/formation.service';
import { SessionFormation, ParticipationFormation } from '../../../../../../models/formation.model';
import { DeveloppementRhService } from '../../../../../../api/services/developpement-rh.service';
import { IdentiteEmployeDto } from '../../../../../../api/models/identite-employe-dto';
import { SelecteurAgentComponent } from '../../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';

@Component({
  selector: 'app-suivi-participants',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, LucideAngularModule, SelecteurAgentComponent],
  templateUrl: './suivi-participants.component.html',
  styleUrl: './suivi-participants.component.scss',
})
export class SuiviParticipantsComponent implements OnInit, OnDestroy {

  sessionId!: string;
  session: SessionFormation | null = null;
  participants: ParticipationFormation[] = [];
  /** Employés choisis par la recherche serveur (référentiel), à inscrire (1d-2 : plus de liste de 500 fiches). */
  aInscrire: IdentiteEmployeDto[] = [];
  /** Champ de recherche, vidé après chaque choix. */
  recherche = new FormControl<string | null>(null);
  loading = false;
  inscriptionEnCours = false;

  private destroy$ = new Subject<void>();

  constructor(
    private formationService: FormationService,
    private api: DeveloppementRhService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.sessionId = this.route.snapshot.paramMap.get('id')!;
    this.loadData();
  }

  private loadData(): void {
    this.loading = true;
    forkJoin({
      session: this.formationService.getSessionById(this.sessionId).pipe(catchError(() => of(null))),
      participants: this.formationService.getParticipants(this.sessionId).pipe(catchError(() => of([]))),
    }).pipe(takeUntil(this.destroy$)).subscribe(({ session, participants }) => {
      this.loading = false;
      this.session = session;
      this.participants = participants as ParticipationFormation[];
    });
  }

  togglePresence(p: ParticipationFormation): void {
    this.formationService.marquerPresence(p.id!, !p.present).pipe(
      catchError(() => { this.toastr.error('Erreur lors de la mise à jour.', 'Erreur'); return of(null); }),
      takeUntil(this.destroy$),
    ).subscribe(r => {
      if (r) { p.present = r.present; this.toastr.success('Présence mise à jour.', 'Succès'); }
    });
  }

  toggleCompletion(p: ParticipationFormation): void {
    if (p.completee) return;
    this.formationService.marquerCompletion(p.id!).pipe(
      catchError(() => { this.toastr.error('Erreur lors de la mise à jour.', 'Erreur'); return of(null); }),
      takeUntil(this.destroy$),
    ).subscribe(r => {
      if (r) { p.completee = r.completee; p.attestationGeneree = r.attestationGeneree; this.toastr.success('Complétion enregistrée.', 'Succès'); }
    });
  }

  /** Ajoute l'employé choisi à la liste à inscrire (sauf déjà inscrit ou déjà choisi), puis vide la recherche. */
  onEmployeChoisi(e: IdentiteEmployeDto | null): void {
    if (!e?.id) return;
    const dejaInscrit = this.participants.some(p => p.employeId === e.id);
    if (dejaInscrit) {
      this.toastr.info(`${e.prenom} ${e.nom} est déjà inscrit(e).`, 'Information');
    } else if (!this.aInscrire.some(x => x.id === e.id)) {
      this.aInscrire.push(e);
    }
    this.recherche.setValue(null);
  }

  retirer(id: string | undefined): void {
    this.aInscrire = this.aInscrire.filter(x => x.id !== id);
  }

  /** Une inscription par employé, sur la route du serveur (identité recopiée depuis la fiche). */
  inscrireParticipants(): void {
    if (this.aInscrire.length === 0) return;
    this.inscriptionEnCours = true;
    forkJoin(this.aInscrire.map(e =>
      this.api.addParticipantFormation({ sessionId: this.sessionId, body: { employeId: e.id } }).pipe(
        catchError(err => {
          this.toastr.error(err?.error?.message ?? `Inscription impossible : ${e.prenom} ${e.nom}.`, 'Erreur');
          return of(null);
        }),
      ),
    )).pipe(takeUntil(this.destroy$)).subscribe(r => {
      this.inscriptionEnCours = false;
      const reussies = r.filter(x => x !== null).length;
      if (reussies > 0) this.toastr.success(`${reussies} participant(s) inscrit(s).`, 'Succès');
      this.aInscrire = [];
      this.loadData();
    });
  }

  retour(): void { this.router.navigate(['/admin/rh/developpement-rh/formations/sessions']); }

  trackById(_: number, p: ParticipationFormation): string { return p.id ?? p.employeId; }
  trackByEmployeId(_: number, e: IdentiteEmployeDto): string { return e.id ?? ''; }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
