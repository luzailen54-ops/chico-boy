export const PAPER_LABELS={THERMAL80:"POS · rollo 80 mm",THERMAL58:"POS · rollo 58 mm",LETTER:"Carta · 8½ × 11 pulgadas"} as const;
export type Paper=keyof typeof PAPER_LABELS;
export const PRINT_PROFILES={POS80_01_V7:{label:"2Connect POS80-01 V7 · USB / LAN / BT",paper:"THERMAL80"},GENERIC80:{label:"Térmica genérica · 80 mm",paper:"THERMAL80"},GENERIC58:{label:"Térmica genérica · 58 mm",paper:"THERMAL58"},LETTER:{label:"Impresora de oficina · carta 8½ × 11",paper:"LETTER"}} as const;
export type PrinterProfile=keyof typeof PRINT_PROFILES;
