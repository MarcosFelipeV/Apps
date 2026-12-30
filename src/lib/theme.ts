import type { RestaurantSettings } from '../types';
import { sanitizeHexColor } from './crypto';

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  primaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  splashBgColor: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'obsidian-gold',
    name: 'Obsidiana & Champanhe',
    description: 'Luxo contemporâneo escuro com detalhes dourados',
    primaryColor: '#C9A96E',
    backgroundColor: '#0B0B0D',
    surfaceColor: '#131316',
    textColor: '#F5F3EF',
    splashBgColor: '#0B0B0D',
  },
  {
    id: 'emerald-gold',
    name: 'Esmeralda & Ouro',
    description: 'Sofisticação botânica para bistrôs, spas e clínicas',
    primaryColor: '#D4B16A',
    backgroundColor: '#081512',
    surfaceColor: '#0F221D',
    textColor: '#F3F6F4',
    splashBgColor: '#081512',
  },
  {
    id: 'burgundy-ivory',
    name: 'Borgonha & Marfim',
    description: 'Atmosfera clássica de adegas, steakhouses e confeitarias',
    primaryColor: '#D8A27A',
    backgroundColor: '#170B0E',
    surfaceColor: '#241217',
    textColor: '#F8F3EE',
    splashBgColor: '#170B0E',
  },
  {
    id: 'midnight-silver',
    name: 'Azul Noite & Prata',
    description: 'Visual corporativo e tecnológico para serviços e lojas',
    primaryColor: '#7CB3F0',
    backgroundColor: '#0A101B',
    surfaceColor: '#121B2B',
    textColor: '#F1F5F9',
    splashBgColor: '#0A101B',
  },
  {
    id: 'graphite-copper',
    name: 'Grafite & Cobre',
    description: 'Estética artesanal para cafeterias, barbearias e estúdios',
    primaryColor: '#D9895B',
    backgroundColor: '#111010',
    surfaceColor: '#1B1918',
    textColor: '#F6F2EE',
    splashBgColor: '#111010',
  },
  {
    id: 'ivory-atelier',
    name: 'Atelier Claro & Espresso',
    description: 'Tema claro editorial para boutiques, clínicas e padarias',
    primaryColor: '#8B6239',
    backgroundColor: '#F7F4EE',
    surfaceColor: '#FFFFFF',
    textColor: '#1C1917',
    splashBgColor: '#F7F4EE',
  },
];

export const BUSINESS_NICHES = [
  { id: 'Gastronomia & Restaurante', catalogLabel: 'Cardápio', unitLabel: 'Mesa' },
  { id: 'Cafeteria & Confeitaria', catalogLabel: 'Cardápio', unitLabel: 'Mesa' },
  { id: 'Barbearia & Estética', catalogLabel: 'Serviços', unitLabel: 'Cadeira' },
  { id: 'Loja & Boutique', catalogLabel: 'Catálogo', unitLabel: 'Atendimento' },
  { id: 'Clínica & Bem-Estar', catalogLabel: 'Procedimentos', unitLabel: 'Sala' },
  { id: 'Hotelaria & Eventos', catalogLabel: 'Experiências', unitLabel: 'Suíte' },
  { id: 'Personalizado', catalogLabel: 'Catálogo', unitLabel: 'Local' },
];

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isLightColor(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.42;
}

export function computeResolvedTheme(settings: RestaurantSettings) {
  const primary = sanitizeHexColor(settings.primaryColor, '#C9A96E');
  const background = sanitizeHexColor(settings.backgroundColor, '#0B0B0D');
  const surface = sanitizeHexColor(settings.surfaceColor, '#131316');
  const text = sanitizeHexColor(settings.textColor, '#F5F3EF');
  const bgIsLight = isLightColor(background);

  const accentLight = bgIsLight
    ? mixHex(primary, '#000000', 0.14)
    : mixHex(primary, '#FFFFFF', 0.26);
  const accentDark = bgIsLight
    ? mixHex(primary, '#000000', 0.26)
    : mixHex(primary, '#000000', 0.22);
  const accentContrast = isLightColor(primary) ? '#0B0B0D' : '#FFFFFF';
  const surfaceElevated = bgIsLight
    ? mixHex(surface, background, 0.45)
    : mixHex(surface, '#FFFFFF', 0.05);
  const muted = mixHex(text, background, 0.36);
  const subtle = mixHex(text, background, 0.54);
  const border = bgIsLight ? 'rgba(20, 18, 16, 0.12)' : 'rgba(255, 255, 255, 0.10)';
  const borderStrong = bgIsLight ? 'rgba(20, 18, 16, 0.20)' : 'rgba(255, 255, 255, 0.16)';
  const inputBg = bgIsLight ? '#FFFFFF' : mixHex(background, '#000000', 0.15);
  const { r: pr, g: pg, b: pb } = hexToRgb(primary);
  const { r: br, g: bg, b: bb } = hexToRgb(background);

  return {
    primary,
    accentLight,
    accentDark,
    accentContrast,
    background,
    surface,
    surfaceElevated,
    text,
    muted,
    subtle,
    border,
    borderStrong,
    inputBg,
    bgIsLight,
    primaryRgb: `${pr}, ${pg}, ${pb}`,
    bgRgb: `${br}, ${bg}, ${bb}`,
  };
}

export function applyThemeToDocument(settings: RestaurantSettings): void {
  if (typeof document === 'undefined') return;
  const resolved = computeResolvedTheme(settings);
  const root = document.documentElement;

  root.style.setProperty('--brand-bg', resolved.background);
  root.style.setProperty('--brand-surface', resolved.surface);
  root.style.setProperty('--brand-surface-elevated', resolved.surfaceElevated);
  root.style.setProperty('--brand-text', resolved.text);
  root.style.setProperty('--brand-muted', resolved.muted);
  root.style.setProperty('--brand-subtle', resolved.subtle);
  root.style.setProperty('--brand-accent', resolved.primary);
  root.style.setProperty('--brand-accent-light', resolved.accentLight);
  root.style.setProperty('--brand-accent-dark', resolved.accentDark);
  root.style.setProperty('--brand-accent-contrast', resolved.accentContrast);
  root.style.setProperty('--brand-border', resolved.border);
  root.style.setProperty('--brand-border-strong', resolved.borderStrong);
  root.style.setProperty('--brand-input-bg', resolved.inputBg);
  root.style.setProperty('--brand-accent-rgb', resolved.primaryRgb);
  root.style.setProperty('--brand-bg-rgb', resolved.bgRgb);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved.background);
  }
}

/**
 * Redimensiona e comprime uma imagem enviada pelo usuário no navegador para caber
 * com folga nos limites de segurança do Firestore sem perder nitidez visual.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: { maxWidth: number; maxHeight: number; maxChars: number; preserveTransparency?: boolean }
): Promise<string> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Envie um arquivo de imagem PNG, JPG ou WebP.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
    image.src = dataUrl;
  });

  const scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }

  const mime = options.preserveTransparency ? 'image/webp' : 'image/jpeg';
  let quality = options.preserveTransparency ? 0.88 : 0.82;
  let result = '';

  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    if (!options.preserveTransparency) {
      ctx.fillStyle = '#0B0B0D';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    result = canvas.toDataURL(mime, quality);
    if (result.length <= options.maxChars) {
      return result;
    }
    quality = Math.max(0.42, quality - 0.12);
    width = Math.max(120, Math.round(width * 0.82));
    height = Math.max(80, Math.round(height * 0.82));
  }

  // Fallback final para JPEG se WebP ainda estiver grande
  result = canvas.toDataURL('image/jpeg', 0.55);
  if (result.length > options.maxChars) {
    throw new Error('Imagem muito pesada. Escolha uma imagem menor ou cole uma URL HTTPS.');
  }
  return result;
}
