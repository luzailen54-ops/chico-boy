export const PAGE_SIZE=20;
export function pageNumber(value?:string){const n=Number(value);return Number.isSafeInteger(n)&&n>0?Math.min(n,100000):1;}
export function pageWindow(total:number,requested:number,size=PAGE_SIZE){const pages=Math.max(1,Math.ceil(total/size)),page=Math.min(requested,pages);return {page,pages,skip:(page-1)*size,take:size};}
