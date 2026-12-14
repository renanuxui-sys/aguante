import assert from 'node:assert/strict'
import test from 'node:test'
import { coletarColecao, extrairPagina } from './scraper-nuvemshop-catalogo.js'

const base = 'https://jaiminhocamisas.com.br'
const semEspera = async () => {}
function cartao(id, oferta = {}, externo = false) {
  const dados = {
    '@type': 'Product', name: 'Grêmio 2001', image: 'https://example.com/foto.webp',
    offers: { url: '/produtos/' + id + '/', price: '189.90', priceCurrency: 'BRL',
      availability: 'https://schema.org/InStock', ...oferta },
  }
  const script = `<script type="application/ld+json">${JSON.stringify(dados)}</script>`
  return externo ? `<div class="js-item-product"></div>${script}` : `<div class="js-item-product">${script}</div>`
}
function pagina(cards, total = 1, tamanho = 1) {
  return `<script>LS.productsCount = ${total}; ${tamanho ? 'productsPerPage: ' + tamanho : ''}</script>
    <div class="js-product-table">${cards}</div>`
}

test('aceita JSON-LD dentro e fora do cartão e conta itens esgotados na paginação', async () => {
  const paginas = [
    pagina(cartao(1) + cartao(2, { availability: 'https://schema.org/OutOfStock' }), 3, 2),
    pagina(cartao(3, {}, true), 3, null),
  ]
  const itens = await coletarColecao(base, 'produtos', { ler: () => paginas.shift(), esperar: semEspera })
  assert.deepEqual(itens.map(p => p.link_original), [base + '/produtos/1/', base + '/produtos/3/'])
  assert.equal(itens[0].preco, 189.9)
  assert.equal(extrairPagina(pagina(cartao(1, { price: '0' })), base).itens[0].produto, null)
})

test('rejeita oferta inválida, página parcial, vazia ou repetida antes de gravar', async () => {
  for (const oferta of [{priceCurrency:'USD'}, {url:'https://example.com/produtos/1/'}, {availability:null}, {price:null}]) {
    assert.throws(() => extrairPagina(pagina(cartao(1, oferta)), base))
  }
  for (const html of ['', pagina(cartao(1), 2, 2), pagina(cartao(1), 2), pagina(cartao(1,{price:'0'}))]) {
    await assert.rejects(coletarColecao(base, 'produtos', { ler: () => html, esperar: semEspera }))
  }
})
