import { creerEspion } from '../../testing/espions';
/// <reference types="jasmine" />
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PageCodePinComponent } from './page-code-pin.component';
import { PointageService } from '../services/pointage.service';
import { Router } from '@angular/router';
import { NgxSpinnerService } from 'ngx-spinner';
import { ToastrService } from 'ngx-toastr';
import { ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

describe('PageCodePinComponent', () => {
  let component: PageCodePinComponent;
  let fixture: ComponentFixture<PageCodePinComponent>;

  let pointageServiceSpy: jest.Mocked<PointageService>;
  let routerSpy: jest.Mocked<Router>;
  let spinnerSpy: jest.Mocked<NgxSpinnerService>;
  let toastrSpy: jest.Mocked<ToastrService>;

  beforeEach(async () => {
    pointageServiceSpy = creerEspion('PointageService', ['pointer']);
    routerSpy = creerEspion('Router', ['navigateByUrl']);
    spinnerSpy = creerEspion('NgxSpinnerService', ['show', 'hide']);
    toastrSpy = creerEspion('ToastrService', ['error', 'success']);



    await TestBed.configureTestingModule({
      imports: [
        PageCodePinComponent, // ✅ composant standalone
        ReactiveFormsModule,
        CommonModule
      ],
      providers: [
        { provide: PointageService, useValue: pointageServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: NgxSpinnerService, useValue: spinnerSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PageCodePinComponent);
    component = fixture.componentInstance;


    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
