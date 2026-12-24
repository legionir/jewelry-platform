/**
 * @jip/design-system-angular — public API
 *
 * Exports all Foundations, Primitives, Inputs, Navigation, Data display, Feedback and Domain display.
 */

// Foundations
export * from './foundations/theme';
export * from './foundations/rtl';
export * from './foundations/tokens';
export type { Theme, SemanticColorToken } from './foundations/theme';
export {
  rtlProp,
  rtlAlign,
  rtlDir,
  ltrDir,
} from './foundations/rtl';
export {
  getColor,
  getSurface,
  getOnSurface,
} from './foundations/theme';
export {
  tokens,
  color,
  space,
  z,
} from './foundations/tokens';
export { PageAnimateDirective } from './foundations/page-animate.directive';
export type {
  Tokens,
  ColorTheme,
  SemanticColor,
  SpacingScale,
  RadiusScale,
  ZLayer,
} from './foundations/tokens';

// Primitives
export { ButtonComponent } from './primitives/button/button.component';
export { IconButtonComponent } from './primitives/icon-button/icon-button.component';
export { TextComponent } from './primitives/text/text.component';
export { DividerComponent } from './primitives/divider/divider.component';
export { SurfaceComponent } from './primitives/surface/surface.component';
export { StackComponent } from './primitives/stack/stack.component';
export { GridComponent } from './primitives/grid/grid.component';
export { FormRowComponent } from './primitives/form-row/form-row.component';

// Inputs
export { InputComponent } from './inputs/input/input.component';
export type { InputMode, InputType } from './inputs/input/input.component';
export { SelectComponent } from './inputs/select/select.component';
export type { SelectOption } from './inputs/select/select.component';
export { CheckboxComponent } from './inputs/checkbox/checkbox.component';
export { RadioComponent } from './inputs/radio/radio.component';
export { TextareaComponent } from './inputs/textarea/textarea.component';
export { WeightFieldComponent } from './inputs/weight-field/weight-field.component';
export { MoneyFieldComponent } from './inputs/money-field/money-field.component';
export { FileUploadComponent } from './inputs/file-upload/file-upload.component';

// Navigation
export { BreadcrumbComponent } from './navigation/breadcrumb/breadcrumb.component';
export { NavbarComponent } from './navigation/navbar/navbar.component';
export { SidebarComponent } from './navigation/sidebar/sidebar.component';
export { TabsComponent } from './navigation/tabs/tabs.component';
export { PageHeaderComponent } from './navigation/page-header/page-header.component';

// Data display
export { TableComponent, TableCellDirective } from './data-display/table/table.component';
export type { TableColumn, TableRow } from './data-display/table/table.component';
export { BadgeComponent } from './data-display/badge/badge.component';
export { CardComponent } from './data-display/card/card.component';
export { ListComponent } from './data-display/list/list.component';
export { AvatarComponent } from './data-display/avatar/avatar.component';
export { StatCardComponent } from './data-display/stat-card/stat-card.component';
export type { StatCardTone } from './data-display/stat-card/stat-card.component';

// Feedback
export { AlertComponent } from './feedback/alert/alert.component';
export { ToastComponent } from './feedback/toast/toast.component';
export type { ToastPosition, ToastVariant } from './feedback/toast/toast.component';
export { ToastService } from './feedback/toast/toast.service';
export type { ToastItem, ToastOptions } from './feedback/toast/toast.service';
export { ToastContainerComponent } from './feedback/toast-container/toast-container.component';
export type { DialogSize } from './feedback/dialog/dialog.component';
export { ConfirmDialogComponent } from './feedback/confirm-dialog/confirm-dialog.component';
export { SpinnerComponent } from './feedback/spinner/spinner.component';
export { LoadingStateComponent } from './feedback/loading-state/loading-state.component';
export { DialogComponent } from './feedback/dialog/dialog.component';
export { SkeletonComponent } from './feedback/skeleton/skeleton.component';
export { EmptyStateComponent } from './feedback/empty-state/empty-state.component';

// Domain display
export { MoneyDisplayComponent } from './domain-display/money-display/money-display.component';
export { WeightDisplayComponent } from './domain-display/weight-display/weight-display.component';
export { PurityDisplayComponent } from './domain-display/purity-display/purity-display.component';
export { PriceBreakdownComponent } from './domain-display/price-breakdown/price-breakdown.component';
export type { PriceBreakdownComponents, PriceRow } from './domain-display/price-breakdown/price-breakdown.component';
export { DocumentStatusComponent } from './domain-display/document-status/document-status.component';
export { PartyIdentityComponent } from './domain-display/party-identity/party-identity.component';
