import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Component } from '@angular/core';
@Component({
  selector: 'app-not-found',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule],
  templateUrl: './not-found.html',
})
export class NotFound {}
