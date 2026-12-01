'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { produtosExemplo, type ProdutoExemplo } from '@/lib/loja-propria-catalogo'
import { gerarSlugClube } from '@/lib/clube-utils'

const colecoes = new Map<string, ProdutoExemplo[]>()
for (const produto of produtosExemplo) {
  const colecao = colecoes.get(produto.clube)
  if (colecao) colecao.push(produto)
  else colecoes.set(produto.clube, [produto])
}

export default function ColecoesPorClube() {
  const trilho = useRef<HTMLUListElement>(null)
  const [noInicio, setNoInicio] = useState(true)
  const [noFim, setNoFim] = useState(false)

  useEffect(() => {
    const lista = trilho.current
    if (!lista) return
    function atualizarSetas() {
      if (!lista) return
      setNoInicio(lista.scrollLeft <= 1)
      setNoFim(lista.scrollLeft + lista.clientWidth >= lista.scrollWidth - 1)
    }
    const observer = new ResizeObserver(atualizarSetas)
    observer.observe(lista)
    lista.addEventListener('scroll', atualizarSetas, { passive: true })
    return () => {
      observer.disconnect()
      lista.removeEventListener('scroll', atualizarSetas)
    }
  }, [])

  function deslizar(direcao: number) {
    const lista = trilho.current
    if (!lista) return
    const [primeiro, segundo] = lista.children
    if (!segundo) return
    const passo = segundo.getBoundingClientRect().left - primeiro.getBoundingClientRect().left
    lista.scrollBy({ left: direcao * passo })
  }

  return (
    <section className="loja-colecoes ag-container" aria-labelledby="titulo-colecoes">
      <div className="loja-section-heading">
        <div><span className="loja-kicker">ESCOLHA SEU LADO</span><h2 id="titulo-colecoes">Coleções por clube.</h2></div>
        <div className="loja-slide-setas">
          <button type="button" aria-label="Clube anterior" aria-controls="colecoes-clubes" disabled={noInicio} onClick={() => deslizar(-1)}>←</button>
          <button type="button" aria-label="Próximo clube" aria-controls="colecoes-clubes" disabled={noFim} onClick={() => deslizar(1)}>→</button>
        </div>
      </div>
      <ul ref={trilho} id="colecoes-clubes" className="loja-slide-lista">
        {Array.from(colecoes, ([nome, produtos]) => (
          <li className="loja-slide" data-clube={gerarSlugClube(nome)} key={nome}>
            <h3>{nome}</h3>
            <ul className="loja-slide-produtos">
              {produtos.map(produto => (
                <li key={produto.sku}>
                  <Link href={`/loja/produto/${produto.slug}`} aria-label={produto.nome}>
                    <Image src={`/assets/loja/iconyx/${produto.sku.toLowerCase()}.webp`} alt="" width={140} height={110} sizes="(max-width: 560px) 28vw, 150px" />
                    <span>{produto.categoriaNome}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
