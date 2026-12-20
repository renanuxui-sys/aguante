import assert from 'node:assert/strict'
import test from 'node:test'
import { coletar } from './scraper-yellowsoccerstore.js'

function card(id, name, description, estoque = 'InStock') {
  const produto = {
    '@type': 'Product', name, description, image: 'https://example.com/foto.webp',
    offers: { url: '/produtos/' + id + '/', price: '449.90', priceCurrency: 'BRL',
      availability: 'https://schema.org/' + estoque },
  }
  return `<div class="js-item-product"><script type="application/ld+json">${JSON.stringify(produto)}</script></div>`
}
function pagina(total, cards) {
  return `<script>LS.productsCount = ${total};</script><div class="js-product-table">${cards}</div>`
}
test('Yellow identifica a camisa pela descrição ou pelo modelo e conta as exclusões na paginação', async () => {
  const paginas = [
    pagina(5, card(1, 'LDU 2009', 'Camisa original') + card(2, 'Cantona (cinza)', 'Camisa casual') + card(3, 'Jaqueta Brasil 2006', 'Jaqueta')),
    pagina(5, card(4, 'Hannover 96 (away)', '') + card(5, 'Palmeiras (home)', 'Camisa original', 'OutOfStock')),
  ]
  const produtos = await coletar({ ler: url => paginas[new URL(url).searchParams.get('page') - 1], esperar: async () => {} })
  assert.deepEqual(produtos.map(p => p.titulo), ['LDU 2009', 'Hannover 96 (away)'])
  assert.equal(produtos[0].link_original, 'https://www.yellowsoccerstore.com.br/produtos/1/')
  assert.equal(produtos[0].preco, 449.9)
})

test('Yellow interrompe a coleta sem camisas ou com estoque desconhecido', async () => {
  await assert.rejects(coletar({ ler: () => pagina(1, card(1, 'Romário Tetra', 'Camisa streetwear')) }), /Nenhuma camisa/)
  await assert.rejects(coletar({ ler: () => pagina(1, card(1, 'LDU 2009', 'Camisa', 'Indefinido')) }), /Estoque desconhecido/)
})
