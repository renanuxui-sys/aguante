import assert from 'node:assert/strict'
import test from 'node:test'
import { coletar, ehCamisa } from './scraper-pausecamisas.js'

function card(id, name, estoque = 'InStock') {
  const produto = {
    '@type': 'Product', name, image: 'https://example.com/foto.webp',
    offers: { url: '/produtos/' + id + '/', price: '399.90', priceCurrency: 'BRL',
      availability: 'https://schema.org/' + estoque },
  }
  return `<div class="js-item-product"><script type="application/ld+json">${JSON.stringify(produto)}</script></div>`
}

function pagina(total, cards) {
  return `<script>LS.productsCount = ${total};</script><div class="js-product-table">${cards}</div>`
}

test('Pause usa o domínio da loja e conta esgotados e colecionáveis na paginação', async () => {
  const paginas = [
    pagina(3, card('vasco', 'Camisa Vasco 2010') + card('bayern', 'Camisa Bayern', 'OutOfStock')),
    pagina(3, card('album', 'Álbum Panini 2014')),
  ]
  const produtos = await coletar({ ler: url => paginas[new URL(url).searchParams.get('page') - 1], esperar: async () => {} })
  assert.equal(produtos.length, 1)
  assert.equal(produtos[0].link_original, 'https://www.pausecamisas.com.br/produtos/vasco/')
  assert.equal(produtos[0].preco, 399.9)
})

test('Pause mantém títulos de time e ano e rejeita catálogo sem camisas', async () => {
  for (const nome of ['Camisas Atlético Mineiro 2002', 'Real Bétis 2015', 'Barcelona 2025']) assert.ok(ehCamisa(nome))
  for (const nome of ['Bola Oficial 2026', 'Colete Santos Treino', 'Parka Ponte Preta 2000', 'Álbum Flamengo 2019']) assert.ok(!ehCamisa(nome))
  await assert.rejects(coletar({ ler: () => pagina(1, card('bola', 'Bola Oficial 2026')) }), /Nenhuma camisa/)
})
