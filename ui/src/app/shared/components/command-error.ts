import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommandFailure } from '../utils/command-failure';

@Component({
  selector: 'app-command-error',
  imports: [RouterLink],
  template: `@if (error(); as failure) {
    <div role="alert" class="flex flex-col gap-2">
      <p class="error-text">{{ failure.message }}</p>
      @if (failure.reasons.length) {
        <ul class="list-disc pl-5 space-y-2">
          @for (reason of failure.reasons; track $index) {
            <li>
              {{ reason.message }}
              @if (reason.href) {
                <a [routerLink]="reason.href" class="underline">View related record</a>
              }
            </li>
          }
        </ul>
      }
    </div>
  }`,
})
export class CommandError {
  readonly error = input<CommandFailure | null>(null);
}
