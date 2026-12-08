import type { CSSProperties } from "react";
import { receiptAlignments, receiptFonts, receiptLogoControls, type ReceiptHeadingLayout, type ReceiptLogoLayout } from "@/modules/branding/receipt-layout";

export function ReceiptLogo({ src, name, layout }: {
  src?: string | null;
  name: string;
  layout?: Partial<ReceiptLogoLayout> | null;
}) {
  if (!src) return null;
  const style = {
    "--logo-scale": (layout?.printLogoScale ?? receiptLogoControls.printLogoScale.initial) / 100,
    "--logo-left": (layout?.printLogoX ?? receiptLogoControls.printLogoX.initial) / 100,
    "--logo-top": `${layout?.printLogoY ?? receiptLogoControls.printLogoY.initial}px`,
  } as CSSProperties;
  return <div className="receipt-logo-placement" style={style}><img className="ticket-logo" src={src} alt={name} /></div>;
}

export function ReceiptPhones({ phone, alternatePhone }: { phone: string; alternatePhone: string }) {
  const numbers = [...new Set([phone, alternatePhone].filter(Boolean))];
  if (!numbers.length) return null;
  return <p>{numbers.length === 1 ? "Tel." : "Tels."} {numbers.join(" · ")}</p>;
}

export function ReceiptHeading({ company, title, layout }: {
  company: { name: string; rnc?: string | null; address?: string; phone?: string; alternatePhone?: string };
  title: string;
  layout?: ReceiptHeadingLayout | null;
}) {
  const alignment = layout?.receiptAlignment ?? "left";
  const font = layout?.receiptFont ?? "system";
  return <header className="receipt-heading" style={{
    textAlign: Object.hasOwn(receiptAlignments, alignment) ? alignment as keyof typeof receiptAlignments : "left",
    fontFamily: Object.hasOwn(receiptFonts, font) ? receiptFonts[font as keyof typeof receiptFonts].family : "inherit",
  }}>
    <h1 className="text-2xl font-bold">{company.name}</h1>
    {company.rnc && <p>RNC: {company.rnc}</p>}
    {company.address && <p>{company.address}</p>}
    <ReceiptPhones phone={company.phone ?? ""} alternatePhone={company.alternatePhone ?? ""} />
    <h2 className="my-4 text-xl font-bold">{title}</h2>
  </header>;
}
