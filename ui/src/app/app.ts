import { LifecycleDialog } from './core/layout/lifecycle-dialog';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, HostListener, inject, PLATFORM_ID, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Drawer } from 'primeng/drawer';
import { ToastModule } from 'primeng/toast';
import { AuthStore } from './core/auth/auth-store';
import { ActionDialog } from './core/layout/action-dialog';
import { AppHeader } from './core/layout/header';
import { AppSidebar } from './core/layout/sidebar';
import { ActionsService } from './core/services/actions.service';
import { LifecycleActionsService } from './core/services/lifecycle-actions.service';
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    Drawer,
    ToastModule,
    ConfirmDialogModule,
    AppSidebar,
    AppHeader,
    ActionDialog,
    LifecycleDialog,
  ],
  templateUrl: './app.html',
})
export class App {
  auth = inject(AuthStore);
  actions = inject(ActionsService);
  lifecycleActions = inject(LifecycleActionsService);
  collapsed = signal(false);
  dark = signal(false);
  mobileNav = false;
  platform = inject(PLATFORM_ID);
  document = inject(DOCUMENT);
  constructor() {
    if (isPlatformBrowser(this.platform)) {
      try {
        const dark = localStorage.getItem('haul-theme') === 'dark';
        this.dark.set(dark);
        this.document.documentElement.classList.toggle('app-dark', dark);
      } catch {}
    }
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.actions.visible() && this.actions.dirtyCheck?.()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  toggleNav() {
    if (isPlatformBrowser(this.platform) && window.innerWidth < 1000)
      this.mobileNav = !this.mobileNav;
    else this.collapsed.update((v) => !v);
  }
  toggleTheme() {
    this.dark.update((v) => !v);
    this.document.documentElement.classList.toggle('app-dark', this.dark());
    if (isPlatformBrowser(this.platform))
      try {
        localStorage.setItem('haul-theme', this.dark() ? 'dark' : 'light');
      } catch {}
  }
}
