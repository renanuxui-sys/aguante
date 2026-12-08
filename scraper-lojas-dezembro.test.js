import test from 'node:test'
import assert from 'node:assert/strict'
import { extrairShopify, extrairBeanProduto, extrairBeanPagina, extrairWbuy } from './scraper-lojas-dezembro.js'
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
