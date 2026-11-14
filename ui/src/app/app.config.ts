import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { DialogService } from 'primeng/dynamicdialog';
import { routes } from './app.routes';
import { apiInterceptor } from './core/auth/api-interceptor';
const HaulTheme = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{emerald.50}',
      100: '{emerald.100}',
      200: '{emerald.200}',
      300: '{emerald.300}',
      400: '{emerald.400}',
      500: '{emerald.600}',
      600: '{emerald.700}',
      700: '{emerald.800}',
      800: '{emerald.900}',
      900: '{emerald.950}',
      950: '{emerald.950}',
    },
  },
});
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    providePrimeNG({
      license:
        'eyJpZCI6ImQ4OWUwOTRlLTI3ZTktNDUwZS04ZjQ3LWYzOGFlNDc5YTVhOCIsInByb2R1Y3QiOiJwcmltZXVpIiwidGllciI6ImNvbW11bml0eSIsInR5cGUiOiJkZXYiLCJpYXQiOjE3OTIxODY4OTcsImV4cCI6MTgyMzcyMjg5N30.kLwacBMyRIJY0TWzyjt-VYm_FKPv4kvkx6j9a7XHc_aDiiYWWxICD2lQLbkrHTNGhIQcVMRMGUaDDBEvBN3qDA',
      theme: {
        preset: HaulTheme,
        options: {
          darkModeSelector: '.app-dark',
          cssLayer: { name: 'primeng', order: 'theme, base, primeng, components, utilities' },
        },
      },
      ripple: false,
    }),
    DialogService,
    MessageService,
    ConfirmationService,
  ],
};
