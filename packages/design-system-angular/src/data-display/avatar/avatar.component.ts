import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-avatar — User/entity avatar.
 *
 * Features: initials or image, fallback.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-avatar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './avatar.component.html',
  styleUrl: './avatar.component.scss',
})
export class AvatarComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly src = input<string>('');
  readonly initials = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly label = input<string>('');

  readonly avatarClasses = computed(() => ['jip-avatar', 'jip-avatar--' + this.size()]);
  readonly showImage = computed(() => this.src().length > 0);
  readonly showInitials = computed(() => !this.showImage() && this.initials().length > 0);
}