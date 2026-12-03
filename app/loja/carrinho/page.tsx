'use client'
import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { produtosExemplo } from '@/lib/loja-propria-catalogo'
import { useEstoqueYampi } from '@/components/loja/EstoqueYampi'
import { lerCarrinho, salvarCarrinho } from '@/components/loja/CompraSimulada'

const formatar = (valor: number) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export default function CarrinhoPage() {
  const carregado = useSyncExternalStore(() => () => {}, () => true, () => false)
  const [alteracoes, setAlteracoes] = useState<Record<string, number> | null>(null)
  const carrinho = alteracoes ?? (carregado ? lerCarrinho() : {})
  const [concluido, setConcluido] = useState(false)
  const itens = produtosExemplo.filter(p => (p.disponivelSimulacao || p.checkoutUrl) && carrinho[p.sku])
  const total = itens.reduce((soma, p) => soma + p.precoPdv * carrinho[p.sku], 0)
  const simulados = itens.filter(p => !p.checkoutUrl)
  const reais = itens.filter(p => p.checkoutUrl)
  const estoque = useEstoqueYampi(reais.length > 0)
  const esgotados = reais.filter(p => estoque[p.sku]?.status === 'esgotado')
  const excedidos = reais.filter(p => estoque[p.sku]?.quantidade != null && carrinho[p.sku] > estoque[p.sku].quantidade!)
  const semConsulta = reais.filter(p => !estoque[p.sku] || estoque[p.sku].status === 'indisponivel')
  function atualizar(sku: string, quantidade: number) {
    const proximo = { ...carrinho }
    if (quantidade <= 0) delete proximo[sku]
    else {
      const produto = produtosExemplo.find(p => p.sku === sku)
      const limite = produto?.checkoutUrl ? estoque[sku]?.quantidade : 99
      if (quantidade > (carrinho[sku] || 0) && (limite == null || quantidade > limite)) return
      proximo[sku] = Math.min(quantidade, 99)
    }
    setAlteracoes(proximo); salvarCarrinho(proximo)
  }
  function finalizarSimulacao() { salvarCarrinho({}); setAlteracoes({}); setConcluido(true) }
  const tokens = reais.map(p => {
    const token = p.checkoutUrl?.match(/^https:\/\/aguante\.pay\.yampi\.com\.br\/r\/([A-Za-z0-9]+)$/)?.[1]
    return token ? `${token}:${carrinho[p.sku]}` : null
  })
  const checkout = reais.length > 0 && simulados.length === 0 && esgotados.length === 0 && excedidos.length === 0 && semConsulta.length === 0 && tokens.every(Boolean)
    ? `https://aguante.pay.yampi.com.br/r/${tokens.join(',')}` : null
  return <main className="loja-page loja-inner-page"><div className="ag-container"><Link className="loja-back" href="/loja/colecionaveis">← Continuar explorando</Link><span className="loja-kicker">LOJA AGUANTE / PRÉVIA</span><h1>Carrinho <em>de teste.</em></h1><p className="loja-preview-notice">O checkout dos estádios do Corinthians está em teste e pode gerar cobrança real. Os demais produtos continuam simulados.</p>
    {!carregado ? <p>Carregando carrinho...</p> : concluido ? <div className="loja-waitlist" role="status"><strong>Simulação concluída!</strong><p>Nenhum pedido foi criado e nenhuma cobrança foi feita.</p><Link className="loja-text-link" href="/loja/colecionaveis">Voltar aos produtos ↗</Link></div> : itens.length === 0 ? <div className="loja-empty"><h2>Seu carrinho está vazio.</h2><p>Escolha os produtos para experimentar.</p><Link className="loja-text-link" href="/loja/colecionaveis">Explorar produtos ↗</Link></div> : <div className="loja-cart"><div>{itens.map(p => <article className="loja-cart-item" key={p.sku}><Image src={`/assets/loja/iconyx/${p.sku.toLowerCase()}.webp`} alt="" width={100} height={90} /><div><strong>{p.clube} — {p.categoriaNome}</strong><p>{formatar(p.precoPdv)} · {p.checkoutUrl ? estoque[p.sku]?.status === 'disponivel' ? 'em estoque' : estoque[p.sku]?.status === 'esgotado' ? 'esgotado' : 'estoque a confirmar na Yampi' : 'simulação'}</p><div className="loja-quantity"><button type="button" aria-label={`Diminuir quantidade de ${p.nome}`} onClick={() => atualizar(p.sku, carrinho[p.sku]-1)}>−</button><span>{carrinho[p.sku]}</span><button type="button" disabled={Boolean(p.checkoutUrl && (estoque[p.sku]?.quantidade == null || carrinho[p.sku] >= estoque[p.sku].quantidade!))} aria-label={`Aumentar quantidade de ${p.nome}`} onClick={() => atualizar(p.sku, carrinho[p.sku]+1)}>+</button><button type="button" onClick={() => atualizar(p.sku, 0)}>Remover</button></div></div></article>)}</div><aside className="loja-cart-summary"><h2>Resumo do carrinho</h2><p>Subtotal <strong>{formatar(total)}</strong></p><p>Frete <span>Calculado no checkout</span></p><p>Total dos produtos <strong>{formatar(total)}</strong></p>{checkout ? <><a href={checkout} className="loja-button">Ir para o checkout ↗</a><small>Preço, frete e disponibilidade serão confirmados na Yampi. O pagamento pode gerar cobrança real.</small></> : reais.length && simulados.length ? <small>Para continuar à Yampi, remova os produtos de simulação do carrinho.</small> : esgotados.length ? <small>Remova os itens esgotados para continuar ao checkout.</small> : excedidos.length ? <small>Reduza a quantidade dos itens para o estoque disponível antes de continuar.</small> : semConsulta.length ? <small>Não foi possível confirmar o estoque. Atualize a página para tentar novamente.</small> : reais.length ? <small>Não foi possível preparar o checkout dos itens. Revise o carrinho.</small> : <><button type="button" className="loja-button" onClick={finalizarSimulacao}>Finalizar simulação ↗</button><small>Sem cobrança ou criação de pedido.</small></>}</aside></div>}
  </div></main>
}
