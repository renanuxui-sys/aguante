import 'server-only'

const produtos = [
  { sku: 'ICFUT0020', yampiProductId: 46865492, yampiSku: 'FAMNXZJBZ' },
  { sku: 'ICFUT0019', yampiProductId: 46866833, yampiSku: '9F3PFZXXJ' },
] as const

type Status = 'disponivel' | 'esgotado' | 'indisponivel'

export async function GET() {
  const alias = process.env.YAMPI_ALIAS
  const token = process.env.YAMPI_USER_TOKEN
  const secret = process.env.YAMPI_USER_SECRET_KEY
  const resultados = await Promise.all(produtos.map(async produto => {
    let status: Status = 'indisponivel'
    let quantidade: number | null = null
    if (alias && /^[a-zA-Z0-9_-]+$/.test(alias) && token && secret) {
      try {
        const resposta = await fetch(`https://api.dooki.com.br/v2/${alias}/catalog/products/${produto.yampiProductId}/skus`, {
          headers: { 'User-Token': token, 'User-Secret-Key': secret },
          cache: 'no-store',
          signal: AbortSignal.timeout(5000),
        })
        if (resposta.ok) {
          const dados = await resposta.json()
          const sku = Array.isArray(dados.data) ? dados.data.find((item: { sku?: unknown }) => item.sku === produto.yampiSku) : null
          if (sku?.quantity_managed === true && sku.blocked_sale === true) { status = 'esgotado'; quantidade = 0 }
          else if (sku?.quantity_managed === true && sku.blocked_sale === false) {
            if (sku.stock_status === 'out_of_stock') { status = 'esgotado'; quantidade = 0 }
            else if ((sku.stock_status === 'in_stock' || sku.stock_status === 'low_stock') && Number.isSafeInteger(sku.total_in_stock) && sku.total_in_stock > 0) {
              status = 'disponivel'
              quantidade = sku.total_in_stock
            }
          }
        }
      } catch { /* Uma falha não deve ser apresentada como estoque disponível. */ }
    }
    return [produto.sku, { status, quantidade }] as const
  }))
  return Response.json(Object.fromEntries(resultados), { headers: { 'Cache-Control': 'no-store' } })
}
