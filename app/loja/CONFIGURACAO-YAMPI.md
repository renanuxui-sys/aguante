# Consulta de estoque da Yampi

Configure no servidor e na Vercel as variáveis `YAMPI_ALIAS`, `YAMPI_USER_TOKEN` e `YAMPI_USER_SECRET_KEY`. As credenciais não devem usar o prefixo `NEXT_PUBLIC_` nem ser adicionadas ao repositório. Para a prévia, defina as variáveis no ambiente Preview da Vercel e faça um novo deploy após configurá-las.

A rota `/api/loja/estoque` consulta apenas os dois produtos mapeados no servidor e devolve somente o estado de disponibilidade. Se o serviço não responder, a configuração estiver ausente ou a resposta não puder ser validada, a loja informa que o estoque deve ser confirmado na Yampi. O checkout permanece responsável pela validação final, incluindo reservas e quantidades.

Depois da configuração, verifique os dois itens e teste um produto de teste com estoque zerado antes de abrir a loja para vendas. Produtos de simulação não consultam a Yampi.
