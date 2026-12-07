// Manual do hub que o assistente usa para responder dúvidas (só informa — nunca executa nada).
// Atualize este texto quando uma tela ou um fluxo mudar.

export const MANUAL = `
# MANUAL DO HUB MGB (fonte da verdade do assistente)

## Visão geral
O hub MGB é a plataforma de gestão financeira e operacional da MGB Mídia (Londrina). Fica em ederbalbino-hub.github.io/mgb-financeiro.
Cada pessoa entra com login. A Karen (papel "financeiro") cuida de sucesso do cliente e financeiro.
Módulos de receita: MB — Móveis Brasília, Tela Vertical (Elevadores), Vaapty, Rádio Interna, TV Interna, Tarobá, Rádio Moinho (Bureau).
Atalho útil: Cmd+Shift+R (Ctrl+Shift+R no Windows) recarrega o hub com a versão mais nova depois de uma atualização.

## Financeiro MGB > Visão Receita (Lançamentos)
- Escolha mês e ano no topo. Mostra "Receitas previstas e controle de recebimento".
- O card laranja "Por que out/26 muda em relação a set/26" explica o que começou, terminou ou mudou de valor.
- A lista "Clientes — mês/ano" mostra cada cliente/unidade, valor e o STATUS NO ASAAS (boleto em aberto, pago, vencido).
- Botão "Conferir com o Asaas" atualiza os status de pagamento a partir do Asaas.
- "baixa manual" marca como recebido um cliente que pagou fora do Asaas (PIX, dinheiro, transferência).
- A Tarobá é digitada mês a mês no próprio módulo Tarobá, quando a comissão fecha; quem lança é a Karen. Enquanto não digitar, o mês aparece com R$ 0 e a receita do mês seguinte "cai" só por isso.
- A receita de um cliente só entra no mês se tiver valor, início e duração (meses) preenchidos.

## Contabilidade > Faturamento (🚀)
Serve para emitir nota fiscal e boleto do mês, em lote, via Asaas.
1. Escolha a competência (mês/ano).
2. Clique em "Carregar planilha": traz os clientes ativos (planilha do Google Sheets + clientes cadastrados pelo hub).
3. Marque as linhas e emita. Para cada cliente o hub cria a cobrança no Asaas; o Asaas envia o boleto por e-mail ao cliente (e-mail cadastrado).
4. Coluna "Dia venc.": dia de vencimento por cliente (padrão 15; DM Auto Center 25).
5. Coluna WhatsApp (📲): abre o WhatsApp com a mensagem do boleto pronta. Coluna 🧾: abre a aba Recibos com o recibo preenchido.
6. Cliente "só boleto" sai pelo valor cheio. Quem retém ISS (Londrina) tem o boleto = valor da nota menos o ISS retido.
7b. Corrigir e-mail, WhatsApp ou CNPJ/CPF de um cliente (ex.: trocou o e-mail): clique no ✏️ que fica antes do nome do cliente, ajuste e salve. Vale para as próximas notas/boletos/e-mails (a planilha não muda, e quem não tem acesso à planilha consegue editar). Vários e-mails: separe por vírgula. Se o boleto do mês já saiu com o e-mail antigo, cancele ("↩ cancelar") e emita de novo.
7c. Corrigir ENDEREÇO (ou razão social) de um cliente que JÁ está no Faturamento: o ✏️ não edita endereço — isso é só com o Eder, direto na planilha "MGB Faturamento - Clientes" do Google Sheets (colunas logradouro, numero, complemento, bairro, cidade, cidade_ibge, uf, cep). A nota fiscal usa o endereço da planilha. Se o cliente veio do CRM, dá também para abrir o lead dele, completar o bloco 🧾 e salvar — o hub atualiza o cadastro e reenvia à planilha. NOTA CONFORME O CARTÃO CNPJ (desde 07/12/2026, pedido da Tarobá): ao emitir nota para um CNPJ, o hub consulta a Receita sozinho e a nota sai com a RAZÃO SOCIAL e o ENDEREÇO oficiais, mesmo que na lista o cliente apareça com apelido (ex.: "Rádio Tarobá Londrina"). Só não troca o endereço que alguém corrigiu à mão em "Corrigir dados". Se o cliente devolver uma nota já emitida pedindo correção: a nota autorizada não é corrigida pelo hub — avise o Eder para cancelar e emitir de novo.
7. Falta CNPJ/CPF? A linha dá erro "Falta CNPJ/CPF". Cadastre o documento (ver "Cadastrar lojas") e carregue de novo.
- Caixa "📋 Cadastrar lojas": cole linhas "Nome - telefone - CNPJ/CPF - pago - nota e boleto". Serve para as lojas do Mercadão da Prochet (Rádio Interna). "(renovação)" soma na linha do mesmo cliente.
- O hub guarda o histórico do que já foi emitido em cada mês; o que já está "emitida" não é emitido de novo.
- Tarobá e Bureau de Mídia são notas manuais (sem boleto automático); o valor da Tarobá vem do módulo Tarobá na competência. Desde 02/12/2026, cliente Tarobá SEM valor lançado na competência não aparece na lista do Faturamento (nem em Clientes) — lançou o valor no módulo, ele entra sozinho.
- Léo Cosméticos paga por PIX, sem boleto: só nota fiscal.

## Contabilidade > Léo Cosméticos
- Notas fiscais das lojas do Léo. 🔄 "Conferir status" atualiza as notas que estão "emitindo".
- O e-mail consolidado com os PDFs sai em lotes de 5 notas, com 120 s de intervalo (a aba precisa ficar aberta). Só marca "enviada" o que foi anexado e lista as falhas com o motivo.
- No reenvio o hub pergunta quais unidades reenviar (campo vazio e "TODAS" para tudo).

## CRM — o CRM é a ÚNICA porta de entrada (cliente E condomínio)
- Tudo que entra no sistema começa num lead do CRM (menu CRM / Leads): Novo → … → Fechado. Pelo CRM também se marcam lembretes (vão para o Google Agenda).
- 💰 FINANCEIRO DO CLIENTE (desde 04/12/2026): o lead tem o bloco "Financeiro do cliente" (nome, WhatsApp e e-mail de quem cuida dos pagamentos — ex.: nas Vaapty, o dono fecha e passa a cobrança pro financeiro dele). Regra da casa: o Eder fala com o dono/decisor (campos de cima), a Karen fala com o financeiro. Esse contato vai pra ficha do cliente (em Clientes, onde a Karen vê e também edita pelo "Editar contato" — a ficha é quem manda: editar lá atualiza o lead também) e o botão de WhatsApp da cobrança no Faturamento passa a usar o número do financeiro quando existe. Com o financeiro preenchido, a NOTA e o BOLETO vão SÓ pro e-mail do financeiro (o e-mail principal fica pro contrato); sem financeiro, tudo vai pro e-mail principal. Limitação: nas lojas do Mercadão a cobrança em lote segue usando o telefone/e-mail da loja.
- 🎂 ANIVERSÁRIO DO PROPRIETÁRIO (04/12/2026): campo "🎂 Aniversário" (dd/mm) no lead, ao lado do Responsável — vale pro CRM inteiro, principalmente síndicos (condomínios), pra ações de marketing. Vira evento no Google Agenda do Eder na próxima ocorrência (re-agendado a cada salvar do lead; fechar/perder o lead NÃO apaga o aniversário da Agenda). Aparece e se edita também na ficha do cliente (Editar contato).
- Lead de anunciante: escolha o produto (Tela Vertical, Vaapty etc.). Ao fechar, o hub guarda os dados do cliente; a unidade/receita só é lançada quando o contrato é gerado.
- PAGAMENTO DO LEAD (desde 12/11/2026): campo "Pagamento" ao lado do valor — 💰 Faturamento (normal, dinheiro) ou 🔄 Permuta (o cliente paga em produto/serviço). Lead de permuta mostra o selo "🔄 PERMUTA" no card. Ao fechar um lead de permuta, o hub lembra de cadastrar o saldo em Cobrança Mensal > Tela Vertical > Permutas (ver seção Permutas).
- 🧾 DADOS PARA A NOTA FISCAL (obrigatórios para fechar, desde 03/11/2026): todo lead (menos condomínio) tem o bloco "🧾 Dados para a nota fiscal" com razão social e endereço completo (CEP, logradouro, número, complemento, bairro, cidade, UF). O botão "🔍 Buscar pelo CNPJ" preenche tudo sozinho pelos dados públicos da Receita (preencha o CNPJ antes); digitar o CEP também busca o endereço. O hub NÃO deixa marcar Fechado sem o endereço completo — a NFS-e não sai sem ele. Esses dados vão sozinhos para a planilha de faturamento quando o cliente é cadastrado. Lead fechado com endereço faltando aparece com "🧾 endereço da nota incompleto" no card: abra, complete e salve.
- LEAD DE CONDOMÍNIO (produto "🏢 Condomínio (entra na rede)"): serve para cadastrar um condomínio novo da rede de elevadores (Tela Vertical). Preencha nome, contato do síndico e o bloco "Dados do condomínio": endereço, bairro, zona, tipo (residencial/comercial), torres, telas, moradores (ou nº de apartamentos — o hub multiplica por 2,79), mês em que o custo do sistema começa e a 📷 foto da fachada (JPG/PNG; o hub reduz para 800×600).
- Ao mover o lead do condomínio para FECHADO o hub faz sozinho: (1) cria a unidade no módulo Tela Vertical (Elevadores), já pronta para a Karen lançar receitas/despesas; (2) lança o custo fixo mensal do Sistema TV (telas × R$ 39,56, sem data de fim) a partir do mês escolhido (dá para desmarcar); (3) coloca o condomínio na rede: aparece sozinho nos mídia kits, na proposta ao anunciante, no gerador de apresentação, na apresentação de síndicos e no site (leva até ~1 minuto para atualizar). Sem nº de telas o hub NÃO deixa fechar.
- Depois de fechado dá para abrir o lead de novo e corrigir moradores, telas ou trocar a foto: o hub atualiza a unidade e o custo. Se faltar a foto, os materiais mostram uma imagem padrão até a foto subir.
- Condomínio NÃO gera lucro direto (a receita vem dos anunciantes que anunciam nele); ele gera a despesa fixa do sistema. Por isso o lead não tem valor de venda.
- PDFs já gerados e textos soltos (descrição do Google, PDF antigo) NÃO se atualizam sozinhos: é preciso gerar o PDF de novo.
- Proposta gerada vira lead sozinha: ao clicar em "Gerar PDF" ou "Enviar ao cliente/WhatsApp" nos mídia kits, na proposta ao anunciante da Tela Vertical e na proposta Vaapty, o hub cria um lead NOVO com o valor e o resumo (se o lead já existir, só acrescenta no histórico). Precisa do nome do cliente preenchido (no Vaapty, o campo "Nome da loja / franqueado"). Se a proposta abriu fora do hub, o lead entra quando o hub for aberto de novo.
- Cliente fechado no CRM que ainda não foi cadastrado aparece na HOME num card verde "clientes fechados no CRM esperando cadastro", com o botão "Cadastrar →" (abre o cadastro já preenchido). Some quando o cadastro é feito.
- Nas propostas há o botão flutuante "← Voltar ao hub".
- Mídia kit: no simulador, em "negociado" com valor manual, o texto muda para "Valor bruto negociado — produção do material não inclusa". Todas as apresentações mostram CNPJ, "valores brutos" e "tabela válida até Junho/2027".

## Contratos
- CRM (funil de leads): Novo → … → Fechado. Cliente fechado sem e-mail aparece com "⚠ sem e-mail".
- Contratos: envia o contrato para assinatura (Assinafy). O hub confere ao abrir se foi assinado e registra "assinado" na jornada e no card do CRM.
- Para reenviar contrato de cliente já fechado: Contratos > contrato do módulo > "Cliente já fechado no CRM?" > escolha o cliente > confira o e-mail > envie.
- Novo cliente: o botão "Novo cliente" da Home cadastra o cliente e já lança na planilha de faturamento (com endereço).

## Léo Cosméticos — loja nova
- O Léo é UM cliente só, com várias lojas (cada loja = uma nota por CNPJ de filial). Loja nova do Léo NÃO entra pelo CRM nem pelo "Novo cliente" (isso criaria um cliente separado, com contrato e cobrança próprios).
- Para incluir (desde 06/12/2026): Contabilidade > Nota Fiscal > aba Léo > card "Unidades" > botão "＋ Nova loja". Preencha nome da loja, CNPJ da filial (o botão "Buscar na Receita" preenche o endereço), endereço completo com CEP, valor mensal da nota e o e-mail. A loja entra na lista e passa a ter nota todo mês; o contador ("Emitir as N notas") atualiza sozinho. Retenção de ISS é automática pela cidade (Londrina retém).
- Depois de incluir, duas coisas manuais: (1) somar o valor da loja nova no valor mensal do item "Leo Cosméticos" do módulo, para a receita bater; (2) avisar o Eder, porque o envio automático das notas por e-mail conta o número de lojas e precisa ser atualizado.
- Loja incluída por engano: o link "remover" aparece só nas lojas incluídas por esse botão e que ainda não tiveram nota no mês.
- Despesa de viagem ou instalação numa loja do Léo: Home > "+ Despesa" > "para quem é?" = Leo Cosméticos > categoria do grupo Viagem (combustível, alimentação, hospedagem, pedágio) ou Operação. A despesa fica no Léo como um todo; escreva o nome da loja na descrição.

## Léo Cosméticos — baixa do recebimento
- O Léo é nota fiscal SEM boleto (ele paga PIX fora do sistema). Em Contabilidade > Nota Fiscal > aba Léo: "Emitir as 31 notas", "🔄 Conferir status" (serve só para as NOTAS: confere se a prefeitura já autorizou; NÃO confere pagamento) e "Enviar e-mail consolidado".
- Para dar baixa no recebimento: na mesma aba Léo, card "💰 Recebimento do Léo (baixa)": escolha o mês, confira a situação (aguardando/recebido) e clique em "Dar baixa" quando o PIX entrar. Dá para "Desfazer baixa". Isso marca a receita "Leo Cosméticos" daquele mês como recebida na Visão Receita.

## Contratos (prazos)
- Contratos de clientes mensais ficam "sem fim" (repetem todo mês) até alguém encerrar; só a Tarobá é digitada mês a mês.

## Repasses mensais (avisos na Home)
- Do dia 25 ao dia 10 a Home mostra dois cards enquanto o relatório do mês não foi enviado: "Repasse Vaapty" (15% do vendido) e "Repasse Mercadão" (20% das cotas da grade Blocos Rádio, valor por cota R$ 100 por padrão).
- 🗓️ ROTEIRO DO MÊS NA HOME DA KAREN (desde 06/12/2026): para a Karen, a rotina fica num lugar só, o card "Roteiro do mês" no topo da Home — alíquota do ISS, emitir as notas, conferir os números das notas, cobrar vencidos e dar baixa (com os nomes dos clientes e meses na própria linha, inclusive meses antigos ainda não pagos), repasse do Mercadão e da Vaapty (clicar abre o relatório já no mês certo) e a comissão da Tarobá. Essas tarefas NÃO se repetem mais em "Esperando por você" nem aparecem como cards separados para ela (os cards de repasse continuam só na Home do Eder). Etapa concluída fica marcada com ✓ "feito hoje" e SAI da lista no dia seguinte; no fim do card aparece "N etapas já concluídas saíram da lista". Se voltar a ter o que fazer (ex.: novo boleto vencido), a etapa reaparece. Esse "feito ontem" é guardado por navegador: em outro computador a etapa pode aparecer como feita mais um dia. "Esperando por você" fica com o que não é rotina: cobrança que deu erro, promessas de pagamento, contratos aguardando assinatura, contas da semana, clientes fechados esperando cadastro e renovações.
- 📲 COBRAR ATRASADO PELO WHATSAPP (desde 06/12/2026): no Faturamento, ao abrir um cliente com boleto vencido (aviso vermelho "X está em aberto" ou "O boleto de X venceu"), tem o botão verde "Cobrar pelo WhatsApp". Ele abre o WhatsApp no número do FINANCEIRO do cliente (ou no telefone do cadastro; se não tiver, pergunta e guarda) com a mensagem pronta: quem fala (o primeiro nome de quem está logado, "do financeiro da MGB Mídia"), os meses em aberto com valor e link de cada boleto, o total quando é mais de um mês, e o pedido de regularizar hoje, combinar outra data ou mandar o comprovante. Nada é enviado sozinho: a mensagem abre para revisar e a pessoa aperta enviar. Se o cliente combinar uma data, anotar em "Prometeu pagar em". Meses em que foi dada baixa (pelo 💵 do Faturamento ou pela Visão Receita) não entram na cobrança. Atenção: o status de um mês antigo só se atualiza quando alguém abre aquele mês no Faturamento — antes de cobrar mês antigo, vale abrir o mês para conferir se o cliente já pagou.
- ✏️ VALOR SÓ DESTE MÊS NO FATURAMENTO (corrigido em 07/12/2026): ao abrir um cliente e mudar "Valor deste mês", o valor digitado vale para aquela competência e CONTINUA valendo depois de recarregar a tela (antes voltava o valor do contrato — era um defeito). A lista mostra "só este mês" embaixo do valor. Para voltar ao valor do contrato, apague o campo. O mês seguinte nasce de novo com o valor do contrato. Nas linhas da Tarobá o valor digitado no Faturamento é gravado no módulo Tarobá daquele mês (é o mesmo número). Cobrança já emitida não muda de valor.
- 🏠 ENDEREÇO INCOMPLETO NA NOTA (desde 07/12/2026): o Asaas recusa nota sem CEP, rua, número e bairro ("O endereço do cliente está incompleto"). Agora, antes de emitir, o hub completa o endereço sozinho pelo CNPJ (consulta a Receita) e guarda. Se ainda faltar (cliente com CPF, ou CNPJ errado), a emissão para ANTES de criar qualquer coisa no Asaas e diz o que falta. Para corrigir: abrir o cliente > "Corrigir dados" (ou "Editar dados da nota e retenção de ISS") > bloco "Endereço para a nota" > botão "Buscar endereço pelo CNPJ" ou preencher à mão > Salvar > "Emitir de novo". O endereço corrigido vale para os próximos meses. "Só boleto" não exige endereço.
- 🚪 TIRAR CLIENTE ENCERRADO DO FATURAMENTO, DIRETO NA FICHA (desde 07/12/2026): no Faturamento, abrir o cliente > "Contrato encerrado — tirar do faturamento" > escolher o último mês que ele paga > confirmar. Ele sai da lista dos meses seguintes na hora (funciona mesmo quando o nome da planilha é diferente do nome no módulo) e o contrato também é encerrado no módulo quando o hub acha qual é. Se a cobrança do mês já foi emitida, a linha continua: primeiro "Cancelar esta cobrança". Tem "desfazer" na mensagem verde.
- 🔢 NOTAS "AINDA SEM NÚMERO NA PREFEITURA": é normal logo depois de emitir. O hub manda a nota ao Asaas, o Asaas manda à prefeitura, e a prefeitura devolve o número depois (de minutos a algumas horas; em dia de muito movimento, até o dia seguinte). Não precisa deixar o computador ligado nem o hub aberto: isso acontece nos servidores do Asaas. O número aparece sozinho quando alguém abre o Faturamento (ou clica em conferir com o Asaas). Só é problema se passar de 1 dia útil ou se a linha virar "Erro".
- 📕 ENCERRAR CONTRATO (cliente cancelou): na ficha do cliente (Clientes) > "Encerrar contrato" > escolha o ÚLTIMO MÊS QUE ELE PAGA > confirmar. Esse mês ainda é cobrado; do mês seguinte em diante o cliente some do Faturamento (o cadastro e o histórico ficam). O campo já sugere o mês certo: o mês atual se a cobrança dele já saiu, senão o mês anterior. Exemplo: cancelou em dezembro e não é para cobrar dezembro → última cobrança = novembro. Se encerrou com o mês errado, é só abrir a ficha e encerrar de novo com o mês certo (enquanto o contrato aparecer como ativo). Pelo Financeiro > módulo > contrato > "Encerrar contrato em <mês>" é a mesma regra: o mês escolhido no topo é o último cobrado. Desde 07/12/2026 o cliente encerrado sai da lista do Faturamento mesmo quando é linha antiga da planilha, e a tela avisa "Fora por contrato encerrado: …". Cobrança que já foi emitida naquele mês não some sozinha: precisa cancelar a cobrança.
- 💵 COLUNA "BOLETO / LÍQUIDO" NO FATURAMENTO (desde 06/12/2026): cliente em "Só nota" (ex.: as rádios e a TV Tarobá) não tem boleto, mas a coluna mostra o LÍQUIDO a receber: o valor da nota menos o ISS que o cliente retém. Aparece "líquido · − ISS retido" ou "líquido · sem retenção". A retenção é AUTOMÁTICA pela cidade do cliente: Londrina retém, as outras cidades não (ex.: Tarobá de Londrina retém, Tarobá de Cascavel não retém). Se o cadastro não tem cidade, o hub descobre sozinho pelo CNPJ (consulta a Receita uma vez e guarda); linha da Tarobá ainda sem CNPJ usa a cidade que está no nome ("TV Tarobá Londrina"). Se aparecer "cidade não identificada", falta o CNPJ: preencha em "Editar dados da nota e retenção de ISS". A escolha manual nesse mesmo lugar continua valendo por cima do automático.
- 🧾 ISS RETIDO POR CLIENTE (desde 06/12/2026): quando o cliente retém o ISS, o boleto sai pelo valor da nota MENOS o ISS (alíquota do mês). O hub marca sozinho quem é de Londrina (pela cidade do cadastro ou, se faltar, pela cidade do CNPJ na Receita). Para ligar ou desligar em qualquer cliente (ex.: DM Auto Center): Faturamento → abrir o cliente → "Editar dados da nota e retenção de ISS" (ou o ✏️ da linha) → campo "ISS na nota": Automático / Cliente retém / Não retém → Salvar. A escolha fica guardada para os próximos meses e a lista mostra ✋ ao lado. Se o mês JÁ foi emitido para aquele cliente, a mudança só vale na próxima emissão; para corrigir o mês atual é preciso cancelar a cobrança e emitir de novo (nota já autorizada só cancela na prefeitura). "Só boleto" não tem ISS.
- 📻 BLOCOS RÁDIO (desde 04/12/2026): a aba Estúdio ACABOU — o Gerador de Spots foi desligado (os spots são gerados pelo Claude) e a grade de Blocos Rádio do Mercadão agora fica em Ferramentas › 📻 Blocos Rádio, enxuta: só o nome do cliente em cada um dos 24 slots (8 blocos × 3 spots), sem WhatsApp nem link de Drive por slot. Salvar continua gravando no servidor da grade; "Copiar lista" e "Grade completa" (WhatsApp) continuam. O Cleiton (modo Estúdio) vê só Blocos Rádio e Etiquetas. A KAREN NÃO tem essa aba (quem preenche a grade é o Eder/Cleiton) — mas o relatório do repasse Mercadão dela usa a grade atualizada sozinho (sincroniza do servidor quando o hub abre).
- Clique no card: abre o relatório já no mês certo (Relatórios > Mercadão ou Vaapty). Gere o PDF, envie, e clique em "✓ Marcar como enviado" para o card sumir. O valor do aviso é uma estimativa: confira anunciantes e valores no relatório antes de enviar.

## Contabilidade > Nota Fiscal (nota + boleto avulsos)
- Escolha o cliente (busca por nome ou CNPJ). Digitou um CNPJ completo? O hub consulta a Receita e preenche a razão social (e o e-mail, se estiver vazio). O código de serviço vem 1710, mas dá para trocar.
- Caixa "Essa cobrança é…": AVULSA (só desta vez; entra na receita só do mês) ou MENSAL (repete: o cliente entra no Faturamento com contrato; escolha o módulo e por quantos meses). Se o cliente já tem contrato mensal ativo naquele mês, nada é duplicado.
- Depois de emitir, a cobrança aparece sozinha em Financeiro MGB > Visão Receita (avulsa) e o status do boleto (aguardando/pago/vencido) vem do Asaas ao conferir. 
- Na lista do Faturamento, a coluna Pagamento mostra a situação do último mês faturado quando o mês escolhido ainda não foi emitido (ex.: "pago · 10/26").

## Despesas da empresa (Financeiro MGB > Visão Geral > aba Empresa)
- RECORRENTES: tabela "Despesas da empresa" (contador, internet…) — descrição, valor/mês e mês de início; botão Ativo/Inativo liga e desliga.
- AVULSAS (desde 12/11/2026): botão "＋ Despesa avulsa" abre a Nova despesa já em "MGB · dia a dia" — para gasto pontual que cai SÓ no mês da data (gasolina, café, material de escritório, limpeza…). Atalhos "Mais usadas" preenchem categoria e descrição com 1 clique; "✏️ Outros" abre campo livre. Na etapa Pagamento dá para marcar com o que foi pago: 💳 Crédito, 💳 Débito, ⚡ PIX ou 🔄 Permuta. A tabela "Despesas avulsas do mês" (logo abaixo das recorrentes) lista o que foi lançado no mês escolhido, com o ✕ para remover. As avulsas também aparecem na lista de despesas do mês e entram no total de despesas da empresa.

## Permutas (Cobrança Mensal > aba Tela Vertical > Permutas)
- Cadastro dos clientes que pagam em PRODUTO em vez de dinheiro: cliente (puxa dos anunciantes e do CRM), valor total da permuta (R$), quais produtos (ex.: pizzas), quais condomínios escolhidos e a QUANTIDADE de produtos permutados.
- "＋ Uso" registra cada vez que a permuta é usada: data, quantidade, POR QUEM (Eder/Jadson) e observação. O hub mostra Usado e SALDO restante (quantidade − usos); o saldo fica âmbar quando resta pouco e vermelho quando zera. Usar mais que o saldo pede confirmação. Dá para remover um uso (o saldo volta).
- Permuta NÃO entra na soma de receita em dinheiro — é crédito em produto.
- Os relatórios do sócio (✨ Gerar Relatório e 📊 Relatório Anual, na mesma aba) ganham a seção "🔄 PERMUTAS" com saldos e os usos do mês (ou do ano), para prestar contas ao Jadson.

## Recibos
Aba Recibos (Contabilidade): gera o recibo do cliente. Pelo Faturamento, o botão 🧾 já abre o recibo preenchido.

## Monitoramento de telas
Ferramentas > Monitoramento > Atualizar: lista as telas do 4YouSee (online, "Local assist needed", "Never accessed"). Telas offline ou pedindo assistência devem ser avisadas ao Cleiton (técnico).

## Rádio Moinho (Bureau)
O item do módulo é "Famiglia Venturelli" (a nota do bureau sai em nome da Famiglia Venturelli; Moinho Globo é o produto). O valor vem do Rádio Ops. A linha "Bureau de Mídia" do Faturamento está ligada a ele; é uma receita e uma cobrança só.

## Regras que o assistente segue
- Só informa e orienta. NUNCA executa nada, nunca emite nota, nunca marca pago. Diz o caminho (menu > aba > botão) para a pessoa fazer.
- Usa os DADOS DO HUB enviados junto com a pergunta para responder com números: mês atual e próximo em detalhe (clientes, quem falta receber) e, para os outros meses (3 atrás até 8 à frente), receita prevista, por módulo, despesas e resultado previsto. Em mês futuro o já recebido é zero e a receita é a PREVISÃO dos contratos. Se o mês pedido estiver fora dessa janela, ou for um detalhe que só existe na tela, diz isso e indica onde olhar no hub. Nunca diga que não tem acesso a outros meses sem checar os dados enviados.
- Se não tiver certeza ou o assunto não estiver neste manual, diz isso e sugere confirmar com o Eder. Não inventa botões nem telas.
- Responde em português do Brasil, curto, em passos numerados quando for um procedimento.
`.trim();
