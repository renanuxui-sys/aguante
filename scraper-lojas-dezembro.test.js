import test from 'node:test'
import assert from 'node:assert/strict'
import { LOJAS, lerWbuy, coletar, extrairShopify, extrairBeanProduto, extrairBeanPagina, extrairWbuy } from './scraper-lojas-dezembro.js'
test('Shopify usa só variantes disponíveis e preço integral', () => {
  const r = extrairShopify(JSON.stringify({ products: [{ id: 1, title: 'Camisa Santos', handle: 'santos', images: [{src:'https://example.com/a.jpg'}], variants:[{available:false,price:'10'},{available:true,price:'200'}] }] }))
  assert.equal(r.produtos[0].preco, 200)
  assert.throws(() => extrairShopify('{}'), /inválido/)
})
test('Bean confirma estoque na página de produto', () => {
  const html = availability => `<script type="application/ld+json">${JSON.stringify({'@type':'Product',name:'Santos 2000',image:['https://example.com/a.jpg'],offers:{availability,price:'299.90'}})}</script>`
  assert.equal(extrairBeanProduto(html('https://schema.org/InStock'),'https://beancamisas.com.br/produto/a').preco, 299.9)
  assert.equal(extrairBeanProduto(html('https://schema.org/OutOfStock'),'https://beancamisas.com.br/produto/a'), null)
  assert.throws(() => extrairBeanPagina('<h1>Erro</h1>'), /Total/)
})
test('Wbuy ignora esgotados e parcelas', () => {
  const html = buy => `<p>1 produtos encontrados</p><div class="item" data-id="1"><a href="camisa/"><img src="https://example.com/a.jpg"></a><h3 class="produto" data-canbuy="${buy}">Camisa Santos</h3><p class="valor_final">R$1.299,90</p><p>10x R$129,99</p></div>`
  assert.equal(extrairWbuy(html('1')).produtos[0].preco,1299.9)
  assert.equal(extrairWbuy(html('0')).produtos.length,0)
  assert.throws(() => extrairWbuy('<h1>Erro</h1>'), /Total/)
})


test('Museu usa seu domínio e inclui camisetas, excluindo acessórios e esgotados', () => {
  const produto = (id, title, available = true) => ({ id, title, handle: `p-${id}`, images: [{src:'https://example.com/a.jpg'}], variants:[{available,price:'149.99'}] })
  const r = extrairShopify(JSON.stringify({ products: [produto(1,'CAMISA GRÊMIO'), produto(2,'CAMISETA MARADONA'), produto(3,'BRAÇADEIRA GRÊMIO'), produto(4,'CAMISA BRASIL',false)] }), LOJAS.museu)
  assert.equal(r.ids.length, 4)
  assert.equal(r.produtos.length, 2)
  assert.ok(r.produtos.every(p => p.link_original.startsWith('https://omuseudabola.com.br/products/')))
})

test('Museu rejeita página repetida para preservar o catálogo existente', async () => {
  const pagina = JSON.stringify({products:[{id:1,title:'BRAÇADEIRA'}]})
  await assert.rejects(coletar('museu', async () => pagina), /Paginação duplicada/)
})

test('Wbuy aceita HTML direto ou aguarda o catálogo após a página intermediária', async () => {
  const html = '<div class="item" data-id="2"><h3 class="produto">Camisa</h3></div>'
  const url = LOJAS.colecionismo.url
  assert.equal(await lerWbuy(url, () => assert.fail(), () => html), html)
  let visitas = 0
  const page = {
    goto: async () => { visitas++ },
    title: async () => 'Continuando para a loja...',
    locator: () => ({ first: () => ({ waitFor: async ({state}) => {
      assert.equal(state, 'attached')
      if (visitas === 1) throw new Error('timeout')
    } }) }),
    content: async () => html,
  }
  assert.equal(await lerWbuy(url, () => page, () => '<p>Aguarde</p>', async () => {}), html)
  assert.equal(visitas, 2)
  page.goto = async () => { throw new Error('timeout') }
  await assert.rejects(lerWbuy(url, () => page, () => '', async () => {}), /Catálogo Wbuy indisponível/)
})
