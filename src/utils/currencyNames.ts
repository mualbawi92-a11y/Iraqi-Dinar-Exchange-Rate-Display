import { CurrencyItem } from '../types';

export const ENGLISH_CURRENCY_NAMES: Record<string, string> = {
  USD: 'United States Dollar',
  EUR: 'Euro',
  TRY: 'Turkish Lira',
  AED: 'UAE Dirham',
  AUD: 'Australian Dollar',
  KWD: 'Kuwaiti Dinar',
  GBP: 'Pound Sterling',
  SAR: 'Saudi Riyal',
  CAD: 'Canadian Dollar',
  JOD: 'Jordanian Dinar',
  QAR: 'Qatari Riyal',
  BHD: 'Bahraini Dinar',
  OMR: 'Omani Rial',
  EGP: 'Egyptian Pound',
  CHF: 'Swiss Franc',
  IRR: 'Iranian Toman',
  SYP: 'Syrian Pound',
  LBP: 'Lebanese Pound',
  SEK: 'Swedish Krona',
  NOK: 'Norwegian Krone',
  DKK: 'Danish Krone',
  CNY: 'Chinese Yuan',
  JPY: 'Japanese Yen',
  INR: 'Indian Rupee',
};

export const ARABIC_CURRENCY_NAMES: Record<string, string> = {
  USD: 'الدولار الأمريكي',
  EUR: 'اليورو',
  TRY: 'الليرة التركية',
  AED: 'الدرهم الإماراتي',
  AUD: 'الدولار الأسترالي',
  KWD: 'الدينار الكويتي',
  GBP: 'الجنيه الإسترليني',
  SAR: 'الريال السعودي',
  CAD: 'الدولار الكندي',
  JOD: 'الدينار الأردني',
  QAR: 'الريال القطري',
  BHD: 'الدينار البحريني',
  OMR: 'الريال العماني',
  EGP: 'الجنيه المصري',
  CHF: 'الفرنك السويسري',
  IRR: 'تومان إيراني',
  SYP: 'ليرة سورية',
  LBP: 'ليرة لبنانية',
};

export function getEnglishName(currency: CurrencyItem): string {
  if (currency.nameEn && currency.nameEn.trim()) {
    return currency.nameEn;
  }
  const code = (currency.code || '').toUpperCase();
  return ENGLISH_CURRENCY_NAMES[code] || currency.code || '';
}

export function getArabicName(currency: CurrencyItem): string {
  if (currency.nameAr && currency.nameAr.trim()) {
    return currency.nameAr;
  }
  const code = (currency.code || '').toUpperCase();
  return ARABIC_CURRENCY_NAMES[code] || currency.code || '';
}

export function getUnitSubtitle(currency: CurrencyItem): string {
  if (currency.unitNameAr && currency.unitNameAr.trim()) {
    const trimmed = currency.unitNameAr.trim();
    if (trimmed.startsWith('لكل')) return trimmed;
    return `لكل ${trimmed}`;
  }
  const unit = currency.unit || 100;
  const name = currency.nameAr || currency.code;
  return `لكل ${unit} ${name}`;
}
