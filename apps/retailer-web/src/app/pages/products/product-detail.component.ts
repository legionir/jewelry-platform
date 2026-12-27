import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatKarat, formatWeight } from '@jip/formatting';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FileUploadComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  ToastService,
} from '@jip/design-system-angular';
import { RetailerApiService } from '../../core/retailer-api.service';
import type {
  PrivateCatalogVariant,
  PrivateCatalogItem,
  ProductCompliance,
  ProductListing,
  PublicProductImage,
  StoredFileMeta,
} from '../../core/retailer-api.service';
import type { StatusVariant } from '../status-labels';

/**
 * جزئیات محصول: مشخصات فنی، واریانت‌ها، تصاویر (آپلود/گالری)،
 * شناسه انطباق و انتشار در ویترین عمومی.
 */
@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [
    RouterLink,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    CheckboxComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FileUploadComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
  ],
  templateUrl: './product-detail.component.html',
  host: { dir: 'rtl' },
})
export class ProductDetailComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  readonly item = signal<PrivateCatalogItem | null>(null);
  readonly files = signal<StoredFileMeta[]>([]);
  readonly publicImages = signal<PublicProductImage[]>([]);
  readonly compliance = signal<ProductCompliance | null>(null);
  readonly listings = signal<ProductListing[]>([]);
  readonly privatePreviews = signal<Record<string, string>>({});
  readonly loading = signal(false);
  readonly uploading = signal(false);
  readonly saving = signal(false);
  readonly publishOpen = signal(false);
  readonly pendingPublishId = signal<string | null>(null);
  readonly variantKey = signal('');
  readonly variantValue = signal('');
  readonly manufacturerCode = signal('');
  readonly standardMark = signal('');
  readonly assayReference = signal('');
  readonly certificateId = signal('');
  readonly listingDescription = signal('');
  readonly visibilityOptions = [
    { value: 'public', label: 'عمومی' },
    { value: 'unlisted', label: 'بدون فهرست' },
  ];
  readonly publishVisibility = signal('public');
  readonly publishConsent = signal('');
  readonly isPublicUpload = signal(false);
  readonly error = signal<string | null>(null);
  readonly specRows = computed(() => {
    const it = this.item();
    if (it === null) return [];
    return [
      { label: 'خانواده', value: it.family.name + ' (' + it.family.code + ')' },
      { label: 'طرح', value: it.design.name + ' (' + it.design.code + ')' },
      { label: 'برند', value: it.brand.name + ' (' + it.brand.code + ')' },
      { label: 'دسته‌بندی', value: it.category.name + ' (' + it.category.code + ')' },
      { label: 'وزن پیش‌فرض', value: this.weightLabel() },
      { label: 'عیار', value: this.finenessLabel() },
      { label: 'بارکد', value: it.sku.barcode ?? '—' },
      { label: 'توضیح', value: this.skuDescription() },
    ];
  });
  readonly complianceRows = computed(() => {
    const c = this.compliance();
    if (c === null) return [];
    return [
      { label: 'کد سازنده', value: c.manufacturerCode },
      { label: 'نشان استاندارد', value: c.standardMark ?? '—' },
      { label: 'مرجع عیارسنجی', value: c.assayReference ?? '—' },
      { label: 'وضعیت', value: c.status },
    ];
  });

  readonly isPublished = computed(() =>
    this.listings().some((l) => l.visibility !== 'private'),
  );
  readonly statusLabel = computed(() => (this.isPublished() ? 'منتشرشده' : 'پیش‌نویس'));
  readonly statusVariant = computed<StatusVariant>(() => (this.isPublished() ? 'success' : 'warning'));

  skuId(): string {
    return this.route.snapshot.paramMap.get('skuId') ?? '';
  }

  visibilityLabel(visibility: string): string {
    if (visibility === 'public') return 'عمومی';
    if (visibility === 'unlisted') return 'بدون فهرست';
    if (visibility === 'private') return 'خصوصی';
    return visibility;
  }

  scrollTo(id: string): void {
    if (typeof document !== 'undefined') {
      const el = document.getElementById(id);
      if (el !== null) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  headerPublish(): void {
    const draft = this.listings().find((l) => l.visibility === 'private');
    if (draft !== undefined) {
      this.askPublish(draft.id);
      return;
    }
    this.scrollTo('publish-card');
  }

  ngOnInit(): void {
    void this.load();
  }

  /** توضیح SKU در نمای private وجود ندارد؛ امن بخوان. */
  skuDescription(): string {
    const raw: unknown = (this.item()?.sku as { description?: unknown } | undefined)?.description;
    return typeof raw === 'string' && raw.length > 0 ? raw : '—';
  }

  weightLabel(): string {
    const raw = this.item()?.design.defaultWeightG ?? '';
    const num = Number(raw);
    if (raw.length === 0 || !Number.isFinite(num)) {
      return '—';
    }
    try {
      return formatWeight(num);
    } catch {
      return raw + ' گرم';
    }
  }

  finenessLabel(): string {
    const value = this.item()?.design.defaultFineness;
    if (value === undefined || value === null) {
      return '—';
    }
    try {
      return formatKarat(value) + ' (' + value + ')';
    } catch {
      return String(value);
    }
  }

  imageUrl(image: PublicProductImage): string {
    return this.api.publicImageUrl(image.contentUrl);
  }

  async load(): Promise<void> {
    const skuId = this.skuId();
    if (skuId.length === 0) {
      this.error.set('شناسه محصول مشخص نیست.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const items = await this.api.getPrivateCatalog();
      const found = items.find((entry) => entry.sku.id === skuId) ?? null;
      if (found === null) {
        this.error.set('محصول یافت نشد.');
        return;
      }
      this.item.set(found);
      const [files, images, compliance, listings] = await Promise.all([
        this.api.listProductFiles(skuId),
        this.api.listPublicProductImages(skuId).catch(() => [] as PublicProductImage[]),
        this.api.getCompliance(skuId).catch(() => null as ProductCompliance | null),
        this.api.listListings().catch(() => [] as ProductListing[]),
      ]);
      this.files.set(files);
      this.publicImages.set(images);
      this.compliance.set(compliance);
      this.listings.set(listings.filter((l) => l.skuId === skuId));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  addVariantDraft(): void {
    void this.addVariant(this.variantKey(), this.variantValue()).then(() => {
      this.variantKey.set('');
      this.variantValue.set('');
    });
  }

  createListingDraft(): void {
    void this.createListing(this.listingDescription()).then(() => this.listingDescription.set(''));
  }

  async addVariant(key: string, value: string): Promise<void> {
    if (key.trim().length === 0 || value.trim().length === 0) {
      return;
    }
    this.saving.set(true);
    try {
      const created = await this.api.addVariant(this.skuId(), {
        attributeKey: key.trim(),
        attributeValue: value.trim(),
      });
      const variant: PrivateCatalogVariant = {
        attributeKey: created.attributeKey,
        attributeValue: created.attributeValue,
      };
      this.item.update((prev) =>
        prev === null ? prev : { ...prev, variants: prev.variants.concat([variant]) },
      );
      this.toast.success('واریانت افزوده شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت واریانت';
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  async onFileSelected(file: File): Promise<void> {
    if (file === null || file === undefined) {
      return;
    }
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      this.toast.error('فقط تصویر PNG یا JPEG مجاز است.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.toast.error('حجم تصویر نباید بیش از ۱۰ مگابایت باشد.');
      return;
    }
    this.uploading.set(true);
    try {
      await this.api.uploadProductFile(this.skuId(), file, !this.isPublicUpload());
      this.toast.success('تصویر آپلود شد.');
      const [files, images] = await Promise.all([
        this.api.listProductFiles(this.skuId()),
        this.api.listPublicProductImages(this.skuId()).catch(() => [] as PublicProductImage[]),
      ]);
      this.files.set(files);
      this.publicImages.set(images);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای آپلود تصویر');
    } finally {
      this.uploading.set(false);
    }
  }

  async previewPrivate(file: StoredFileMeta): Promise<void> {
    if (this.privatePreviews()[file.id] !== undefined) {
      return;
    }
    try {
      const url = await this.api.fetchPrivateFileObjectUrl(file.id);
      this.privatePreviews.update((prev) => ({ ...prev, [file.id]: url }));
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای نمایش فایل');
    }
  }

  async saveCompliance(manufacturerCode: string, standardMark: string, assayReference: string, certificateId: string): Promise<void> {
    if (manufacturerCode.trim().length === 0) {
      this.toast.error('کد سازنده الزامی است.');
      return;
    }
    this.saving.set(true);
    try {
      const record = await this.api.upsertCompliance(this.skuId(), {
        manufacturerCode: manufacturerCode.trim(),
        standardMark: standardMark.trim().length > 0 ? standardMark.trim() : null,
        assayReference: assayReference.trim().length > 0 ? assayReference.trim() : null,
        certificateDocumentId: certificateId.trim().length > 0 ? certificateId.trim() : null,
      });
      this.compliance.set(record);
      this.toast.success('شناسه انطباق ثبت شد.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای ثبت انطباق');
    } finally {
      this.saving.set(false);
    }
  }

  async createListing(description: string): Promise<void> {
    this.saving.set(true);
    try {
      const created = await this.api.createListing(
        this.skuId(),
        description.trim().length > 0 ? description.trim() : undefined,
      );
      this.listings.update((prev) => prev.concat([created]));
      this.toast.success('آگهی خصوصی ساخته شد.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای ساخت آگهی');
    } finally {
      this.saving.set(false);
    }
  }

  askPublish(id: string): void {
    this.pendingPublishId.set(id);
    this.publishOpen.set(true);
  }

  async confirmPublish(): Promise<void> {
    const id = this.pendingPublishId();
    const consent = this.publishConsent().trim();
    if (id === null || consent.length === 0) {
      this.toast.error('نام تأییدکننده انتشار الزامی است.');
      return;
    }
    this.publishOpen.set(false);
    this.saving.set(true);
    try {
      const updated = await this.api.publishListing(id, this.publishVisibility(), consent);
      this.listings.update((prev) => prev.map((l) => (l.id === id ? updated : l)));
      this.toast.success('آگهی منتشر شد.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای انتشار');
    } finally {
      this.saving.set(false);
      this.pendingPublishId.set(null);
    }
  }

  async unpublish(id: string): Promise<void> {
    this.saving.set(true);
    try {
      const updated = await this.api.unpublishListing(id);
      this.listings.update((prev) => prev.map((l) => (l.id === id ? updated : l)));
      this.toast.success('انتشار لغو شد.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای لغو انتشار');
    } finally {
      this.saving.set(false);
    }
  }
}
