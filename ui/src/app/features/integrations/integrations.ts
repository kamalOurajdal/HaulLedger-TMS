import { CommonModule, DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Component, inject } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { SHARED } from '../../shared/components/ui';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  selector: 'app-integrations',
  imports: [CommonModule, FormsModule, ButtonModule, ...SHARED, DialogModule],
  templateUrl: './integrations.html',
})
export class Integrations {
  a = inject(ActionsService);
  private readonly document = inject(DOCUMENT);
  refresh() {
    this.document.defaultView?.location.reload();
  }
  telegram = false;
  email = false;
  visible = false;
  selected = 'Telegram';
  groups = [
    {
      name: 'Communication',
      items: [
        {
          name: 'Telegram',
          icon: 'pi-send',
          initials: '',
          color: 'bg-[#5da5c3] text-white text-[19px]',
          description:
            'Forward load offers, rate confirmations, receipts, and documents to the HaulLedger bot.',
        },
        {
          name: 'Email',
          icon: 'pi-envelope',
          initials: '',
          color:
            'bg-[#e9eee4] text-(--muted) in-[.app-dark]:bg-[#394b38] in-[.app-dark]:text-[#bbccaf] text-[19px]',
          description: 'Give forwarded rate confirmations and broker emails a home in your inbox.',
        },
      ],
    },
    {
      name: 'Load sources',
      items: [
        {
          name: 'DAT',
          icon: '',
          initials: 'DAT',
          color: 'bg-[#36609a] text-sm text-white',
          description: 'Bring your next opportunity straight from the load board.',
        },
        {
          name: 'Truckstop',
          icon: '',
          initials: 'T',
          color: 'bg-[#b66658] text-white text-[19px]',
          description: 'Compare opportunities with the true cost of your next mile.',
        },
      ],
    },
    {
      name: 'ELD / Telematics',
      items: [
        {
          name: 'Motive',
          icon: '',
          initials: 'm',
          color: 'bg-[#202e27] text-white text-[19px]',
          description: 'Connect mileage, location, and vehicle health to your loads.',
        },
        {
          name: 'Samsara',
          icon: '',
          initials: 'S',
          color: 'bg-[#4c70c6] text-white text-[19px]',
          description: 'A complete view of vehicle activity and fleet performance.',
        },
      ],
    },
    {
      name: 'Fuel',
      items: [
        {
          name: 'EFS',
          icon: '',
          initials: 'EFS',
          color: 'bg-[#294c6b] text-[13px] text-white',
          description: 'Fuel card transactions, matched to the right truck and load.',
        },
        {
          name: 'Comdata',
          icon: '',
          initials: 'C',
          color: 'bg-[#566999] text-white text-[19px]',
          description: 'See every fuel dollar without entering every receipt.',
        },
      ],
    },
    {
      name: 'Accounting',
      items: [
        {
          name: 'QuickBooks',
          icon: '',
          initials: 'qb',
          color: 'bg-[#6b9755] text-white text-[19px]',
          description: 'Keep the books in sync with the work you do on the road.',
        },
      ],
    },
  ];
}
