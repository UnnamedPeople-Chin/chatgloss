import { AR_MESSAGES } from './ar';
import type { I18nKey } from './en';
import { ES_MESSAGES } from './es';
import { JA_MESSAGES } from './ja';
import { PT_MESSAGES } from './pt';
import { RU_MESSAGES } from './ru';
import { ZH_CN_MESSAGES } from './zh-cn';

export const WORLD_LOCALE_MESSAGES: Record<
  'es' | 'pt' | 'ar' | 'zh-CN' | 'ja' | 'ru',
  Record<I18nKey, string>
> = {
  es: ES_MESSAGES,
  pt: PT_MESSAGES,
  ar: AR_MESSAGES,
  'zh-CN': ZH_CN_MESSAGES,
  ja: JA_MESSAGES,
  ru: RU_MESSAGES,
};
