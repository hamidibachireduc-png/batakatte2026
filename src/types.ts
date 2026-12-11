export type PaymentStatus = 'مسدد' | 'غير مسدد' | 'جزئي' | '';

export type SettlementMode = 'half' | 'full';

export type PaymentMethod = 'baridimob' | 'ccp_cash' | '';

export type UserRole = 'national' | 'coordinator';

export interface AuthUser {
  username: string;
  role: UserRole;
  regionLabel: string;
}

export interface SerialBatch {
  serialStart: number;
  serialEnd: number;
  cardsCount?: number;
}

export interface WilayaRecord {
  id: string;
  ownerId: string;
  wilayaCode: string;
  wilaya: string;
  coordinator: string;
  region?: string;
  fullName: string;
  phone: string;
  advanceAmount: number;
  extraPaymentAmount: number;
  settlementMode: SettlementMode;
  paymentMethod?: PaymentMethod;
  baridimobReceiptNo?: string;
  baridimobReceiptDate?: string;
  baridimobReceiptImage?: string;
  cardsReceivedDate: string;
  paymentDeadlineDate: string;
  deliveryReceiptNo?: string;
  receiptDate: string;
  receiptNumber: string;
  receiptLink: string;
  serialPrefix: string;
  serialStart: number;
  serialEnd: number;
  serialRanges?: SerialBatch[];
  cardsCount: number;
  cardUnitPrice: number;
  cardsAmount: number;
  soldCardsCount: number;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentReceiptNo: string;
  paymentReceiptLink: string;
  notes: string;
  updatedAt?: string;
}

export interface WilayaRecordDraft {
  wilayaCode: string;
  wilaya: string;
  coordinator: string;
  region?: string;
  fullName: string;
  phone: string;
  advanceAmount: number;
  extraPaymentAmount: number;
  settlementMode: SettlementMode;
  paymentMethod?: PaymentMethod;
  baridimobReceiptNo?: string;
  baridimobReceiptDate?: string;
  baridimobReceiptImage?: string;
  cardsReceivedDate: string;
  paymentDeadlineDate: string;
  deliveryReceiptNo?: string;
  receiptDate: string;
  receiptNumber: string;
  receiptLink: string;
  serialPrefix: string;
  serialStart: number;
  serialEnd: number;
  serialRanges?: SerialBatch[];
  cardsCount: number;
  cardUnitPrice: number;
  cardsAmount: number;
  soldCardsCount: number;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentReceiptNo: string;
  paymentReceiptLink: string;
  notes: string;
}

export interface AppSettings {
  cardUnitPrice: number;
  seasonYear: string;
  serialPrefix: string;
  lastSyncedAt: string;
  lastSheetMtimeMs?: number;
  allocationsVersion?: number;
}

export type ActiveTab = 'overview' | 'wilayas' | 'numbering' | 'coordinators';

export const DEFAULT_CARD_PRICE = 100;
