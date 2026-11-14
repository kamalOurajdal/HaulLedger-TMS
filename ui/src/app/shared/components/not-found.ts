import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
@Component({
  selector: 'app-not-found',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule],
  templateUrl: './not-found.html',
})
export class NotFound {}
