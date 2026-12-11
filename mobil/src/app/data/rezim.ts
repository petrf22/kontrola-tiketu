/**
 * Běží sestavení pro webovou stránku (`ng build --configuration web`)?
 *
 * Ve webové verzi jde jen o ruční zadání čísel a kontrolu bez uložení: v prohlížeči není
 * šifrované úložiště s klíčem v Keystore ani ML Kit. Konfigurace `web` v angular.json tenhle
 * soubor nahrazuje `rezim.web.ts`; aplikace pro telefon i vývoj v prohlížeči běží s `false`.
 */
export const WEB: boolean = false;
