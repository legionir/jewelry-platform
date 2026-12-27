import type {
  ProductionOrderStatus,
  WorkOrderStatus,
  OperationStatus,
  JobTicketStatus,
  ProductionPriority,
  KarigarType,
  OperationType,
} from '../core/production-api.service';

export const PRODUCTION_ORDER_STATUS_LABEL: Record<ProductionOrderStatus, string> = {
  draft: 'پیش‌نویس',
  released: 'منتشرشده',
  in_progress: 'در جریان',
  completed: 'تکمیل‌شده',
  closed: 'بسته‌شده',
  cancelled: 'انصراف‌داده',
};

export function productionOrderStatusVariant(status: ProductionOrderStatus): 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'draft':
      return 'info';
    case 'released':
      return 'warning';
    case 'in_progress':
      return 'warning';
    case 'completed':
      return 'success';
    case 'closed':
      return 'success';
    case 'cancelled':
      return 'danger';
  }
}

export const WORK_ORDER_STATUS_LABEL: Record<WorkOrderStatus, string> = {
  draft: 'پیش‌نویس',
  released: 'منتشرشده',
  in_progress: 'در جریان',
  completed: 'تکمیل‌شده',
  cancelled: 'انصراف‌داده',
};

export function workOrderStatusVariant(status: WorkOrderStatus): 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'draft':
      return 'info';
    case 'released':
      return 'warning';
    case 'in_progress':
      return 'warning';
    case 'completed':
      return 'success';
    case 'cancelled':
      return 'danger';
  }
}

export const OPERATION_STATUS_LABEL: Record<OperationStatus, string> = {
  pending: 'در انتظار',
  in_progress: 'در حال اجرا',
  completed: 'تکمیل‌شده',
};

export function operationStatusVariant(status: OperationStatus): 'info' | 'success' | 'warning' {
  switch (status) {
    case 'pending':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'completed':
      return 'success';
  }
}

export const JOB_TICKET_STATUS_LABEL: Record<JobTicketStatus, string> = {
  open: 'باز',
  closed: 'بسته‌شده',
  cancelled: 'انصراف‌داده',
};

export function jobTicketStatusVariant(status: JobTicketStatus): 'info' | 'success' | 'danger' {
  switch (status) {
    case 'open':
      return 'info';
    case 'closed':
      return 'success';
    case 'cancelled':
      return 'danger';
  }
}

export const PRODUCTION_PRIORITY_LABEL: Record<ProductionPriority, string> = {
  low: 'کم',
  normal: 'عادی',
  high: 'بالا',
  urgent: 'فوری',
};

export function productionPriorityVariant(priority: ProductionPriority): 'info' | 'warning' | 'danger' {
  switch (priority) {
    case 'low':
      return 'info';
    case 'normal':
      return 'info';
    case 'high':
      return 'warning';
    case 'urgent':
      return 'danger';
  }
}

export const KARIGAR_TYPE_LABEL: Record<KarigarType, string> = {
  karigar: 'استادکار',
  contractor: 'پیمانکار',
};

export const OPERATION_TYPE_LABEL: Record<OperationType, string> = {
  casting: 'ریخته‌گری',
  sawing: 'برش',
  filing: 'سوهان‌کاری',
  soldering: 'لحیم‌کاری',
  setting: 'نشاندن سنگ',
  polishing: 'پولیش',
  plating: 'آبکاری',
  assembly: 'مونتاژ',
  quality_check: 'کنترل کیفیت',
  packaging: 'بسته‌بندی',
};

export const RATE_UNIT_LABEL: Record<'g' | 'piece' | 'hour', string> = {
  g: 'گرم',
  piece: 'قطعه',
  hour: 'ساعت',
};

export const OPERATION_TYPE_OPTIONS = (Object.keys(OPERATION_TYPE_LABEL) as OperationType[]).map((v) => ({
  value: v,
  label: OPERATION_TYPE_LABEL[v],
}));

export const RATE_UNIT_OPTIONS = (Object.keys(RATE_UNIT_LABEL) as Array<'g' | 'piece' | 'hour'>).map((v) => ({
  value: v,
  label: RATE_UNIT_LABEL[v],
}));
