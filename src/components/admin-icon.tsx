import type { CSSProperties } from "react";
const paths:Record<string,string>={
 grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 pos:"M3 4h18v12H3z M8 21h8 M12 16v5 M6 8h5 M6 11h3 M16 8h2 M16 11h2",
 box:"m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4 M12 11v10 M8 5l9 4",
 truck:"M3 5h11v12H3z M14 9h4l3 4v4h-7 M5 17a2 2 0 1 0 4 0 M16 17a2 2 0 1 0 4 0",
 chart:"M4 3v17h17 M8 16v-5 M13 16V7 M18 16V4",
 book:"M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h3 M14 15h2",
 shop:"M3 10h18 M4 10l2-6h12l2 6 M5 10v10h14V10 M10 20v-6h4v6",
 transfer:"M4 7h15l-4-4 M20 17H5l4 4 M20 7v5 M4 17v-5",
 tag:"M3 3h8l10 10-8 8L3 11V3Z M7 7h.01",
 receipt:"M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2-3-2Z M9 9h6 M9 13h6",
 settings:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
 arrow:"M4 12h16 M14 6l6 6-6 6",search:"M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5",
 plus:"M12 5v14 M5 12h14",minus:"M5 12h14",close:"M6 6l12 12 M18 6 6 18",menu:"M4 6h16 M4 12h16 M4 18h16",
 cash:"M2 5h20v14H2z M6 9h.01 M18 15h.01 M12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
 card:"M3 5h18v14H3z M3 10h18 M7 15h3",check:"m5 12 4 4L19 6",bag:"M5 7h14l2 14H3L5 7Z M9 7V5a3 3 0 0 1 6 0v2",clock:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2",
};
export function AdminIcon({name,size=20,className,style}:{name:string;size?:number;className?:string;style?:CSSProperties}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}><path d={paths[name]??paths.grid}/></svg>;}
