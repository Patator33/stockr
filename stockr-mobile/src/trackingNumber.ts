// Extraction du numéro de colis dans le texte lu sur un papier La Poste / Colissimo.

const DIGIT_LOOKALIKES: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', '|': '1', Z: '2', S: '5', G: '6', B: '8' };
const D = '[0-9OQDIL|ZSGB]';
const START = '(?<![A-Z0-9])';
const END = '(?![A-Z0-9])';

// Colissimo : un chiffre, une lettre, onze chiffres (ex. 8J 01234 56789 5).
// Le n° de TVA (FR + 11 chiffres) est écarté : F ne ressemble à aucun chiffre.
const COLISSIMO = new RegExp(`${START}${D} ?[A-Z](?: ?${D}){11}${END}`, 'g');
// International : deux lettres, neuf chiffres, FR.
const INTERNATIONAL = new RegExp(`${START}[A-Z]{2}(?: ?${D}){9} ?FR${END}`, 'g');
const LABEL = /N.{0,3}DE COLIS/;

const toDigits = (s: string) => [...s].map(c => DIGIT_LOOKALIKES[c] ?? c).join('');

/** Au moins 8 vrais chiffres : évite de prendre un mot fait de lettres ressemblantes. */
const hasEnoughDigits = (s: string) => (s.match(/\d/g)?.length ?? 0) >= 8;

function findIn(line: string): string[] {
  const found: string[] = [];
  for (const m of line.matchAll(COLISSIMO)) {
    const raw = m[0].replace(/ /g, '');
    if (hasEnoughDigits(raw)) found.push(toDigits(raw[0]) + raw[1] + toDigits(raw.slice(2)));
  }
  for (const m of line.matchAll(INTERNATIONAL)) {
    const raw = m[0].replace(/ /g, '');
    if (hasEnoughDigits(raw)) found.push(raw.slice(0, 2) + toDigits(raw.slice(2, 11)) + 'FR');
  }
  return found;
}

/**
 * Numéros trouvés, sans espaces ni doublons. Si un numéro est sur la ligne « N° de colis »
 * ou juste après, il est renvoyé seul.
 */
export function extractTrackingNumbers(text: string): string[] {
  const lines = text.toUpperCase().split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const label = lines[i].match(LABEL);
    if (!label) continue;
    const after = [lines[i].slice(label.index! + label[0].length), ...lines.slice(i + 1, i + 4)];
    for (const line of after) {
      const found = findIn(line);
      if (found.length > 0) return [found[0]];
    }
  }
  return [...new Set(lines.flatMap(findIn))];
}

/** Vérifie la clé de contrôle. Faux = un caractère a sans doute été mal lu (simple alerte). */
export function isValidTrackingNumber(value: string): boolean {
  if (/^\d[A-Z]\d{11}$/.test(value)) {
    const digits = [...value.slice(2, 12)].map(Number);
    const sum = digits.reduce((s, d, i) => s + d * (i % 2 === 0 ? 1 : 3), 0);
    // Pondération 3 pour le chiffre le plus à droite, puis alternance 1 / 3.
    return (10 - (sum % 10)) % 10 === Number(value[12]);
  }
  if (/^[A-Z]{2}\d{9}FR$/.test(value)) {
    const weights = [8, 6, 4, 2, 3, 5, 9, 7];
    const sum = weights.reduce((s, w, i) => s + w * Number(value[2 + i]), 0);
    const r = 11 - (sum % 11);
    return (r === 10 ? 0 : r === 11 ? 5 : r) === Number(value[10]);
  }
  return true;
}
