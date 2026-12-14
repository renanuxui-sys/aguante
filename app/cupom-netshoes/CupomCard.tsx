'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function CupomCard({ disponivel, percentual }: { disponivel: boolean; percentual: number | null }) {
  const [status, setStatus] = useState('')
  async function copiar() {
    try {
      await navigator.clipboard.writeText('AGUANTE')
      setStatus('Cupom copiado!')
      window.dispatchEvent(new CustomEvent('aguante:cupom-copiado', { detail: { cupom: 'AGUANTE' } }))
      const w = window as Window & { dataLayer?: Record<string, unknown>[] }
      w.dataLayer?.push({ event: 'cupom_copiado', cupom: 'AGUANTE', loja: 'Netshoes' })
    } catch {
      setStatus('Selecione e copie o código manualmente.')
    }
  }
  return (
    <div className="rounded-2xl border border-[#e0dee7] bg-white p-6 md:p-8">
      <p className="text-sm font-bold text-[#550fed]">CUPOM AGUANTE</p>
      <p className="mt-3 text-3xl font-bold tracking-tight">{disponivel && percentual ? `Até ${percentual}% de desconto` : 'Desconto em produtos elegíveis'}</p>
      <p className="mt-3 text-sm leading-relaxed text-[#62748c]">{disponivel ? 'Há ofertas elegíveis no nosso catálogo. Confirme o desconto no carrinho.' : 'Não temos confirmação de ofertas elegíveis no momento. Confira as condições na loja.'}</p>
      <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#550fed] bg-[#f7f4ff] p-3">
        <code className="select-all text-xl font-bold tracking-widest text-[#550fed]">AGUANTE</code>
        <button type="button" className="ag-btn-primary px-4 py-3 text-sm" onClick={copiar}>Copiar código</button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-[#62748c]">{status}</p>
      <Link href="/ofertas-netshoes" className="ag-btn-outline mt-3 w-full px-4 py-4 text-sm">Ver ofertas na Netshoes</Link>
      <p className="mt-4 text-xs leading-relaxed text-[#62748c]">Sujeito às regras da campanha. Produtos com tag Seleção não são elegíveis. O Aguante pode receber comissão por compras através de seus links.</p>
    </div>
  )
}
