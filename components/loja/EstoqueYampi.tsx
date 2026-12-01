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
  return <>{estoque[sku]?.status === 'disponivel' ? 'EM ESTOQUE' : estoque[sku]?.status === 'esgotado' ? 'ESGOTADO' : 'ESTOQUE A CONFIRMAR'}</>
}
