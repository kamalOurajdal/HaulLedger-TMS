import { RemotePageState } from './shared/components/remote-page-state';
import { AuthStore } from './core/auth/auth-store';
import { Component, HostListener, inject, signal, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser, DOCUMENT } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { Drawer } from 'primeng/drawer';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { AppSidebar } from './core/layout/sidebar';
import { AppHeader } from './core/layout/header';
import { ActionsService } from './core/services/actions.service';
import { ActionDialog } from './core/layout/action-dialog';
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RemotePageState,
    Drawer,
    ToastModule,
    ConfirmDialogModule,
    AppSidebar,
    AppHeader,
    ActionDialog,
  ],
  templateUrl: './app.html',
})
export class App {
  auth = inject(AuthStore);
  actions = inject(ActionsService);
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
