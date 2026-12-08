export const receiptLogoControls = {
  printLogoScale: { label: "Tamaño", min: 50, max: 175, initial: 100, unit: "%" },
  printLogoX: { label: "Posición horizontal", min: 0, max: 100, initial: 50, unit: "%" },
  printLogoY: { label: "Espacio arriba", min: 0, max: 32, initial: 0, unit: " px" },
} as const;

export type ReceiptLogoLayout = Record<keyof typeof receiptLogoControls, number>;
export const receiptLogoFields = Object.keys(receiptLogoControls) as (keyof ReceiptLogoLayout)[];

export const receiptAlignments = { left: "Izquierda", center: "Centro", right: "Derecha" } as const;
export const receiptFonts = {
  system: { label: "Predeterminada", family: "inherit" },
  arial: { label: "Arial", family: "Arial, Helvetica, sans-serif" },
  georgia: { label: "Georgia", family: "Georgia, 'Times New Roman', serif" },
  courier: { label: "Courier New", family: "'Courier New', Courier, monospace" },
} as const;
export type ReceiptHeadingLayout = { receiptAlignment?: string; receiptFont?: string };

export function readReceiptHeadingLayout(form: FormData): ReceiptHeadingLayout {
  const settings: ReceiptHeadingLayout = {};
  const alignment = form.get("receiptAlignment"), font = form.get("receiptFont");
  if (alignment !== null) {
    if (typeof alignment !== "string" || !Object.hasOwn(receiptAlignments, alignment)) throw new Error("Selecciona una alineación válida.");
    settings.receiptAlignment = alignment;
  }
  if (font !== null) {
    if (typeof font !== "string" || !Object.hasOwn(receiptFonts, font)) throw new Error("Selecciona una tipografía válida.");
    settings.receiptFont = font;
  }
  return settings;
}

export function readReceiptLogoLayout(form: FormData): Partial<ReceiptLogoLayout> {
  const layout: Partial<ReceiptLogoLayout> = {};
  for (const field of receiptLogoFields) {
    const raw = form.get(field);
    if (raw === null) continue;
    const value = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
    const { min, max, label } = receiptLogoControls[field];
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`${label}: usa un número entre ${min} y ${max}.`);
    }
    layout[field] = value;
  }
  return layout;
}
