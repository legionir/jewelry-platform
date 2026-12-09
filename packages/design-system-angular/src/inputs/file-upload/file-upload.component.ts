import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-file-upload — custom file picker with drag & drop.
 *
 * Hides the native file input (no default browser styling) and renders a
 * DS drop-zone instead: click, Enter/Space opens the picker, or drop a file.
 * Validates accept + max size and emits only valid files via fileSelected.
 * Persian-first, RTL-aware. All colors/spacing from design tokens.
 */
@Component({
  selector: 'jip-file-upload',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './file-upload.component.html',
  styleUrl: './file-upload.component.scss',
})
export class FileUploadComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly label = input<string>('انتخاب فایل');
  readonly hint = input<string>('بکشید و رها کنید یا برای انتخاب کلیک کنید');
  readonly accept = input<string>('image/png,image/jpeg');
  readonly maxSizeBytes = input<number>(10 * 1024 * 1024);
  readonly disabled = input(false);
  readonly uploading = input(false);

  readonly fileSelected = output<File>();

  readonly dragOver = signal(false);
  readonly internalError = signal<string | null>(null);

  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  openPicker(): void {
    if (this.disabled() || this.uploading()) {
      return;
    }
    this.fileInput()?.nativeElement.click();
  }

  onInputChange(event: Event): void {
    const el = event.target as HTMLInputElement;
    const file = el.files?.item(0) ?? null;
    el.value = '';
    if (file !== null) {
      this.handleFile(file);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (this.disabled() || this.uploading()) {
      return;
    }
    if (this.dragOver() === false) {
      this.dragOver.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    if (this.disabled() || this.uploading()) {
      return;
    }
    const file = event.dataTransfer?.files?.item(0) ?? null;
    if (file !== null) {
      this.handleFile(file);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openPicker();
    }
  }

  private handleFile(file: File): void {
    if (this.matchesAccept(file) === false) {
      this.internalError.set('فقط تصویر PNG یا JPEG مجاز است.');
      return;
    }
    if (file.size > this.maxSizeBytes()) {
      this.internalError.set('حجم فایل نباید بیش از ۱۰ مگابایت باشد.');
      return;
    }
    this.internalError.set(null);
    this.fileSelected.emit(file);
  }

  private matchesAccept(file: File): boolean {
    const rules = this.accept()
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.length > 0);
    if (rules.length === 0) {
      return true;
    }
    const type = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    for (const rule of rules) {
      if (rule.endsWith('/*')) {
        if (type.startsWith(rule.slice(0, -1))) {
          return true;
        }
      } else if (rule.startsWith('.')) {
        if (name.endsWith(rule)) {
          return true;
        }
      } else if (type === rule) {
        return true;
      }
    }
    return false;
  }
}
