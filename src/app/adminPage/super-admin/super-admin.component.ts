import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { AnnulationRequestMessage, PlanificationService } from '../../services/planification.service';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-super-admin',
    imports: [CommonModule],
    templateUrl: './super-admin.component.html',
    styleUrls: ['./super-admin.component.scss'] // ⚠ correction ici: styleUrls au pluriel
})
export class SuperAdminComponent implements OnInit, OnDestroy {

  public pendingRequests: AnnulationRequestMessage[] = [];
  public currentRequest: AnnulationRequestMessage | null = null;
  public showValidationModal = false;
  private destroy$ = new Subject<void>(); // 🔔 Subject pour gérer les désabonnements

  constructor(
    private toastr: ToastrService,
    private planifService: PlanificationService
  ) { }

  ngOnInit(): void {
    // 1️⃣ Charger les demandes en attente depuis le backend
    this.planifService.getPendingRequests().pipe(takeUntil(this.destroy$)).subscribe(requests => {
      this.pendingRequests = requests;
    });

    // Le flux temps réel `/topic/annulationRequests` n'a jamais été publié par le serveur : retiré
    // en 1k avec les autres abonnements morts. Les demandes se relisent au chargement.
  }

  openValidationModal(req: AnnulationRequestMessage) {
    this.currentRequest = req;
    this.showValidationModal = true;
  }

  closeValidationModal() {
    this.currentRequest = null;
    this.showValidationModal = false;
  }

  get pendingCount(): number {
    return this.pendingRequests.length;
  }

  openModal() {
    this.showValidationModal = true;
  }

  validate(accept: boolean, requestId: string) {
    this.planifService.validerAnnulation(requestId, accept).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastr.success(
          accept ? 'Annulation validée' : 'Annulation refusée',
          'Décision envoyée'
        );
        this.pendingRequests = this.pendingRequests.filter(r => r.planificationId !== requestId);
        if (this.currentRequest?.planificationId === requestId) { // Fermer le modal automatiquement si la demande courante a été validée/refusée
          this.closeValidationModal();
        }
      },
      error: (err) => {
        console.error(err);
        this.toastr.error('Erreur lors de la validation', 'Erreur');
      }
    });
  }


  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
