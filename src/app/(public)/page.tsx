import Link from "next/link";
export default function Home() {
  return <main className="min-h-screen">
    <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 border-b border-white/15 px-6 py-6">
      <Link href="/" className="text-lg font-black tracking-tight">CHICO BOY<span className="block text-xs font-medium tracking-[.22em] text-yellow-400">BARBER SUPPLY</span></Link>
      <Link href="/login" className="rounded-full border border-white/25 px-5 py-3 text-sm hover:border-yellow-400">Acceso administrativo ↗</Link>
    </header>
    <section className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-[1.5fr_1fr] md:py-32">
      <div><p className="mb-7 text-sm font-bold tracking-[.2em] text-yellow-400">REPÚBLICA DOMINICANA</p>
        <h1 className="max-w-3xl text-5xl font-black leading-[1.02] tracking-tight md:text-7xl">Herramientas para<br/><span className="text-yellow-400">elevar tu oficio.</span></h1>
        <p className="mt-8 max-w-xl text-lg leading-8 text-zinc-400">Equipos, herramientas y productos profesionales para quienes hacen de la barbería un arte.</p>
        <Link href="/catalogo" className="mt-10 inline-flex items-center gap-3 rounded-lg bg-yellow-400 px-6 py-4 font-bold text-black">Explorar el catálogo →</Link><Link href="/carrito" className="ml-5 text-sm text-zinc-400">Mi pedido</Link>
      </div>
      <aside className="self-center rounded-2xl border border-white/15 bg-zinc-900 p-8"><p className="text-xs tracking-[.2em] text-zinc-400">PARA BARBEROS PROFESIONALES</p><h2 className="mt-6 text-3xl font-bold">Tu próximo nivel empieza aquí.</h2><p className="mt-4 leading-7 text-zinc-400">Explora los productos disponibles, prepara tu pedido y coordina los detalles con nuestro equipo.</p><div className="mt-8 border-t border-white/10 pt-6 text-sm text-yellow-400">Equipos · Herramientas · Accesorios</div></aside>
    </section>
    <footer className="mx-auto max-w-7xl border-t border-white/15 px-6 py-8 text-sm text-zinc-500">Chico Boy Barber Supply · Herramientas profesionales de barbería</footer>
  </main>;
}
