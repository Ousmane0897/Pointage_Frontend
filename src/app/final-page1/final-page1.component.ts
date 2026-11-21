import { Component, OnInit } from '@angular/core';
import { Pointage } from '../models/pointage.model';

@Component({
    selector: 'app-final-page1',
    imports: [],
    templateUrl: './final-page1.component.html',
    styleUrl: './final-page1.component.scss'
})
export class FinalPage1Component implements OnInit {

  /** Confirmation renvoyée par POST /api/pointages, transmise par l'état de navigation. */
  pointage: Partial<Pointage> | null = null;

  ngOnInit() {
    this.pointage = (history.state && history.state.pointage) || null;
  }
}
