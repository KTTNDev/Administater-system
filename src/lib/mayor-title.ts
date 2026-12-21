/**
 * Converts a Thai local-government organization name into the official Mayor title.
 * Examples:
 * - "เทศบาลตำบลฉลอง" -> "นายกเทศมนตรีตำบลฉลอง"
 * - "เทศบาลเมืองป่าตอง" -> "นายกเทศมนตรีเมืองป่าตอง"
 * - "เทศบาลนครภูเก็ต" -> "นายกเทศมนตรีนครภูเก็ต"
 * - "องค์การบริหารส่วนตำบล..." -> "นายกองค์การบริหารส่วนตำบล..."
 */
export function formatMayorTitle(municipalityName: string): string {
  const clean = municipalityName.trim();
  if (!clean) return 'นายกเทศมนตรี';
  if (clean.startsWith('รองนายก')) {
    return clean.replace(/^รองนายกเทศบาล/, 'รองนายกเทศมนตรี');
  }
  if (clean.startsWith('นายก')) {
    return clean.replace(/^นายกเทศบาล/, 'นายกเทศมนตรี');
  }
  if (clean.startsWith('เทศบาล')) {
    return `นายกเทศมนตรี${clean.slice('เทศบาล'.length)}`;
  }
  return `นายก${clean}`;
}

/** Replaces legacy "นายกเทศบาล" / "รองนายกเทศบาล" with "นายกเทศมนตรี" / "รองนายกเทศมนตรี". */
export function fixMayorTitleText(value: string): string {
  return value
    .replace(/รองนายกเทศบาล/g, 'รองนายกเทศมนตรี')
    .replace(/นายกเทศบาล/g, 'นายกเทศมนตรี');
}
