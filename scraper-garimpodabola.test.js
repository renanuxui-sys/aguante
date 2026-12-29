import assert from 'node:assert/strict'
import test from 'node:test'
import { coletar, identificarEquipe } from './scraper-garimpodabola.js'

test('Garimpo distingue Santos Laguna de Santos e Sport Recife de Defensor Sporting', () => {
  const clubes = [
    { clube: 'Santos', termos: ['santos'] },
    { clube: 'Defensor Sporting', termos: ['sport', 'defensor sporting'] },
  ]
  assert.equal(identificarEquipe('CAMISA DO SANTOS LAGUNA 2004/05', clubes), 'Santos Laguna')
  assert.equal(identificarEquipe('CAMISA DO SANTOS 2004', clubes), 'Santos')
  assert.equal(identificarEquipe('CAMISA DO SPORT 2008', clubes), 'Sport Recife')
  assert.equal(identificarEquipe('CAMISA DO DEFENSOR SPORTING 2010', clubes), 'Defensor Sporting')
})

function cartao(id, name, estoque = 'InStock') {
  const produto = {
    '@type': 'Product', name, image: 'https://example.com/camisa.webp',
    offers: {
      url: 'https://www.garimpodabola.com.br/produtos/' + id + '/',
      price: '799.00', priceCurrency: 'BRL', availability: 'https://schema.org/' + estoque,
    },
  }
  return `<div class="js-item-product"></div><script type="application/ld+json">${JSON.stringify(produto)}</script>`
}

function pagina(...cards) {
  return `<script>LS.productsCount = ${cards.length};</script><div class="js-product-table">${cards.join('')}</div>`
}

test('Garimpo preserva peças de mesmo título com links distintos e exclui esgotados e acessórios', async () => {
  const titulo = 'CAMISA DO BARCELONA 2012/13 - M'
  const html = pagina(cartao(1, titulo), cartao(2, titulo), cartao(3, 'Caneca do Grêmio'),
    cartao(4, 'Camisa do Grêmio 2003', 'OutOfStock'))
  const itens = await coletar({ ler: () => html })
  assert.deepEqual(itens.map(p => p.link_original), [
    'https://garimpodabola.com.br/produtos/1/',
    'https://garimpodabola.com.br/produtos/2/',
  ])
  assert.equal(itens[0].preco, 799)
})

test('Garimpo interrompe a sincronização quando não há camisas disponíveis', async () => {
  const ler = () => pagina(cartao(1, 'Camisa do Grêmio', 'SoldOut'), cartao(2, 'Cachecol'))
  await assert.rejects(coletar({ ler }), /Nenhuma camisa disponível/)
})
