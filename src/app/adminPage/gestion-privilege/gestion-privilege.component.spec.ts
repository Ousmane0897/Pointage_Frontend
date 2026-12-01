import { creerEspion } from '../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GestionPrivilegeComponent } from './gestion-privilege.component';
import { AdminService } from '../../services/admin.service';
import { LoginService } from '../../services/login.service';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { NgForm } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';

describe('GestionPrivilegeComponent', () => {
  let component: GestionPrivilegeComponent;
  let fixture: ComponentFixture<GestionPrivilegeComponent>;

  let adminServiceSpy: jest.Mocked<AdminService>;
  let loginServiceSpy: jest.Mocked<LoginService>;
  let dialogSpy: jest.Mocked<MatDialog>;
  let toastrSpy: jest.Mocked<ToastrService>;
  let routerSpy: jest.Mocked<Router>;

  const mockAdmins = [
    {
      id: '1',
      prenom: 'Ousmane',
      nom: 'Diouf',
      email: 'admin@test.com',
      password: '1234',
      poste: 'IT',
      role: 'RESPONSABLE_IT',
      modulesAutorises: {
        dashboard: true,
        admin: false,
        rh: {},   // aucun sous-flag RH accordé

        productionChimie: {
          formulations: false,
          ordresFabrication: false,
          lots: false,
          controleQualite: false,
          matieresPremieres: false,
          conditionnement: false,
          tableauBord: false
        },

        terrain: {
          sitesClients: false,
          planning: false,
          pointage: false,
          alertes: false,
          interventions: false,
          controleQualite: false,
          materiel: false,
          phytosanitaire: false,
          tableauBord: false
        }
      },
      motifDesactivation: '',
      active: true,
    }
  ];

  beforeEach(async () => {
    adminServiceSpy = creerEspion('AdminService', [
      'getAdmins',
      'createAdmin',
      'updateAdmin',
      'deleteAdmin'
    ]);

    loginServiceSpy = creerEspion('LoginService', ['logout']);
    dialogSpy = creerEspion('MatDialog', ['open']);
    toastrSpy = creerEspion('ToastrService', ['success', 'error']);
    routerSpy = creerEspion('Router', ['navigate']);

    adminServiceSpy.getAdmins.mockReturnValue(of(mockAdmins));
    adminServiceSpy.createAdmin.mockReturnValue(of(mockAdmins[0]));
    adminServiceSpy.updateAdmin.mockReturnValue(of(mockAdmins[0]));
    adminServiceSpy.deleteAdmin.mockReturnValue(of(undefined));

    dialogSpy.open.mockReturnValue({
      afterClosed: () => of(true)
    } as never);

    await TestBed.configureTestingModule({
      imports: [GestionPrivilegeComponent],
      providers: [
        { provide: AdminService, useValue: adminServiceSpy },
        { provide: LoginService, useValue: loginServiceSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ToastrService, useValue: toastrSpy },
        { provide: Router, useValue: routerSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(GestionPrivilegeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // ======================
  // BASIC
  // ======================

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load admins on init', () => {
    expect(adminServiceSpy.getAdmins).toHaveBeenCalled();
    expect(component.admins.length).toBe(1);
  });

  // ======================
  // MODAL
  // ======================

  it('should open add modal', () => {
    component.openAddModal();

    expect(component.isEditMode).toBe(false);
    expect(component.showModal).toBe(true);
    expect(component.selectedId).toBeNull();
  });

  it('should open edit modal', () => {
    component.openEditModal(mockAdmins[0] as never);

    expect(component.isEditMode).toBe(true);
    expect(component.selectedId).toBe('1');
    expect(component.showModal).toBe(true);
  });

  it('should close modal', () => {
    component.showModal = true;
    component.closeModal();
    expect(component.showModal).toBe(false);
  });

  // ======================
  // SAVE
  // ======================

  it('should create admin when form is valid', () => {
    component.isEditMode = false;
    component.confirmPassword = '1234';
    component.modalData.password = '1234';

    const form = { invalid: false, controls: {} } as NgForm;

    component.saveModal(form);

    expect(adminServiceSpy.createAdmin).toHaveBeenCalled();
    expect(toastrSpy.success).toHaveBeenCalled();
  });

  it('should update admin when edit mode', () => {
    component.isEditMode = true;
    component.selectedId = '1';
    component.confirmPassword = '1234';
    component.modalData.password = '1234';

    const form = { invalid: false, controls: {} } as NgForm;

    component.saveModal(form);

    expect(adminServiceSpy.updateAdmin).toHaveBeenCalled();
    expect(toastrSpy.success).toHaveBeenCalled();
  });

  // ======================
  // FILTER
  // ======================

  it('should filter admins by search text', () => {
    component.admins = mockAdmins as never;
    component.searchText = 'ousmane';

    expect(component.filteredAdmins.length).toBe(1);
  });

  // ======================
  // STATUS
  // ======================

  it('should toggle admin status', () => {
    component.toggleStatus(mockAdmins[0] as never);

    expect(adminServiceSpy.updateAdmin).toHaveBeenCalled();
    expect(toastrSpy.success).toHaveBeenCalled();
  });

  // ======================
  // DELETE
  // ======================

  it('should delete admin after confirmation', () => {
    component.deleteRow('1');

    expect(dialogSpy.open).toHaveBeenCalled();
    expect(adminServiceSpy.deleteAdmin).toHaveBeenCalledWith('1');
    expect(toastrSpy.success).toHaveBeenCalled();
  });

  // ======================
  // AUTH
  // ======================

  it('should logout', () => {
    component.logout();
    expect(loginServiceSpy.logout).toHaveBeenCalled();
  });

  // ======================
  // UI
  // ======================

  it('should toggle password visibility', () => {
    component.showPassword = false;
    component.togglePasswordVisibility();
    expect(component.showPassword).toBe(true);
  });
});
