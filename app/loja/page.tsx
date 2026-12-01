import Image from 'next/image'
import Link from 'next/link'
import ColecoesPorClube from '@/components/loja/ColecoesPorClube'
import ProdutosExemplo from '@/components/loja/ProdutosExemplo'
import { produtosExemplo } from '@/lib/loja-propria-catalogo'

export default function LojaPage() {
  return (
    <main className="loja-page loja-home">
      <section className="loja-hero">
        <div className="ag-container loja-hero-inner">
          <div className="loja-hero-copy">
            <span className="loja-eyebrow"><span /> UMA NOVIDADE AGUANTE</span>
            <h1>O futebol ganha <em>um novo lugar.</em></h1>
            <p>Colecionáveis para montar, exibir e continuar vivendo a paixão pelo futebol, dentro e fora de campo.</p>
            <div className="loja-hero-actions">
              <Link className="loja-button" href="/loja/colecionaveis">Explorar colecionáveis <span aria-hidden="true">↗</span></Link>
            </div>
          </div>
          <figure className="loja-hero-art">
            <figcaption>Da arquibancada<br /><em>para a sua estante.</em></figcaption>
            <div className="loja-hero-estadios">
              <Image className="loja-estadio-palmeiras" src="/assets/loja/iconyx/icfut0076.webp" alt="Miniatura do estádio Palestra Italia em blocos de montar" width={483} height={326} sizes="(max-width: 768px) 52vw, 270px" loading="eager" />
              <Image className="loja-estadio-corinthians" src="/assets/loja/iconyx/icfut0020.webp" alt="Miniatura da Neo Química Arena em blocos de montar" width={501} height={309} sizes="(max-width: 768px) 65vw, 350px" loading="eager" />
            </div>
          </figure>
        </div>
      </section>

      <ColecoesPorClube />

      <section className="loja-featured ag-container">
        <div className="loja-section-heading">
          <div><span className="loja-kicker">COLEÇÃO ICONYX</span><h2>Peça por peça, futebol.</h2></div>
          <Link className="loja-text-link" href="/loja/colecionaveis">Ver todos os produtos <span aria-hidden="true">↗</span></Link>
        </div>
        <p className="loja-preview-notice">Monte o estádio onde você torce ou leve o mascote do seu clube para a sua coleção.</p>
        <ProdutosExemplo produtos={produtosExemplo.slice(0, 4)} />
      </section>

      <section className="ag-container loja-club-links"><div className="loja-section-heading"><div><span className="loja-kicker">SEU CLUBE, SUA COLEÇÃO</span><h2>Encontre a sua história.</h2></div><p>Explore as coleções criadas para quem vive futebol.</p></div><div><Link href="/loja/clubes/palmeiras">Palmeiras <span>↗</span></Link><Link href="/loja/clubes/corinthians">Corinthians <span>↗</span></Link></div></section>
    </main>
  )
}
