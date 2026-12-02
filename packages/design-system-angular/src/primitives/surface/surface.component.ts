import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-surface — Primitive surface.
 *
 * elevation: none, raised, sunken
 * All colors/spacing come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-surface',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './surface.component.html',
  styleUrl: './surface.component.scss',
})
export class SurfaceComponent {
  readonly elevation = input<'none' | 'raised' | 'sunken'>('none');

  readonly elevationClass = computed(() => `jip-surface--${this.elevation()}`);
}