import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type PartyType = 'person' | 'company';

/**
 * jip-party-identity — Party identity display.
 *
 * Features: name, national ID/identifier, party type.
 * No domain calculation — display only.
 */
@Component({
  selector: 'jip-party-identity',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './party-identity.component.html',
  styleUrl: './party-identity.component.scss',
})
export class PartyIdentityComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly name = input<string>('');
  readonly identifier = input<string>('');
  readonly partyType = input<PartyType>('person');

  readonly partyClasses = computed(() => ['jip-party-identity', 'jip-party-identity--' + this.partyType()]);
  readonly identifierLabel = computed(() => this.partyType() === 'company' ? 'شناسه' : 'کد ملی');
}