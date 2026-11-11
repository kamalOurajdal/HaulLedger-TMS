import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { providePrimeNG } from 'primeng/config';
import { Popover } from 'primeng/popover';
import { AuthStore } from '../../core/auth/auth-store';
import { RecordActions } from './record-actions';

describe('RecordActions', () => {
  it('filters actions, respects disabled state, and dismisses on selection or another trigger', async () => {
    TestBed.configureTestingModule({
      imports: [RecordActions],
      providers: [
        providePrimeNG({ unstyled: true }),
        {
          provide: AuthStore,
          useValue: { user: signal({ role: 'ADMIN' }), hasAccess: AuthStore.prototype.hasAccess },
        },
      ],
    });
    const clicked = vi.fn();
    const record = { id: 'load-1' };
    const fixtures = [
      TestBed.createComponent(RecordActions),
      TestBed.createComponent(RecordActions),
    ];
    for (const fixture of fixtures) {
      fixture.componentRef.setInput('record', record);
      fixture.componentRef.setInput('actions', [
        { icon: 'pi pi-pencil', tooltip: 'Edit', onClick: clicked },
        { icon: 'pi pi-trash', tooltip: 'Delete', disabled: () => true, onClick: clicked },
        { icon: 'pi pi-eye', tooltip: 'Hidden', visible: () => false, onClick: clicked },
        { icon: 'pi pi-lock', tooltip: 'Owner only', allowedRoles: ['OWNER'], onClick: clicked },
      ]);
    }
    for (const fixture of fixtures) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    const open = async (index: number) => {
      const fixture = fixtures[index];
      fixture.nativeElement.querySelector('button[aria-label="Open actions menu"]').click();
      fixture.detectChanges();
      await fixture.whenStable();
      return fixture.debugElement.query(By.directive(Popover)).componentInstance as Popover;
    };
    const first = await open(0);
    expect(first.overlayVisible()).toBe(true);
    expect(first.container!.querySelector('[aria-label="Hidden"]')).toBeNull();
    expect(first.container!.querySelector('[aria-label="Owner only"]')).toBeNull();
    const disabled = first.container!.querySelector<HTMLButtonElement>('[aria-label="Delete"]')!;
    expect(disabled.disabled).toBe(true);
    disabled.click();
    expect(clicked).not.toHaveBeenCalled();
    first.container!.click();
    expect(first.overlayVisible()).toBe(true);
    const second = await open(1);
    expect(first.overlayVisible()).toBe(false);
    expect(second.overlayVisible()).toBe(true);
    second.container!.querySelector<HTMLButtonElement>('[aria-label="Edit"]')!.click();
    expect(clicked).toHaveBeenCalledExactlyOnceWith(record);
    expect(second.overlayVisible()).toBe(false);
    fixtures[1].detectChanges();
    await fixtures[1].whenStable();
    await open(1);
    document.body.click();
    expect(second.overlayVisible()).toBe(false);
  });
});
