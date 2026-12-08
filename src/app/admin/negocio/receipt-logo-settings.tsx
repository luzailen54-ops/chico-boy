"use client";

import { useState } from "react";
import { ReceiptHeading, ReceiptLogo } from "@/components/receipt-logo";
import { receiptAlignments, receiptFonts, receiptLogoControls, receiptLogoFields, type ReceiptHeadingLayout, type ReceiptLogoLayout } from "@/modules/branding/receipt-layout";

export function ReceiptLogoSettings({ src, name, saved }: {
  src?: string;
  name: string;
  saved?: (ReceiptLogoLayout & ReceiptHeadingLayout) | null;
}) {
  const defaults = {
    printLogoScale: receiptLogoControls.printLogoScale.initial,
    printLogoX: receiptLogoControls.printLogoX.initial,
    printLogoY: receiptLogoControls.printLogoY.initial,
  };
  const [layout, setLayout] = useState<ReceiptLogoLayout>(() => ({
    printLogoScale: saved?.printLogoScale ?? defaults.printLogoScale,
    printLogoX: saved?.printLogoX ?? defaults.printLogoX,
    printLogoY: saved?.printLogoY ?? defaults.printLogoY,
  }));
  const [alignment, setAlignment] = useState(saved?.receiptAlignment ?? "left");
  const [font, setFont] = useState(saved?.receiptFont ?? "system");
  return <div className="mt-4 space-y-3">
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3">
      {src ? <ReceiptLogo src={src} name={name} layout={layout} /> : <p className="text-sm text-slate-500">Guarda un logo para ver la vista previa.</p>}
      <ReceiptHeading company={{name}} title="Comprobante interno" layout={{receiptAlignment:alignment,receiptFont:font}} />
    </div>
    {receiptLogoFields.map(field => {
      const { label, min, max, unit } = receiptLogoControls[field];
      return <label className="block" key={field}>
        <span className="flex justify-between gap-3">{label}<span>{layout[field]}{unit}</span></span>
        <input className="mt-1 block w-full" name={field} type="range" min={min} max={max} value={layout[field]}
          onChange={event => setLayout({ ...layout, [field]: event.target.valueAsNumber })} />
      </label>;
    })}
    <button type="button" onClick={() => setLayout(defaults)} className="text-sm text-teal-700 underline">Restablecer posición y tamaño</button>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Alineación del encabezado<select name="receiptAlignment" value={alignment} onChange={event=>setAlignment(event.target.value)}>
        {Object.entries(receiptAlignments).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Letra del encabezado<select name="receiptFont" value={font} onChange={event=>setFont(event.target.value)}>
        {Object.entries(receiptFonts).map(([value,preset])=><option key={value} value={value}>{preset.label}</option>)}
      </select></label>
    </div>
  </div>;
}
