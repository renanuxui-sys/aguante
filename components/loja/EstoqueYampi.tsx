'use client'
import { useEffect, useState } from 'react'

type Status = 'disponivel' | 'esgotado' | 'indisponivel'
type Estoque = { status: Status; quantidade: number | null }
export function useEstoqueYampi(ativo: boolean) {
  const [estoque, setEstoque] = useState<Record<string, Estoque>>({})
  useEffect(() => {
    if (!ativo) return
    const controller = new AbortController()
    fetch('/api/loja/estoque', { cache: 'no-store', signal: controller.signal })
      .then(resposta => resposta.ok ? resposta.json() : {})
      .then(dados => setEstoque(dados))
      .catch(() => {})
    return () => controller.abort()
  }, [ativo])
  return estoque
}
export function SeloEstoque({ sku }: { sku: string }) {
  const estoque = useEstoqueYampi(true)
  const status = estoque[sku]?.status
  if (!status) return null
  const rotulos = { disponivel: 'DISPONÍVEL', esgotado: 'ESGOTADO', indisponivel: 'CONSULTAR ESTOQUE' }
  return <span className="loja-product-badge">{rotulos[status]}</span>
}
