import {RouteInvoiceList,type InvoiceQuery} from "../invoice-list";

export default async function RouteInvoices({searchParams}:{searchParams:Promise<InvoiceQuery>}){
  return <RouteInvoiceList query={await searchParams}/>;
}
