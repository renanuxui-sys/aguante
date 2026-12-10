import type { Metadata } from 'next'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { criarSupabaseAdmin } from '@/lib/supabase-admin'
import CupomCard from './CupomCard'

const url = 'https://aguante.com.br/cupom-netshoes'
const description = 'Confira o cupom AGUANTE para comprar na Netshoes, veja as condições de uso, copie o código e encontre ofertas de camisas de futebol.'

export const revalidate = 300
function mesAtual() {
  const periodo = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date())
  return periodo.charAt(0).toLocaleUpperCase('pt-BR') + periodo.slice(1)
}

export function generateMetadata(): Metadata {
  const title = `Cupom Netshoes – ${mesAtual()} | Aguante`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Aguante', locale: 'pt_BR', type: 'website' },
    twitter: { card: 'summary', title, description },
  }
}

async function consultarOfertas() {
  try {
    const { data, error } = await criarSupabaseAdmin()
      .from('ofertas_afiliadas')
      .select('cupom_percentual')
      .eq('loja', 'Netshoes')
      .eq('ativo', true)
      .eq('cupom_codigo', 'AGUANTE')
      .eq('cupom_aplicavel', true)
      .order('cupom_percentual', { ascending: false, nullsFirst: false })
      .limit(1)
    if (error || !data?.length) return { disponivel: false, percentual: null }
    const percentual = Number(data[0].cupom_percentual)
    return { disponivel: true, percentual: percentual > 0 && percentual <= 100 ? percentual : null }
  } catch {
    return { disponivel: false, percentual: null }
  }
}

const perguntas = [
  { pergunta: 'Qual é o cupom de desconto da Netshoes divulgado pelo Aguante?', resposta: 'O código é AGUANTE. Ele oferece desconto nos produtos elegíveis da campanha. Confira as ofertas e valide o código no carrinho antes de finalizar a compra.' },
  { pergunta: 'Como usar o cupom AGUANTE na Netshoes?', resposta: 'Copie o código AGUANTE, escolha um produto elegível na página de ofertas e insira o código no campo de cupom do carrinho da Netshoes. Confira o preço final antes de pagar.' },
  { pergunta: 'O cupom funciona em qualquer produto?', resposta: 'Não. O desconto depende da elegibilidade do produto e das regras da campanha. Produtos com a tag Seleção não são elegíveis. Outras restrições podem ser aplicadas pela Netshoes.' },
  { pergunta: 'O cupom pode ser combinado com outras promoções?', resposta: 'Depende das condições da oferta. O carrinho da Netshoes informa se o código é aceito e qual desconto será aplicado.' },
  { pergunta: 'Por que meu cupom não funcionou?', resposta: 'O produto pode não ser elegível, a campanha pode ter mudado ou existir uma restrição de uso. Verifique o código e as condições informadas no carrinho.' },
]

export default async function CupomNetshoesPage() {
  const cupom = await consultarOfertas()
  const periodo = mesAtual()
  return (
    <main className="min-h-screen bg-[#f5f5f5]">
      <Navbar />
      <section className="bg-[url('/assets/bg-hero.png')] bg-cover bg-top pb-14 pt-12 md:pb-20 md:pt-36">
        <div className="ag-container">
          <nav aria-label="Localização" className="mb-8 flex flex-wrap gap-2 text-sm text-[#62748c]">
            <Link href="/" className="ag-link">Início</Link><span aria-hidden="true">/</span>
            <Link href="/cupons" className="ag-link">Cupons</Link><span aria-hidden="true">/</span>
            <span aria-current="page">Netshoes</span>
          </nav>
          <div className="grid items-center gap-10 md:grid-cols-[1.2fr_1fr] md:gap-16">
            <div>
              <p className="mb-5 text-sm font-bold uppercase tracking-wide text-[#550fed]">Cupons Aguante · {periodo}</p>
              <h1 className="text-[42px] font-light leading-[1.08] tracking-[-0.06em] md:text-[64px]">Cupom de desconto Netshoes</h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#62748c] md:text-lg">Use o cupom <strong className="text-[#282828]">AGUANTE</strong> em produtos elegíveis da Netshoes. Encontre ofertas de camisas de futebol e confira o desconto antes de finalizar sua compra.</p>
            </div>
            <CupomCard {...cupom} />
          </div>
        </div>
      </section>
      <section className="py-12 md:py-16">
        <div className="ag-container">
          <h2 className="text-3xl font-bold tracking-tight">Como usar o cupom Netshoes?</h2>
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              ['Copie o código', 'Copie AGUANTE no quadro acima.'],
              ['Escolha seu produto', 'Veja as ofertas de camisas e selecione um produto elegível.'],
              ['Aplique no carrinho', 'Insira AGUANTE no campo de cupom e confirme o desconto antes de pagar.'],
            ].map(([heading, body], index) => (
              <li key={heading} className="rounded-2xl border border-[#e0dee7] bg-white p-6">
                <span className="text-sm font-bold text-[#550fed]">0{index + 1}</span>
                <h3 className="mt-3 text-lg font-bold">{heading}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#62748c]">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="pb-12 md:pb-16">
        <div className="ag-container">
          <div className="rounded-2xl bg-[#282828] p-8 text-white md:flex md:items-center md:justify-between md:gap-8 md:p-10">
            <div>
              <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Encontre ofertas de camisas de futebol</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75">Confira a seleção de ofertas da Netshoes no Aguante, filtre pelo seu clube e consulte os preços e condições de cada produto.</p>
            </div>
            <Link href="/ofertas-netshoes" className="ag-btn-primary mt-6 shrink-0 px-6 py-4 text-sm md:mt-0">Explorar ofertas</Link>
          </div>
        </div>
      </section>
      <section className="pb-20">
        <div className="ag-container">
          <h2 className="mb-6 text-3xl font-bold tracking-tight">Dúvidas sobre o cupom Netshoes</h2>
          <div className="max-w-3xl divide-y divide-[#e0dee7] border-y border-[#e0dee7]">
            {perguntas.map(({ pergunta, resposta }) => (
              <details key={pergunta} className="py-5">
                <summary className="cursor-pointer font-bold">{pergunta}</summary>
                <p className="mt-3 text-sm leading-relaxed text-[#62748c]">{resposta}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 max-w-3xl text-xs leading-relaxed text-[#62748c]">O Aguante é uma plataforma independente, não é a loja oficial Netshoes e não controla as regras do cupom. Podemos receber comissão por compras feitas pelos nossos links de afiliado.</p>
        </div>
      </section>
      <Footer />
    </main>
  )
}
