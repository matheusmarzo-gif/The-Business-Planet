# Valdora — Crônicas de um Reino

Primeira etapa do jogo de simulação medieval: mapa mundial compartilhado,
navegável no navegador, relógio contínuo e presença online.
Uma vez por ano do jogo, a cidade com maior patrimônio do jogador é definida
como sua cidade preferencial. Ela aparece nas informações da conta e é o ponto
central do mapa ao entrar no mundo.

Novos jogadores podem seguir o tutorial interativo guiado pelo Téo, que destaca
controles e construções enquanto apresenta a Assembleia, a visualização das
zonas urbanas e rurais, estradas, armazéns, moradias, produção e comércio. O
tutorial pode ser pausado, retomado ou dispensado; seu progresso é salvo
localmente por conta neste navegador, inclusive ao fechar e abrir o jogo. Durante
o posicionamento, o mapa permanece sem escurecimento; o Téo centraliza footprints
livres e válidos para o Armazém, residência, Chácaras e Casas Rurais. Depois de
posicionar o Armazém, o tutorial orienta a selecionar o prédio e mostrar sua
zona radial de influência de 60 tiles, ajustando o zoom para mostrá-la por
inteiro sem escurecer a tela nem exibir retângulo de foco. O primeiro Armazém
também já começa com quatro funcionários desejados; isso abre
vagas, mas a distribuição regular de trabalhadores ocorre às 12:00. Ao iniciar
uma obra ou alterar nela a quantidade desejada de funcionários ou o salário, o
jogo pode contratar imediatamente parte dos desempregados ativos em até 60 tiles,
conforme o salário
em relação à média regional ponderada; ajustes repetidos no mesmo dia não
permitem ultrapassar a cota acumulada da obra, reiniciada diariamente. Cada obra
recebe 25% dos Work Points diários às 00:00, 06:00, 12:00 e 18:00; o timer mostra
a previsão pelos próximos checkpoints. A
orientação da residência explica Work Points, vagas, contratação diária às
12:00 e o timer da obra. Se a contratação
já tiver passado ou ainda for cedo, o tutorial continua e volta brevemente ao
meio-dia para explicar os trabalhadores, mesmo que o jogador o tenha fechado.
As posições da câmera são salvas por etapa para restaurar o mesmo enquadramento.
Depois que as duas Chácaras terminam, o Téo orienta abrir uma delas, escolher e
salvar outro produto; a loja guiada passa a ser a compatível com essa escolha
(por exemplo, Peixaria para peixe). O tutorial também conduz a abrir a primeira
Casa Rural, trocar a produção da segunda para Pedra e salvar a alteração. A loja
compatível precisa concluir antes de ser ligada: ao iniciar a ligação, a câmera
centraliza no Armazém próprio. A primeira Residência simples 1 e a primeira
construção de cada tipo de loja exigem 1.000 Work Points. As zonas urbanas usam
um azul royal mais saturado para se distinguirem melhor da água.
Nas cinco construções iniciais do tutorial (duas Chácaras, duas Casas Rurais e
a loja compatível com o produto escolhido), o jogo define automaticamente 40
funcionários desejados. Enquanto um edifício estiver em construção, seus
salários são pagos em quatro parcelas de 25% do total diário, às 00:00, 06:00,
12:00 e 18:00; construções concluídas mantêm a folha diária normal.

O catálogo de construções inclui receitas industriais com custos de construção,
capacidades de trabalhadores, estoques e insumos atualizados. Consumos
fracionários de aço, ouro e prata usam probabilidade por lote. Em construções
artesanais, de recursos e industriais, os Work Points restantes após um lote
completo dão a probabilidade de produzir outro lote; os insumos fixos desse lote
só são consumidos quando ele é produzido. Pesqueiros e Cavas de Areia também
usam produção probabilística, e a Ferramentaria pode armazenar até 200
ferramentas para comportar dois lotes.
Porcelana e jóias também podem produzir uma unidade bônus probabilística.

O **Galpão** é uma indústria sem funcionários que amplia o armazenamento de um
único armazém em 400 m³ para Madeira, Pedra, Ferro e Aço. Ele é ligado
automaticamente ao armazém próprio concluído mais próximo, desde que esteja a
até 60 tiles; a construção é bloqueada se não houver um armazém elegível.
Diariamente, o armazém atende primeiro às demandas de materiais das construções
produtivas e às automações de abastecimento; só depois transfere ao Galpão o
estoque e os Work Points restantes. No painel de informações do Galpão,
**Procurar cargas ativamente** permite recolher Madeira, Pedra, Ferro e Aço de
construções e armazéns próprios próximos; também pode retirar materiais de
outros Galpões com essa opção desativada. Galpões com a coleta ativa são
ignorados para impedir transferências circulares. A coleta ativa também ocorre
depois das rotinas de abastecimento e respeita a capacidade de 400 m³. O estoque
do Galpão também pode abastecer as necessidades de produção dentro do raio do
armazém vinculado, mesmo com a coleta ativa habilitada, usando os Work Points
restantes do armazém. Se a equalização do Galpão estiver ativa, ela tem
prioridade sobre a busca ativa: a busca continua em construções e armazéns, mas
não recolhe de outros Galpões. O estoque do Galpão também pode pagar construções
e ser transferido ou vendido pelo armazém vinculado.
O botão **Equalização estoque entre galpões**, também desativado inicialmente,
redistribui Madeira, Pedra, Ferro e Aço entre Galpões próprios a até 60 tiles;
os vizinhos não precisam ativar a opção. Quem envia paga com os Work Points
restantes do armazém vinculado. Se um Galpão estiver desativado, outro Galpão
com a equalização ativa pode retirar todo o estoque dele, inclusive o mínimo
configurado; nesse caso, o armazém vinculado ao Galpão que recebe paga o
transporte.
Enquanto um Galpão estiver desativado, o armazém ligado tenta receber seu
estoque livre diariamente, pagando o transporte com seus Work Points restantes.
A transferência respeita o espaço físico disponível do armazém; o restante fica
no Galpão para tentativas posteriores, assim como unidades reservadas por
ofertas abertas. A tentativa só ocorre se o armazém ligado estiver ativo e
precede a equalização entre Galpões; o estoque livre que não couber ainda pode
ser coletado por outro Galpão com a equalização ativa.
No painel **Produtos e estoque** do armazém vinculado, as quantidades incluem o
estoque dos Galpões ligados; ao passar o cursor sobre uma quantidade, o tooltip
mostra a parcela guardada em cada lugar. O indicador de espaço ocupado, tanto
nos detalhes do prédio quanto em Produtos e estoque, considera somente o estoque
e a capacidade próprios do armazém. Transferências manuais e
vendas do armazém podem usar esse saldo: retiram primeiro do armazém e depois
do Galpão, preservando o estoque mínimo agregado. Nas transferências manuais,
unidades do Galpão exigem que a rota Galpão→armazém→destino caiba no raio de
60 tiles. Nas vendas entre armazéns, basta que o comprador esteja a até 60 tiles
do armazém vinculado; a distância do Galpão não é somada novamente. O custo em
Work Points continua baseado em peso e volume, sem acréscimo por distância.

Ao selecionar uma residência concluída, use **Ver Moradores** para consultar
seus grupos de população e moradores extraordinários. A Prefeitura oferece a
mesma consulta agregada para toda a cidade; use **Visualizar** ao lado de um
morador extraordinário para abrir seus dados em uma nova janela. Moradores
ativos e trabalhadores temporários elegíveis podem ocupar vagas; dependentes
não trabalham. A alocação processa primeiro os moradores extraordinários, em
ordem decrescente de QA, depois o pool temporário e, por fim, os grupos
agregados das residências. Para vagas de professor nas Escolas I–IV, o benefício
das vagas é multiplicado por cinco para moradores extraordinários.
Às 12:00, depois dessa alocação normal, uma segunda etapa tenta preencher vagas
e alocar moradores ativos ainda desempregados da mesma cidade, agora sem o limite
de 60 tiles. Os benefícios continuam considerando a distância até o trabalho.
Essa etapa reduz o bem-estar da residência em até 16 pontos: a redução é
proporcional à parcela de seus trabalhadores empregados nessa segunda etapa.

Para um guia passo a passo de execução no Docker, publicação do PC pelo
Cloudflare Tunnel e migração segura dos dados, consulte
[TUTORIAL_DOCKER_PC.txt](./TUTORIAL_DOCKER_PC.txt). O guia também explica a
configuração do login Google e a importação única dos perfis antigos.

## Publicar online com GitHub, Render e Neon

Esta opção não exige instalar o Docker Desktop no computador. O GitHub guarda o
código e aciona a publicação no Render; o Render executa o servidor do jogo; e
o PostgreSQL hospeda o estado do jogo. Better Auth no servidor usa o Google
OAuth para autenticar jogadores; o jogo exige uma conta para abrir o mapa e
conectar ao mundo.

O jogo também usa **Redis** para controlar a presença dos jogadores e
distribuir atualizações em tempo real. Portanto, além do banco Neon, crie um
serviço compatível com Redis, por exemplo o **Key Value** do Render.
Na tela de entrada, use **Continuar com Google**. O primeiro login Google com o
mesmo e-mail verificado da conta antiga associa o perfil e preserva os dados do
jogador; senhas e sessões anteriores não são migradas.

### 1. Enviar o projeto ao GitHub

Crie um repositório no GitHub e envie para ele os arquivos desta pasta. Se o
repositório contiver esta pasta dentro de outra, configure a pasta do projeto
como diretório raiz (`Root Directory`) no Render.

Não envie senhas, URLs privadas de banco de dados ou arquivos `.env` ao GitHub.

### 2. Configurar PostgreSQL e login Google

O jogo usa Better Auth hospedado junto ao servidor, com login somente pelo
Google. Neon Auth não é necessário. `DATABASE_URL` aponta para o PostgreSQL do
jogo; o servidor cria/atualiza as tabelas do jogo e de autenticação ao iniciar.

No Google Cloud Console, crie um cliente OAuth do tipo **Aplicativo da Web** e
cadastre como URI de redirecionamento autorizada:

```text
<BETTER_AUTH_URL>/api/auth/callback/google
```

Configure estas variáveis localmente em `.env.local` ou no ambiente privado do
serviço:

| Nome | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão do servidor com PostgreSQL. |
| `BETTER_AUTH_URL` | Origem pública canônica do servidor, sem caminho; no desenvolvimento local pode ser `http://localhost:3001`. |
| `BETTER_AUTH_SECRET` | Segredo estável com pelo menos 32 caracteres. |
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth Google. |
| `GOOGLE_CLIENT_SECRET` | Segredo do cliente OAuth Google. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Origens adicionais permitidas, separadas por vírgula; em desenvolvimento, inclua `http://localhost:3000`. |
| `MASTER_EMAIL` | E-mail da conta Google que terá acesso master. |
| `REDIS_URL` | Conexão com Redis/Render Key Value. |

Nunca coloque os segredos Google, `BETTER_AUTH_SECRET` ou URLs privadas no
código, no GitHub ou no chat. No Vite local, o navegador acessa a API por proxy;
`BETTER_AUTH_TRUSTED_ORIGINS` deve incluir a origem do navegador.

#### Migração única dos perfis Neon Auth

Antes de liberar o novo login aos jogadores, importe os perfis antigos para o
banco do jogo. Configure temporariamente `AUTH_DATABASE_URL` para o PostgreSQL
que contém `neon_auth."user"` e mantenha `DATABASE_URL` apontando para o destino.
Com as variáveis Better Auth e Google já configuradas, execute uma vez:

```powershell
npm.cmd run auth:import-neon-users
```

O comando preserva IDs, nomes, e-mails e o estado de verificação, sem copiar
senhas nem sessões. Depois da importação, o primeiro login Google vincula o
perfil existente pelo mesmo e-mail quando o Google confirma o endereço como
verificado. Verifique o resumo de contagens do comando; se a importação falhar
por conflito, não permita novos cadastros e resolva o conflito antes de tentar
novamente. `AUTH_DATABASE_URL` não é usada pelo servidor em runtime e pode ser
removida do ambiente depois do corte.

Para a cópia Docker do servidor, execute a importação com `docker compose run`
antes de recriar/publicar o serviço `game`, para que nenhum jogador use uma
conta nova antes dos perfis serem copiados.

### 3. Criar o Redis no Render

1. No painel do Render, crie um serviço **Key Value** compatível com Redis.
2. Use a URL de conexão interna quando o serviço do jogo e o Key Value estiverem
   na mesma região.
3. Guarde a URL para configurar a variável `REDIS_URL` no serviço web.

### 4. Criar o serviço web no Render

1. No Render, crie um **Web Service** e conecte o repositório do GitHub.
2. Se necessário, informe o diretório do projeto em `Root Directory`.
3. Configure:

   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`

4. Em **Environment Variables**, adicione as variáveis do servidor:

   | Nome | Valor |
   | --- | --- |
   | `DATABASE_URL` | Connection string do PostgreSQL |
   | `BETTER_AUTH_URL` | Origem pública canônica, sem caminho |
   | `BETTER_AUTH_SECRET` | Segredo estável com pelo menos 32 caracteres |
   | `GOOGLE_CLIENT_ID` | ID do cliente OAuth Google |
   | `GOOGLE_CLIENT_SECRET` | Segredo do cliente OAuth Google |
   | `BETTER_AUTH_TRUSTED_ORIGINS` | Opcional; origens adicionais separadas por vírgula |
   | `MASTER_EMAIL` | E-mail da conta Google que terá acesso master |
   | `REDIS_URL` | URL de conexão do Key Value |

   O Render fornece a variável `PORT` para o servidor; não é necessário
   defini-la manualmente. Cadastre as credenciais privadas somente nas
   configurações do serviço, nunca no código ou no GitHub. Cadastre no Google
   Cloud o callback `<BETTER_AUTH_URL>/api/auth/callback/google`.

5. Publique o serviço. O Render fornecerá um endereço público; abra-o para
   acessar o jogo.

### Escolas

Escola I, II, III e IV estão disponíveis na categoria **Prefeitura**. O dono
define o tamanho das turmas e a qualificação mínima de alunos e professores;
professores podem ser moradores ativos contratados pelo sistema normal de
empregos ou trabalhadores temporários, quando a escola pertence a um novo
jogador elegível.
A prévia **Simular contratação** considera a QA mínima configurada: moradores
comuns são avaliados pela QA média da residência, e moradores extraordinários
pela QA individual.
A jornada é fixa em 8 horas. Moradores dependentes podem frequentar escolas do
nível correspondente: a Escola I recebe dependentes sem escolaridade; as
Escolas II, III e IV recebem quem concluiu, respectivamente, as Escolas I, II
e III. “Sem escolaridade” é o grupo inicial da população, não um nível escolar
0. A matrícula diária considera qualificação mínima, vagas, custo da diária,
renda, cesta de consumo, distância e benefício associado.
Quando a residência e a escola pertencem ao mesmo jogador, o benefício associado
da matrícula é multiplicado por 5.
Para cada grupo de alunos, a participação entre escolas é ponderada pelo
benefício associado multiplicado pelas vagas ainda disponíveis em turmas com
professor; vagas são recalculadas à medida que novas matrículas são feitas.

O botão **Simular número de alunos**, abaixo de **Salvar diária**, estima a
matrícula com as configurações atuais do painel e considera professores já
contratados e escolas concorrentes com ciclo ativo na cidade. Mostra o número
estimado de alunos em relação às vagas disponíveis e indica se as turmas devem
lotar; é uma prévia somente de leitura.

O dono inicia o ciclo pelo botão **Iniciar ciclo de ensino**. Enquanto ele
estiver ativo, o número desejado de professores e o tamanho das turmas ficam
bloqueados. O salário ofertado, o custo da diária e a qualificação mínima dos
alunos podem continuar sendo ajustados durante o ciclo. Os meses decorridos são
contados desde o início da turma, que começa quando há professor e ao menos um
aluno, e o ciclo termina ao completar os meses previstos. Diariamente, o ganho
de QA previsto para o ciclo é dividido por sua duração e acumulado conforme a
quantidade de alunos presentes. A turma registra a QA já adquirida e o tamanho
médio dos alunos ao longo do ciclo. Ao concluir, gradua até o tamanho médio
histórico (arredondado e limitado aos alunos atuais), aplica a QA acumulada por
pessoa e procura novos alunos para o próximo ciclo.
Quem conclui a Escola IV passa automaticamente para a classe ativa da
população, inclusive quando é um morador extraordinário.
Interromper o ciclo apaga o progresso em andamento e libera novamente essas
configurações.
Turmas que já estavam em andamento mantêm seus alunos, mas iniciam um novo
progresso de ciclo com este modelo.

**Ver turmas** abre a lista de turmas com QA do professor, quantidade e QA média
dos alunos, meses decorridos, QA já adquirida e tamanho médio da turma. A QA já
adquirida é a QA acumulada em pessoa-dia dividida pelo tamanho médio da turma;
este último corresponde aos alunos-dia divididos pelos dias desde o início do
ciclo. **QA final esperada** soma a QA média atual dos alunos, a QA já adquirida
e a projeção do ganho nos dias restantes, mantendo constantes o professor, a QA
média atual e o tamanho configurado da turma. As turmas sem professor ou alunos
não iniciam um ciclo. Quando o professor é um morador extraordinário, seu nome
abre o painel com os dados da pessoa. O painel da escola mostra alunos
matriculados, progresso médio, receita da última diária e a data do último
processamento; **Atualizar frequência** consulta novamente esses dados. Escolas
cobram a diária dos alunos e não têm aluguel residencial. Como os moradores
não possuem carteiras individuais, a receita diária é creditada ao dono da
escola, sem débito separado dos alunos.
As escolas têm capacidades, custos de construção, ciclos e fórmulas de ensino
próprios.

### Benefício associado das residências

Ao selecionar uma residência concluída, o painel mostra, logo abaixo de
**Salvar aluguel**, o benefício associado calculado com o aluguel, a média de
gastos dos últimos 30 dias e a renda diária média por morador da residência.
Se ela estiver vazia, o cálculo usa a renda média por morador da cidade.
O dono pode editar o aluguel e usar **Simular valor do aluguel** para consultar
o benefício associado estimado sem salvar a alteração. O limite de aluguel
depende da população atual da cidade: menos de 1.000 habitantes, C$ 20; de
1.000 a 2.000, C$ 40; de 2.001 a 6.000, C$ 80; acima de 6.000, sem teto
populacional, mantendo o limite geral de C$ 100.000. Se a população cair para
uma faixa inferior, os aluguéis já salvos acima do novo limite são reduzidos
automaticamente; o crescimento da população não aumenta os aluguéis
automaticamente. Em **Contábil → Residências**,
o relatório apresenta o benefício associado das residências concluídas; passe o
mouse sobre **Aluguel gerado** para ver o aluguel atual por pessoa.
O painel também mostra o apreço da empregabilidade. Com mais de dois moradores,
se pelo menos metade estiver empregada, ele compara o salário médio da residência
com a média salarial dos empregados da cidade. Nos demais casos, se houver vagas
suficientes para a capacidade total da residência num raio de 60 tiles e na
mesma cidade, compara a média salarial ofertada nessas vagas, ponderando cada
vaga pelo número de ofertas e pela distância: peso 2 até 10 tiles, 1,5 acima de
10 até 30 tiles e 1 acima de 30 até 60 tiles. Se não houver vagas suficientes,
usa o salário médio da residência. O apreço da região
é a média da empregabilidade das residências concluídas da mesma cidade num raio
de 10 tiles, incluindo a própria casa. O painel também mostra o apreço da
construção e o apreço interno, que é o maior valor entre 10 e o produto do
apreço da construção pelo apreço da região. Jogadores com patrimônio total
inferior a C$ 500.000 recebem mais 80 pontos de apreço de construção em suas
residências; o patrimônio considera construções, estoques e carteira, e o limite
é estrito (C$ 500.000 não recebe o bônus). Passe o
mouse sobre o benefício associado para consultar `Cb` (média de gastos),
`benefício erro` e `benefício ideal`, além da contribuição individual de cada
produto para o `Cb`. A média diária de cada produto considera a quantidade
consumida por trabalhador empregado, usando os consumidores registrados em cada
dia. Os dados são calculados no servidor a partir do histórico persistido da
residência.

### Demanda Local

Em construções concluídas das categorias **artesanais**, **comerciais**,
**recursos**, **indústrias** e **fazendas**, além de **Chácara**, **Casa Rural**,
**Carvoaria Rural** e **Ferramentaria Rural**, próprias ou de outro jogador,
abra **Demanda Local** para consultar as residências e vagas de trabalho da
mesma cidade em um raio de 60 tiles. O painel mostra moradores ativos e
dependentes, moradores empregados, vagas de emprego e salário médio diário.
A coluna **100% para as necessidades** estima o total diário por produto como
moradores no raio
multiplicados pela demanda diária configurada por pessoa. A tabela agrupa os
produtos por cesta: **Demanda Potencial Total** soma a demanda potencial das
lojas concluídas do produto em até 60 tiles da construção consultada. A demanda
potencial de cada loja usa os moradores empregados ao alcance dela e o mesmo
rateio de benefício associado e oferta efetiva de **Ver concorrência**. **Oferta
total** soma a oferta efetiva de cada loja (o mínimo entre estoque e capacidade
de venda). O **Preço ponderado** usa como peso de cada loja o mínimo entre sua
oferta e demanda potencial. Os dados são agregados no servidor; informações
individuais de outras residências não são expostas. **Bem-estar médio** mostra,
por produto, a média dos pontos que ele contribuiu nos últimos 30 dias,
ponderada pelo número de moradores empregados em cada residência concluída no
raio. Usa o mesmo cálculo de **Ver consumo da casa** (inclusive substituições
entre itens da cesta). Residências sem moradores empregados não contribuem para
a média; se não houver moradores empregados no raio, a tabela mostra “—”.

### Concorrência das lojas

Em uma loja concluída, **Ver concorrência** abre uma tabela com as lojas
concluídas da mesma cidade que vendem o mesmo produto e estão a até 60 tiles da
loja selecionada. **Oferta** é o menor valor entre o estoque atual e a
capacidade diária de venda calculada pelos funcionários e Work Points.
**Dono** mostra o nome do jogador proprietário de cada loja ou, quando
pertence à conta municipal, **Prefeitura de [nome da cidade]**.
As lojas aparecem por distância crescente da loja selecionada, que fica sempre
em primeiro lugar.
**Benefício médio** é a média ponderada pelo número de empregados de cada
residência no raio de cada loja. Passe o cursor sobre o benefício médio para
ver a variância `Σ (benefício da residência − benefício médio)²` e a variância
em torno do centro `1`, `Σ (benefício da residência − 1)²`. As duas somas
consideram cada residência concluída no raio uma vez, inclusive as que não têm
empregados. **Demanda potencial** usa os consumidores
empregados e a demanda base diária por pessoa. Em cada residência, a
participação é distribuída entre lojas acessíveis do mesmo produto, ponderada
pelo benefício associado e pela oferta efetiva de cada loja; a quantidade
resultante usa benefício × demanda base, mantém frações e não é limitada pela
oferta da própria loja. O benefício usa a mesma fórmula das compras,
considerando renda, preço, cesta e distância; nas compras, ele recebe bônus de
10% quando residência e loja pertencem ao mesmo jogador. **Ver** centraliza o
mapa e abre os detalhes daquela loja.

6. No cliente OAuth do Google, registre
   `<BETTER_AUTH_URL>/api/auth/callback/google` como URI de redirecionamento
   autorizada. `BETTER_AUTH_URL` deve corresponder à origem pública do serviço.

Para verificar a conexão com PostgreSQL e Redis, abra
`https://<endereco-do-servico>/api/health`. A resposta esperada é
`{"status":"ok"}`. O mapa e o WebSocket `/ws` exigem uma sessão Google/Better
Auth válida; as rotas do mundo verificam os tokens no servidor.
O painel **Log** apresenta também, a partir da versão implantada, uma janela
das últimas 24 horas com mensagens WebSocket por categoria (incluindo
sincronizações de estradas), bytes de payload, conexões/reconexões, pico
simultâneo observado e horas de conexão. A medição de bytes considera o
conteúdo UTF-8 das mensagens e não inclui o overhead de
WebSocket, TLS ou transporte; conexões anteriores à implantação não são
incluídas. O painel também mostra as consultas SQL com maior volume estimado
por identificador, com o total de chamadas e uma estimativa do tamanho JSON das
linhas retornadas ao servidor. Essa estimativa não inclui o protocolo PostgreSQL
nem equivale aos bytes cobrados pelo Neon; os valores dos parâmetros não são
armazenados. A coleta começa após a implantação. Cada aba conta como um socket
e o pico é amostrado a cada 10 segundos. Compare os horários UTC do painel com
o período selecionado no Render e no Neon.
Cada tipo de construção de um jogador recebe numeração romana individual
(por exemplo, Loja de Arroz I e Loja de Arroz II). O nome aparece no painel de
detalhes. No mapa, construções em andamento mostram uma contagem regressiva
estimada com base no relógio e na velocidade atuais do mundo; sem trabalhadores,
a etiqueta informa **Sem mão de obra!**. Lojas sem funcionários usam a mesma
etiqueta. No início de cada ano, o servidor verifica por cidade se cada
construção ainda está ligada por uma estrada válida à Assembleia; sem conexão,
ela é desativada e a etiqueta mostra **Sem estrada**. Construções sem insumos
locais para um lote de produção e lojas sem
estoque mostram **ALERTA** quando têm mão de obra. Construções produtivas
(fazendas, recursos, construções artesanais, indústrias e residências rurais
produtivas) também mostram **ALERTA** quando a penalidade por falta de ferramentas
passa de 70% ou quando o estoque de seu produto de saída atinge a capacidade
configurada. Construções desativadas mostram **Desativada**; se houver outro
status relevante, as etiquetas são exibidas juntas. Nos demais casos, a
etiqueta mostra o nome do jogador somente para ele; a partir do zoom 3 (de 6),
uma segunda etiqueta abaixo informa o tipo da construção. A velocidade exibida
no relógio do jogo acompanha a configuração atual do servidor. Na aba
**Contábil**, **Visualizar** fecha o painel, centraliza o mapa na construção e
abre seus detalhes.

Cada push para a branch conectada ao Render pode iniciar uma nova publicação.
O relógio global e sua persistência ficam no PostgreSQL; o Redis gerencia a
presença e a distribuição das atualizações em tempo real. Ao conectar, cada
jogador recebe as cidades; estradas e construções são sincronizadas depois
que o centro da câmera identifica a cidade atual. Para outros jogadores, cada
construção mostra apenas o tipo, número, posição, proprietário e situação;
construções da conta municipal identificam a prefeitura e sua cidade como
proprietário. Ao acessar a conta da prefeitura, suas construções também ficam
disponíveis para consulta e exibem a etiqueta da prefeitura no mapa. Detalhes
completos só são enviados ao proprietário enquanto a cidade estiver em exibição.
Alterações posteriores chegam como deltas da cidade visível, e os dados da
cidade anterior são descartados ao trocar de viewpoint. As
estradas são carregadas apenas para a cidade indicada pelo centro da câmera.
A primeira visita carrega essa cidade completa. Ao sair e voltar, o cliente
recebe somente as alterações acumuladas, incluindo demolições; enquanto a
cidade está em exibição, recebe apenas os
tiles modificados nela. As estradas de outras cidades já visitadas permanecem
no estado local. Essa revisão é mantida durante a sessão do navegador; após
recarregar a página, a cidade inicial é baixada novamente. A sincronização
completa diária continua atualizando cidades e construções sem recarregar a
página. Clientes antigos, ainda sem sincronização por cidade, recebem snapshots
compatíveis até recarregarem a versão atualizada.

As imagens do jogo são entregues no formato JPEG XL (`.jxl`) para reduzir a
transferência. Use um navegador com suporte a JPEG XL; em navegadores sem esse
suporte, as imagens do mapa e dos produtos podem não aparecer.

## Executar localmente (opcional)

O fluxo `npm run dev` usa as variáveis de `.env.local`; nele, `DATABASE_URL`
pode apontar para Neon ou PostgreSQL local. O Docker Compose na raiz do
repositório inicia PostgreSQL e Redis locais. `AUTH_DATABASE_URL` só é
necessária temporariamente para importar os perfis Neon Auth antigos; não é
uma dependência de runtime. Para executar o jogo dentro do Docker, siga
[TUTORIAL_DOCKER_PC.txt](./TUTORIAL_DOCKER_PC.txt). Se preferir, instale o
Docker Desktop para Windows em
[docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/)
e, se solicitado, habilite o WSL 2.

Inicie os contêineres em um PowerShell na raiz do repositório e depois execute
o servidor de desenvolvimento na pasta do aplicativo:

```powershell
cd "C:\Valdora\The-Business-Planet"
docker compose --env-file .\tilescape_projeto_completo_4000x4000_seed583921\.env.docker up -d postgres redis
cd .\tilescape_projeto_completo_4000x4000_seed583921
npm.cmd install
npm.cmd run dev
```

Abra **http://localhost:3000** no navegador, crie uma conta ou entre com uma
conta existente. Mantenha o terminal aberto enquanto estiver jogando; `Ctrl+C`
encerra o jogo. Confira o servidor em **http://localhost:3000/api/health**; a
resposta esperada é `{"status":"ok"}`.

Para parar os contêineres, volte à raiz do repositório e use
`docker compose --env-file .\tilescape_projeto_completo_4000x4000_seed583921\.env.docker stop`;
para iniciá-los novamente, use o mesmo comando com `up -d postgres redis`.
`docker compose --env-file .\tilescape_projeto_completo_4000x4000_seed583921\.env.docker down`
remove os contêineres, mas preserva os dados. **Não use `down -v` para parar o
jogo:** essa opção apaga os volumes, incluindo o banco e o estado persistente
do mundo. O relógio do jogo fica pausado enquanto o servidor está parado; ao
reiniciar, ele continua do horário persistido, sem contar o tempo offline.

## Construções e cidades

O mapa tem uma barra inferior com as categorias Construções Artesanais,
Comerciais, Fazendas, Residências, Recursos, Indústrias e Prefeitura. As seis
categorias de construções estão disponíveis para todos os jogadores autenticados;
a categoria Prefeitura também aparece para todos. Nela, todos podem construir
estradas; somente a conta Google configurada em `MASTER_EMAIL` pode criar ou
renomear Assembleias. O prefeito eleito pode administrar a cidade durante o
mandato. Cadastre o mesmo e-mail nas variáveis locais e no Render; crie essa
conta pelo formulário do jogo para ativar a permissão. O
botão **Contábil** abre os relatórios das lojas comerciais, dos armazéns, das residências, das escolas e da
produção do jogador conectado, incluindo todas as construções industriais e
artesanais produtivas. A lista de produção é ordenada alfabeticamente pelo nome
da construção. Ao selecionar uma categoria de construção na
barra inferior, o catálogo abre em um painel lateral à direita; escolha um
edifício no painel e clique no mapa para posicioná-lo.

No painel da Assembleia, todos os jogadores podem consultar o salário mínimo
diário da cidade. A conta Master ou o prefeito em exercício pode alterá-lo; ao
aumentar o piso, salários menores das construções existentes são reajustados automaticamente.
O servidor também impede que uma construção ofereça salário abaixo do mínimo
vigente na cidade. Em **Produtos e estoque** do armazém, passe o mouse sobre o
ícone de um produto para ver o peso unitário e total e o volume unitário e
ocupado pelo estoque.
Na Assembleia, o botão **Tarifas** permite ao prefeito ou Master definir tarifas
de exportação e importação de 0% a 30% por produto. Elas só incidem em compras
entre cidades: a tarifa de exportação é descontada do vendedor, a de importação
é adicionada ao comprador e os valores são destinados às respectivas cidades.
O catálogo também inclui Areia (150 kg, 0,1 m³), Aço (800 kg, 0,1 m³),
Roupa (25 kg, 0,1 m³), Móveis (50 kg, 0,1 m³), Utilitários (5 kg, 0,01 m³),
Sal (1,2 kg, 0,001 m³) e Vidro (30 kg, 0,01 m³); todos têm validade infinita.

A ordem dos cartões é definida por categoria: Comerciais lista primeiro as
lojas de arroz, trigo, cevada, batata e milho, depois Peixaria, Leitaria e
Açougue; em seguida lojas de açúcar, especiarias, vegetais e sal, Padaria,
Queijaria, Frutaria, Chocolateria, lojas de roupas e móveis, loja de utilitários
e Vidraçaria, Loja de Azeite, Loja de Tabaco, Bar e Loja de Vinhos. Fazendas
lista arroz, trigo, cevada,
batata, milho, leiteira, bovina, cana, vegetais, especiarias, cacau e frutas.
Fazenda de Ovelha e Fazenda de Algodão também aparecem em Fazendas.
Construções Artesanais lista Pesqueiro, Ferramentaria, Carvoaria, Casa de
Engenho, Fábrica de Pães e Fábrica de Queijo; Recursos inclui a Cava de Areia.
Indústrias lista Armazém, Silo, Moinho, Fábrica de Chocolate, Usina de Aço,
Fábrica de Fiação, Fábrica Têxtil, Fábrica de Móveis, Fábrica de Utilitários
e Fábrica de Vidros, além do Centro de Exportação e Importação.

A conta Master pode clicar em uma construção para abrir seu painel como antes;
arrastá-la reposiciona a construção. Ela mantém seu estado, funcionários e
estoques; o novo local precisa
respeitar terreno, zona municipal, estradas e ocupação, e não pode deixar
armazéns ligados fora do raio permitido.

Cada compartimento de estoque exibido no painel mostra sua capacidade e nível.
O nível inicial é 1; cada nível aumenta a capacidade em mais 100% da capacidade
original, até o nível 4. O dono pode usar ↑ para fazer upgrade ou ↓ para
reduzir o nível. O upgrade para os níveis 2, 3 e 4 custa, respectivamente, 10%,
40% e 100% do custo esperado da construção. Esse custo soma os materiais pelo
preço estimado dos materiais na aba **Contábil → Produto**, com fallback para
preços médios das ofertas de venda ativas em armazéns/silos concluídos, e a mão
de obra, calculada como 100 Work Points por salário médio municipal. O botão
mostra o custo ao passar o mouse; se faltar preço estimado e anunciado de algum
material, o upgrade fica indisponível. O downgrade não devolve dinheiro, mas
reduz o investimento líquido registrado; só pode ser feito quando o estoque
couber na capacidade reduzida. Os níveis e as capacidades são validados e
persistidos pelo servidor; armazéns e silos mantêm seus limites próprios em m³.

### Configuração editável do jogo

Os dados das 89 construções ficam em arquivos individuais
[`config/construcoes/`](./config/construcoes/), um JSON válido por arquivo
`.txt` nomeado pelo tipo interno (por exemplo, `farm_rice.txt`). É possível
ajustar dimensões, zona, estrada/água exigida, custo de Madeira/Pedra/Ferro/Aço, Work
Points de construção, funcionários, capacidade e estoques de produtos e
insumos, receitas, regras de produção e safras sazonais. Os parâmetros das
fórmulas residem em [`config/formulas/consumo.txt`](./config/formulas/consumo.txt),
[`trabalho.txt`](./config/formulas/trabalho.txt) e
[`transporte.txt`](./config/formulas/transporte.txt); as demandas por produto
continuam em [`config/demanda_basica.txt`](./config/demanda_basica.txt).

Edite somente valores, mantendo a sintaxe JSON, os nomes dos campos e os tipos
de construção existentes. Custos de obra podem incluir Madeira, Pedra, Ferro e
Aço. A estrutura das fórmulas e o comportamento especial
de cada tipo continuam no código; coeficientes, limites e dados podem ser
alterados nos arquivos. Para adicionar um tipo de construção ou uma nova regra
de comportamento, ainda é necessário alterar o código. O gerador valida as
configurações e cria o módulo compartilhado pelo cliente e servidor; se algum
arquivo estiver inválido, o comando falha em vez de iniciar com valores
alternativos.

As configurações não são recarregadas a quente. No desenvolvimento, reinicie
`npm.cmd run dev` após editar os arquivos; `predev` os valida e gera novamente
o módulo. No Render, publique a alteração para executar o build e aplicar os
valores juntos no cliente e no servidor. Os scripts `build`, `lint` e `test`
também validam e geram esse módulo automaticamente.

A primeira estrutura da Prefeitura é a **Assembleia**. Escolha-a no catálogo,
informe o nome da cidade e mova o cursor pelo mapa para ver uma prévia: verde
indica um local válido e vermelho indica água, outra construção ou uma área
municipal incompatível. Clique para selecionar o centro. A Assembleia ocupa
3 × 3 tiles e só pode ser colocada inteiramente em terra; sua área municipal
ocupa 303 × 303 tiles. Áreas municipais não podem se sobrepor nem ultrapassar
os limites do mapa, e o servidor valida essas regras antes de salvar.
Clique na Assembleia para consultar os dados da cidade; a conta master também
pode editar o nome. O painel mostra população, crescimento ou decrescimento
populacional líquido do último processamento mensal, pessoas empregadas, vagas
de emprego ainda abertas e salário médio diário dos empregados. Passe o cursor
sobre a população para ver a capacidade total das residências concluídas,
incluindo as vagas já ocupadas. O botão **Consumo**
abre o consumo médio por pessoa no último dia e nos últimos 30 dias, com as
quantidades consumidas e desejadas por produto e o preço médio pago. Passe o
mouse sobre o ícone de um produto para ver seu consumo base diário por morador.
A contagem de pessoas empregadas inclui moradores das Chácaras, Casas Rurais,
Carvoarias Rurais e Ferramentarias Rurais ativas e concluídas. Quando as vagas
de emprego forem zero, passe o cursor sobre o número para consultar quantas
pessoas ativas estão desempregadas. Esses trabalhadores residentes não alteram
o salário médio nem a folha salarial usada no cálculo da economia municipal.
A economia é `INTEIRO(100 × gastos residenciais com produtos nos últimos 30 dias /
(30 × salário médio diário × pessoas empregadas))`; sem massa salarial, vale
zero. Passe o cursor ou foque o valor **Economia** na Assembleia para ver os
gastos, empregados e salários usados no cálculo, a massa salarial mensal e o
total de aluguéis residenciais gerados nos últimos 30 dias. O aluguel é exibido
como informação complementar e não entra na fórmula do índice. O rótulo da
cidade mantém tamanho legível mesmo ao mudar o zoom.
Na janela da Assembleia, a conta Master ou o prefeito em exercício pode abrir
**Configurar áreas urbanas e rurais** e arrastar no mapa para desenhar vários retângulos por tipo. Cada
região precisa ficar dentro dos 303 × 303 tiles municipais. Regiões do mesmo
tipo podem se sobrepor entre si, mas uma área urbana e uma rural não podem
compartilhar tiles. Regiões urbanas aparecem em azul e rurais em amarelo durante
a edição. Clique em uma área existente no mapa para selecioná-la e destacá-la
também na lista do zoneamento; a seleção na lista destaca a área correspondente
no mapa. Ao selecionar uma categoria, jogadores veem a região relevante; ao
escolher uma construção, o mapa destaca a zona exigida pelo tipo selecionado:
azul para zona urbana e amarelo para zona rural. Em geral:
Construções Artesanais, Comerciais e Residências usam áreas urbanas; Fazendas,
Recursos e Indústrias usam áreas rurais. Ao selecionar uma Escola, a área urbana
é destacada; ao iniciar a construção de estradas, ambas as zonas são exibidas.
Cada tile da construção precisa estar coberto por pelo menos uma região do tipo exigido; a
construção pode atravessar várias áreas do mesmo tipo, desde que a união delas
cubra todo o footprint, inclusive tiles compartilhados pela interseção. A
definição das zonas é persistida e sincronizada em tempo real. Jogadores
autenticados podem iniciar construções em todas as seis categorias; os
Requisitos de zona, terreno, estrada e espaço continuam sendo validados pelo
servidor. Residências e demais construções são descritas abaixo.
Depois de confirmar o local, a Assembleia aparece imediatamente enquanto o
servidor salva; se a operação falhar, ela é removida e a mensagem de erro é
exibida.
Cada cidade possui uma conta municipal independente, que não pode fazer login
diretamente. Cidades existentes são vinculadas ao Master como prefeito inicial;
novas cidades começam com o Master que as criou. Ao clicar na cidade, o painel
mostra o prefeito atual, o ano do mandato, as candidaturas/votos disponíveis e
o histórico anual dos impostos arrecadados para aquela prefeitura.

Os mandatos duram quatro anos do jogo e seguem um calendário global ancorado
em 1100: candidaturas são aceitas nos anos 2 e 3; no ano 4 os jogadores elegíveis
votam; o vencedor assume no ano seguinte. Assim, a primeira candidatura ocorre
em 1101–1102, a primeira votação em 1103 e o próximo mandato começa em 1104.
Vence quem receber mais votos; em empate, vence quem se candidatou primeiro.
Sem candidatos, o prefeito atual permanece. Para se candidatar, é necessário
ter pelo menos 25% do patrimônio pessoal naquela cidade; a conta Master é
dispensada desse requisito. Para votar, é necessário ter pelo menos 10% do
patrimônio pessoal naquela cidade. Cada jogador pode se candidatar e votar uma
vez por cidade e mandato.

O prefeito pode clicar em **Acessar prefeitura** para usar temporariamente a
carteira, construções e estoques da conta municipal. A conta tem as funções
normais de jogo, mas só pode construir dentro da cidade vinculada. Durante o
mandato, o prefeito também pode editar o salário mínimo e as áreas urbanas e
rurais; não pode mudar o nome nem apagar a cidade. Use **Sair da prefeitura**
na barra superior para voltar à conta pessoal. Ao entrar na conta municipal, o
jogo recarrega e focaliza a Assembleia da cidade correspondente. O servidor
valida o mandato em cada requisição, portanto o acesso termina automaticamente
quando outro prefeito assume.
Na janela da Assembleia, todos os jogadores podem abrir **Leis** para consultar
a configuração atual, a proposta em votação e os votos. Somente o prefeito em
exercício (ou a conta Master) pode editar ou apresentar uma mudança à votação.
As leis ficam salvas por cidade e são aplicadas no processamento
diário:

- **Complementação de Renda** define um patamar diário por morador. A prefeitura
  cobre a diferença entre o patamar e a renda média líquida por pessoa,
  multiplicada pelos ocupantes da residência, incluindo dependentes. Os repasses
  são distribuídos proporcionalmente e limitados ao saldo municipal disponível;
  residências que recebem algum repasse ganham 4 pontos de bem-estar, e as demais
  perdem 4% enquanto a lei estiver ativa.
- **Restrição Alimentar** permite limitar por pessoa o consumo diário de arroz,
  trigo, cevada, milho, batata, peixe, carne vermelha e leite. Cada limite precisa
  ser igual ou superior à demanda-base. Com a lei ativa, todas as residências
  recebem o ajuste de bem-estar `87,5% do valor calculado + 12,5 pontos`, e a
  prefeitura paga diariamente `0,05 × salário médio municipal × população`.
- **Incentivo à indústria**, **Incentivo às Fazendas** e **Incentivo ao Comércio**
  devolvem diariamente 10% dos salários pagos nas categorias correspondentes.
  O incentivo industrial não inclui lojas nem fazendas.
- **Imposto sobre Salários** retém 10% dos salários nas categorias selecionadas
  (indústria, comércio, fazendas e construções artesanais), credita o valor à
  prefeitura e reduz a renda líquida usada no consumo residencial.
- **Isenção e Taxação Territorial** usa o mesmo patamar anual nesta cidade.
  Contribuintes cuja parcela do imposto territorial seja igual ou inferior ao
  patamar podem receber de volta o percentual configurado de até 100%. Contribuintes
  acima do patamar podem pagar uma alíquota extra de até 300% sobre essa parcela.
  As duas opções podem ficar ativas ao mesmo tempo. Cada uma expira
  automaticamente quatro anos de jogo após sua promulgação; o painel mostra o
  tempo restante ao lado da lei.
- **Incentivo ao Estudo** reduz a promoção anual de dependentes matriculados em
  escolas com ciclo ativo. A opção **Baixo** custa `Cb × Pe / 2` por dia e reduz
  em 30% a taxa-base de 9% (para 6,3%); **Médio** custa `Cb × 2 × Pe` e reduz
  70% (para 2,7%); **Alto** custa `Cb × 12 × Pe` e reduz 100% (para 0%).
  Dependentes que não estudam continuam com 9%, inclusive moradores
  extraordinários. `Cb` é o salário líquido médio diário usado pelas leis
  municipais e `Pe` é a quantidade de estudantes matriculados. A prefeitura
  paga o custo diariamente. Enquanto o incentivo está ativo, somente
  dependentes matriculados em turma ativa entram na contagem de consumidores e
  recebem renda diária, igual ao custo unitário do benefício do nível escolhido
  (`0,5 × Cb`, `2 × Cb` ou `12 × Cb`).
  A renda média para o consumo divide a renda dos empregados mais esses
  benefícios pelo total de empregados e dependentes matriculados. Com a lei
  desligada, permanece a contagem atual, apenas de empregados.
- **Festa Local da Cidade** tenta atrair um imigrante ativo por dia durante
  60 dias corridos. Um dia sem vaga ainda conta; para cada chegada, a cidade
  precisa ter uma residência concluída com espaço e ao menos uma vaga de emprego
  disponível. A cidade pode propor a festa novamente um ano após o início da
  votação anterior. O custo único adicional é `Sm × 60 × 3.600`, pago ao
  apresentar a proposta mesmo se ela for rejeitada.
- **Livros Infantis Subsidiados** acrescenta 1 ponto de QA por aluno da Escola I
  ao ganho total do ciclo escolar. Se a lei ficar ativa por apenas parte do
  ciclo, o bônus é proporcional aos dias ativos. A prefeitura paga diariamente
  `Sm × número de alunos matriculados em ciclos ativos da Escola I`.
  `Sm` é o salário líquido médio diário usado pelas leis municipais.

Toda alteração de lei, inclusive ativar, desativar ou mudar um fator de uma lei
existente, é apresentada à Assembleia como uma proposta. Apenas uma proposta
pode estar em votação por cidade por vez. Jogadores elegíveis precisam representar
pelo menos 10% do patrimônio total daquela cidade. O voto do prefeito vale
2 pontos e começa favorável à proposta; os demais votos valem 1 ponto. A votação
fica aberta por 1 ano de jogo. Ao término, a proposta é aprovada em caso de
empate ou maioria favorável e rejeitada em caso de maioria contrária. Enquanto
houver uma proposta ativa, as leis atuais continuam valendo e nenhum novo
ajuste pode ser apresentado. A Assembleia mostra uma tag verde com texto dourado
**Lei em Votação** abaixo do nome da cidade.
O mesmo aviso aparece no mapa mundial abaixo da etiqueta da Prefeitura. Ao abrir
o painel da lei ou a Assembleia, é possível ler quais alterações específicas
estão propostas, como ativar ou desativar uma lei e seus novos patamares ou
alíquotas.

O painel mostra o custo diário estimado da Complementação de Renda, o custo
estimado da Restrição Alimentar e de cada incentivo e a arrecadação potencial do
imposto por categoria. O custo da Restrição Alimentar usa a mesma média salarial
líquida e população do processamento diário. As demais estimativas usam os
moradores, salários e categorias selecionadas no formulário; o custo da
complementação é exibido antes do limite imposto pelo saldo municipal. No painel
de uma residência, passe o cursor sobre o bem-estar para ver os pontos de cada
cesta e os efeitos das leis no último processamento diário.
Apresentar qualquer proposta custa `P × Cb × 100`, debitado da tesouraria
municipal no envio, mesmo que a Assembleia a rejeite. `P` é a população da cidade
e `Cb` é o mesmo salário líquido médio diário. Ao propor a Festa Local, soma-se
ao custo geral a taxa única `Sm × 60 × 3.600`. Os custos do Incentivo ao Estudo,
dos Livros Infantis Subsidiados e das propostas aparecem nas despesas municipais
do Contábil.

Use **Demolir** na barra inferior para abrir o painel à direita. Ele mostra um
ícone por tipo de construção que você possui e a quantidade daquele tipo.
Selecione um tipo para centralizar uma construção correspondente no mapa; os
cliques seguintes ficam limitados a esse tipo. Sem selecionar um tipo, ainda é
possível clicar diretamente em construções ou Assembleias. O servidor só
permite demolir construções criadas pela conta ativa; ao demolir uma
Assembleia, sua cidade e área municipal também são removidas.
**Estrada de Terra** aparece como um tipo separado. Ao selecioná-la, os tiles
próprios visíveis são destacados em vermelho; clique em um tile ou arraste ao
longo do trecho para removê-los sem confirmação. Somente quem construiu cada
tile pode demoli-lo; em trechos com estradas de outros jogadores, apenas as
suas serão removidas.
Na Prefeitura, selecione **Estrada de Terra** e clique e arraste para desenhar
um traçado de até 600 tiles. As peças retas e curvas se ajustam aos trechos
vizinhos; cada estrada nova deve se conectar ortogonalmente à Assembleia ou a
uma estrada que já esteja ligada a ela. Essa regra também é aplicada às
estradas existentes: trechos antigos desconectados continuam no mapa e podem
ser usados por construções, mas não podem servir de base para novas estradas
até que sejam reconectados à rede válida. Estradas só são aceitas em terra
dentro de uma área municipal e não podem passar por construções. Jogadores
não-Master pagam C$ 100 por tile
enquanto tiverem de 0 a 100 estradas próprias; a partir da 101ª, o preço dobra
a cada faixa adicional de 100 estradas. O servidor calcula e debita o custo na
mesma transação da construção, considerando somente tiles novos. A conta Master
constrói gratuitamente. Estradas se conectam normalmente mesmo quando os tiles
adjacentes pertencem a jogadores diferentes. Os traçados são salvos e
sincronizados por cidade: jogadores que a visualizam recebem as alterações, e
os demais as recebem ao entrar nela. As junções em T e cruzamentos de quatro
vias também se ajustam às conexões vizinhas. O traçado aparece
imediatamente enquanto o servidor salva e some com uma mensagem caso a
operação seja rejeitada. Cada tile pode ser demolido individualmente e sua
remoção é sincronizada com os demais jogadores.

## Dinheiro

Cada jogador começa com **C$ 25.000**. O saldo aparece na barra superior, ao
lado do contador de viajantes. A carteira é criada no primeiro acesso após esta
atualização para contas sem carteira; saldos já existentes são preservados e a
carteira é guardada no servidor.
Preços, salários, aluguéis, negociações e saldos aceitam até duas casas
decimais (centavos), exibidas no padrão brasileiro; por exemplo, **C$ 1,23**
por litro de leite.

### Residências

Na categoria **Residências**, selecione uma das nove casas para ver no cursor
uma prévia verde/vermelha. Cada tile da casa precisa estar coberto por uma ou
mais áreas urbanas da cidade; o footprint pode atravessar regiões urbanas
vizinhas. Também precisa ficar em terra, sem ocupar outra construção ou estrada
e ao lado de uma estrada. Clique para iniciar a obra:

| Residência | Tamanho | Capacidade | Apreço da construção | Custo | Trabalho necessário |
| --- | --- | --- | --- | --- | --- |
| Simples 1 | 2 × 2 tiles | 4 pessoas | 50 | 60 madeiras, 10 pedras | 10.000 Work Points |
| Simples 2 | 3 × 3 tiles | 32 pessoas | 40 | 300 madeiras, 250 pedras | 150.000 Work Points |
| Simples 3 | 4 × 4 tiles | 128 pessoas | 30 | 1.500 madeiras, 1.000 pedras, 200 ferro | 3.300.000 Work Points |
| Média 1 | 2 × 2 tiles | 4 pessoas | 70 | 90 madeiras, 15 pedras | 15.000 Work Points |
| Média 2 | 3 × 3 tiles | 32 pessoas | 55 | 450 madeiras, 375 pedras | 225.000 Work Points |
| Média 3 | 4 × 4 tiles | 128 pessoas | 40 | 2.250 madeiras, 1.500 pedras, 300 ferro, 100 aço | 4.000.000 Work Points |
| Alta 1 | 2 × 2 tiles | 4 pessoas | 100 | 180 madeiras, 30 pedras, 15 ferro | 15.000 Work Points |
| Alta 2 | 3 × 3 tiles | 32 pessoas | 80 | 900 madeiras, 750 pedras, 50 ferro, 50 aço | 225.000 Work Points |
| Alta 3 | 4 × 4 tiles | 128 pessoas | 60 | 4.500 madeiras, 3.000 pedras, 600 ferro, 250 aço | 4.000.000 Work Points |

A **Chácara** também aparece nessa categoria, mas ocupa área rural e exige
estrada: mede 5 × 5 tiles, abriga até 4 moradores, tem apreço 20 e custa
30 madeiras, 20 pedras e 1.000 Work Points. Durante a obra, os Work Points vêm
dos funcionários alocados. No painel, escolha arroz, trigo, cevada, milho,
batata, peixe, carne vermelha ou leite. Depois de concluída, os moradores ativos
trabalham exclusivamente na Chácara, inclusive para gerar Work Points; os
dependentes não podem estudar. Ela não cobra aluguel: a renda por morador
corresponde a 30% do valor da produção, usando o preço médio local; sem esse
preço, usa metade da renda média da cidade ou, se ela não existir, C$ 5. Trocar
o produto descarta o estoque atual. Arroz, trigo, cevada, milho e batata custam
280 Work Points por unidade; peixe, 252; carne vermelha, 260; leite, 10. O
estoque máximo é 30 unidades para grãos e batata, 40 para peixe e carne vermelha
e 900 para leite. Pode ser ligada a um armazém para transportar, transferir e
vender sua produção.

Casa Rural e Carvoaria Rural também são residências rurais de 5 × 5 tiles;
Ferramentaria Rural ocupa 4 × 4. Todas têm capacidade para 4 moradores, apreço
20, custo de 30 madeiras, 20 pedras e 1.000 Work Points:

| Residência | Produto | Work Points por unidade | Estoque máximo |
| --- | --- | ---: | ---: |
| Casa Rural | Madeira ou Pedra (selecionável no painel) | 2.000 / 6.000 | 5 |
| Carvoaria Rural | Carvão | 500 | 10 |
| Ferramentaria Rural | Ferramentas | 105 | 25 |

Para calcular a renda diária per capita dessas quatro residências produtivas,
usa-se a produção teórica (`Work Points gerados ÷ Work Points por unidade`), não
a quantidade efetivamente obtida pela produção probabilística. Isso estabiliza
a renda e não altera as unidades produzidas nem o estoque.
Na Chácara, o preço continua sendo a média local, com fallback para metade da
renda média da cidade (ou C$ 5). Na Casa Rural, Carvoaria Rural e Ferramentaria
Rural, usa-se o menor preço de compra configurado nos armazéns e silos concluídos
da cidade para o produto produzido, limitado ao teto salarial. Os tetos são:
Madeira = `300 × salário médio ÷ 10`, Pedra = `900 × salário médio ÷ 10`,
Ferramentas = `15,6 × salário médio ÷ 10` e Carvão = `75 × salário médio ÷ 10`.
Sem ordem de compra, usa-se o preço-base: Madeira = `100 × salário médio ÷ 10`,
Pedra = `300 × salário médio ÷ 10`, Ferramentas = `5,2 × salário médio ÷ 10` e
Carvão = `25 × salário médio ÷ 10`. Sem empregados, o cálculo usa o salário
mínimo municipal como salário médio.

Durante as obras dessas três construções, os Work Points vêm dos funcionários
alocados. Depois de concluídas, elas não cobram aluguel; seus moradores ativos
são funcionários fixos e todos os moradores, inclusive dependentes, contribuem
para a produção. Os dependentes não podem estudar. A renda por morador segue o
mesmo cálculo de 30% do valor produzido. A produção pode ser transferida e
vendida por um armazém ligado.

Todos os jogadores podem iniciar construções das seis categorias. Para jogadores
que não são Master, o custo de Madeira, Pedra, Ferro e Aço, quando indicados, é
descontado dos armazéns e silos concluídos do próprio jogador a até 60 tiles do
centro da construção, incluindo o estoque dos Galpões ligados a esses depósitos.
O servidor exige os materiais e faz a cobrança atomicamente ao iniciar a obra.
Se o custo não estiver disponível, a construção não é iniciada. Cada jogador pode
construir um primeiro **Armazém** gratuito, que fica pronto imediatamente; esse
direito permanece registrado mesmo se o armazém for demolido. As demais
construções aparecem com o ícone **Em construção** e avançam com os Work Points
dos funcionários; a conta Master mantém a permissão de iniciar sem materiais e
concluí-las instantaneamente com duplo clique. A capacidade limita os moradores
de cada residência; o apreço local desempata a ordem de ocupação quando os
aluguéis são iguais. Nenhum deles altera estoques de produtos.
Para demolir uma construção, ative **Demolir** e clique em qualquer tile dela.
Não há confirmação; somente o jogador que iniciou a construção pode removê-la.
Ao demolir, metade dos materiais pagos na obra (arredondada para baixo por
material) volta para Armazéns próprios ou Galpões concluídos a até 60 tiles,
desde que haja capacidade livre; o espaço físico e os limites de estoque são
respeitados. Construções Master e o primeiro Armazém, que é gratuito, não
geram devolução.

A barra lateral com dados do mundo foi removida. Clique em uma residência (fora
dos modos de construção e demolição) para abrir o painel lateral: residências
concluídas mostram ocupantes, capacidade, técnica, saúde, bem-estar, empregados
e salário médio dos empregados (calculado a partir dos empregos já alocados:
soma dos salários ÷ número de empregados; sem empregados, o valor é zero);
obras mostram Work Points, empregados
e permitem ao dono editar a quantidade desejada de funcionários ou uma meta
diária de Work Points, além do salário fixo ou de uma taxa por ponto de técnica.
Na meta de Work Points, o jogo arredonda para cima a quantidade necessária,
considera jornada e técnica média e respeita o limite de funcionários da
construção. Sem trabalhadores, estima a técnica pela média de bem-estar da
cidade; sem moradores, usa técnica 10. O salário por técnica é recalculado
pela média atual dos trabalhadores (ou técnica 10 sem empregados), respeitando
o salário mínimo municipal. A carga horária continua editável (4 a 14 h). O
dono também define o aluguel por pessoa (mínimo
C$ 0,01, com até duas casas decimais) da residência. Todo dia às 00:00 do reino,
cidades com menos de 1.000 habitantes recebem até 40 imigrantes municipais
ativos e sem escolaridade, que ocupam as residências concluídas mais baratas com
vaga (empate: maior apreço). Quando a população atual da cidade chega a 1.000,
cada jogador com residências concluídas e vagas pode receber até 4 imigrantes
pessoais por dia de jogo, alocados apenas em suas próprias residências elegíveis.
O limite é de 100 imigrantes efetivamente acomodados por jogador, global entre
cidades; a contagem aparece em **Contábil → Resumo** e não se mistura à
imigração municipal. Na Prefeitura, **Ofertas de Emprego** conta somente vagas
cujo requisito de técnica seja igual ou inferior à média da força de trabalho
ativa da cidade. Essa média é ponderada pela quantidade de moradores ativos
(empregados ou não, inclusive moradores extraordinários); dependentes são
excluídos. Os trabalhadores temporários disponíveis usam a mesma técnica média.
A Festa Local também exige vagas que atendam a esse critério. A população da
cidade é a soma dos ocupantes das suas residências, e o bem-estar municipal é
a média do bem-estar das residências ponderada pelo número de moradores. Todo dia às 00:00 do
relógio do jogo, o aluguel por pessoa é multiplicado pelos moradores e creditado
ao dono da residência. No dia 7 de cada mês, às 03:00, os moradores podem ser
redistribuídos entre as residências concluídas da mesma cidade. A mesma
redistribuição ocorre imediatamente quando o aluguel de uma residência muda e
depois do processamento mensal do crescimento populacional. Se a capacidade
total das residências for maior que a população, cada residência recebe um peso
igual à sua capacidade multiplicada pelo benefício associado individual. O
limiar municipal é a soma desses pesos dividida pela população da cidade.
Residências com benefício acima do limiar são preenchidas; as demais recebem a
parte inteira de `capacidade × benefício associado ÷ limiar`. Os moradores
restantes são distribuídos pelas vagas livres, do maior benefício associado
para o menor (empate: ID da residência). Se a capacidade total for igual ou
menor que a população, a distribuição atual não muda. Se todos os benefícios
forem zero, o limiar não pode ser calculado; nesse caso os moradores são
distribuídos pelas vagas em ordem de ID. A cidade e o total de moradores não
mudam com essa redistribuição. O benefício usa o custo mensal da residência
(consumo médio dos últimos 30 dias valorizado pelo preço médio pago, mais
aluguel), renda diária e apreço local; casas vazias usam a renda média diária
municipal. Cada movimento é registrado no histórico do servidor. A imigração
diária para cidades pequenas e as migrações entre cidades por decrescimento
populacional mantêm suas regras atuais. Como moradores são NPCs sem carteira
individual, não há débito separado. Clique em outro ponto do mapa ou em × para
fechar.
Se o aluguel atual for igual ou superior à média dos aluguéis das residências
concluídas da cidade, cada aumento pode no máximo dobrar o valor atual. Com
média municipal e aluguel atual de C$ 10, por exemplo, pode-se alterar para
C$ 20 e depois para C$ 40, mas não para C$ 40 de uma só vez.

No mesmo horário mensal, a população cresce ou decresce por residência
concluída. O crescimento exige vaga na casa, ofertas de emprego na cidade e
desemprego de no máximo 10% (desempregados ÷ população). As taxas mensais são
0,1% para bem-estar de 0 a 50; 0,3% acima de 50 e abaixo de 100; 1,5% de 100
a 124; 3% de 125 a 149; e 1,5% de 150 a 162. Acima de 162 até o limite atual
de 200, a taxa é 0,3%. Casas parcialmente ocupadas crescem pela própria taxa de
bem-estar. O crescimento adicional calculado sobre a população das casas que
estavam lotadas usa o bem-estar médio ponderado pelos moradores e é distribuído,
em ordem de ID, entre as residências da mesma cidade que ainda tenham espaço,
inclusive as parcialmente ocupadas, respeitando a capacidade. Depois do
crescimento, a população é redistribuída entre as residências pela regra do
benefício associado descrita acima. Por exemplo,
40.000 moradores em casas lotadas com bem-estar médio 35 geram 40 novos
moradores, distribuídos em ordem de ID pelos espaços disponíveis na cidade.
Frações de moradores são arredondadas probabilisticamente. O decrescimento só
ocorre quando o desemprego ultrapassa 10% e a cidade tem pelo menos 2.000
habitantes. Nessas cidades, casas com bem-estar de 0 a 50 perdem 2% da
população; casas acima de 100 perdem 1%, que pode emigrar para uma cidade
aleatória a menos de 850 tiles e que não esteja em decrescimento. Os emigrantes
ocupam primeiro as residências concluídas mais baratas da cidade de destino.
Sem cidade vizinha elegível ou capacidade para recebê-los, a população que saiu
não é adicionada a outro lugar.

### Indústrias

Na categoria **Indústrias**, o **Armazém** (4 × 4 tiles, até 100 funcionários,
capacidade de 50 m³ para qualquer produto) custa 300 madeiras e 60 pedras e
exige 20.000 Work Points. Deve ficar em área rural, ao lado de uma estrada.
O primeiro armazém de cada jogador é gratuito e concluído instantaneamente,
inclusive para a conta Master; ele começa com 200 madeiras e 100 pedras no
estoque e quatro funcionários desejados. Esses são postos abertos, não
contratações garantidas. Armazéns adicionais seguem as regras normais de
construção. A autorização do primeiro armazém é persistida no servidor e não
volta após demolição. Ao clicar em um armazém concluído, use **Produtos e
estoque** no painel lateral para abrir a lista de todos os produtos com o
estoque atual, o custo estimado por unidade e, para cada um, o
**Estoque Máximo Desejável**, o **Estoque Mínimo Desejável**, o valor e se é de
venda ou compra (somente o dono edita; cada linha tem seu botão **Salvar**).
O custo estimado prioriza a estimativa unitária do jogador na aba Produto e
usa como fallback a média dos preços anunciados na cidade, como no Contábil.
O máximo aceita um número ou **MAX** (padrão), que deixa o limite a cargo do
espaço natural de 50 m³; o mínimo é o estoque que o armazém preserva ao vender
ou abastecer suas construções ligadas. A busca filtra produtos pelo nome. O
campo **Preço médio** mostra a média ponderada dos preços de venda em
armazéns concluídos a até 60 tiles, ponderada pela quantidade que cada um pode
oferecer acima do próprio mínimo. **Procurar fornecedores** tenta comprar, para
os produtos configurados como **Compra**, até os estoques desejados, respeitando
preços (inclusive quando a oferta iguala o limite desejado), distância,
capacidade e Work Points; a ação pode ser repetida sem aguardar a rodada
automática, mas cada tentativa respeita o saldo diário restante e não compra
quando os Work Points do dia já foram consumidos. Pedra exige mais Work Points
por unidade que Madeira por ser mais pesada; cada tentativa também mantém o
limite de até metade dos pontos diários.

O **Silo** também fica em Indústrias. Tem 4 × 4 tiles, até 100 funcionários,
capacidade de 400 m³ e custa 300 madeiras, 60 pedras e 20.000 Work Points.
Só pode armazenar Trigo, Cevada, Batata, Milho, Arroz, Frutas, Especiarias,
Cacau, Cana, Azeitona, Uva, Fumo, Algodão e Lã; transferências e compras/vendas
respeitam essa lista.
Assim como o Armazém, ao clicar nele é possível abrir **Produtos e estoque** e
configurar os produtos permitidos.

O **Centro de Exportação e Importação** é uma construção industrial de 6 × 6
tiles, com até 100 funcionários, custo de 3.000 madeiras, 600 pedras, 400
ferros, 100 aços e 1.000.000 Work Points. Cada jogador pode construir um por
cidade. Quando concluído, acessa automaticamente o estoque dos armazéns, silos
e Galpões próprios concluídos naquela cidade. Em **Produtos e estoque**, o dono
publica ofertas com preço unitário e quantidade; a oferta reserva os produtos
nos depósitos mais próximos, respeita o estoque mínimo desejável dos armazéns
e silos e pode ser cancelada para liberar o que ainda não foi vendido. As
ofertas abertas ficam visíveis a todos os Centros do jogo e aceitam compras
parciais. As ofertas de venda vencem após dez anos de jogo.

O formulário mostra o custo unitário estimado do produto (e o total para a
quantidade escolhida) e estima os Work Points de transporte usando os depósitos
mais próximos que reservariam o estoque. Esse custo de transporte é debitado do
vendedor conforme as compras acontecem, não no momento da publicação. As ofertas
do próprio jogador também aparecem em **Ofertas do mercado** e podem ser
canceladas por ali. O vendedor pode comprar a própria oferta usando um Centro
localizado em outra cidade, mas não pode comprá-la usando um Centro da mesma
cidade.

O painel possui também a guia **Ofertas de compra**. Cada Centro pode manter
até quatro ordens abertas, indicando produto, quantidade desejada, preço máximo
por unidade já com impostos e limite de Work Points do comprador por unidade.
O dinheiro e o estoque não são reservados ao publicar. Ao aceitar uma oferta
de venda, ou ao atender uma oferta de compra escolhendo quantidade e preço por
unidade, o jogo mostra uma confirmação com a estimativa de dias. Confirmada a
operação, ela tenta executar imediatamente a maior parcela possível dentro da
divisão igual dos Work Points disponíveis nos Centros comprador e vendedor.
Cada Centro reparte seu saldo entre as ordens automáticas que ainda aguardam
tentativa naquele dia; se uma ordem não puder usar sua parcela, o saldo fica
disponível para as próximas. O saldo da quantidade é tentado novamente no início
de cada dia do jogo; os produtos ainda não adquiridos não ficam reservados
para aquela ordem. Cada parcela revalida tarifas, preço máximo, estoque,
dinheiro, transporte e capacidade de armazenamento. A ordem pode ser cancelada
pelo jogador e é encerrada se a oferta se esgotar ou vencer, ou ao completar
120 dias do jogo desde o início. Ordens de compra publicadas e ofertas de venda
continuam vencendo após dez anos do relógio do jogo.
As tentativas diárias dessas ordens automáticas ocorrem depois do processamento
diário de vendas, produção, fazendas e transporte de cargas.

Ao publicar, o vendedor vê a tarifa de exportação estimada para uma compra entre
cidades. Na lista do mercado, a cidade da oferta, a tarifa de importação e o
total em dinheiro (produto mais importação) são exibidos para a quantidade
selecionada. A estimativa de Work Points separa o custo do vendedor e o do
comprador; tarifas e Work Points efetivos são calculados conforme as cidades e
as condições da compra no momento em que ela é concluída. Ao comprar a própria
oferta em outra cidade, sua carteira é debitada apenas pelo custo líquido das
tarifas de exportação e importação, já que o valor do produto retorna à mesma
conta. O padrão inicial das tarifas de exportação e importação é 10% para cada
produto; o prefeito ou Master pode ajustar cada alíquota entre 0% e 30% na
Assembleia.

As ofertas podem ser ordenadas pelo menor ou maior preço final por unidade,
incluindo a tarifa de importação; nas ofertas de compra, a ordenação usa o preço
máximo anunciado com impostos. Ao selecionar um produto, o painel de vendas
mostra também o preço médio ponderado das ofertas disponíveis, usando a
quantidade restante de cada oferta e incluindo os impostos de importação.

Cada parcela só é concluída se houver um depósito do comprador com capacidade
para recebê-la; o produto segue para o depósito elegível mais próximo que
comporte essa parcela. O vendedor paga em Work Points o transporte de cada
depósito de origem até seu Centro. O comprador paga o transporte entre os Centros e do próprio
Centro ao depósito de destino. Em cada trecho, a demanda normal de Work Points
da carga é multiplicada pelo número de blocos completos ou frações de 60 tiles.
Os Work Points disponíveis diariamente em cada Centro dependem dos funcionários
alocados, da jornada e da técnica média.

Produtos perecíveis continuam se deteriorando mesmo quando reservados em
ofertas. O estoque livre se perde primeiro; se não for suficiente, a quantidade
da oferta diminui automaticamente e, quando esgotada, a oferta é cancelada e as
reservas restantes são liberadas. Tarifas municipais vigentes no momento da
compra só são cobradas em transações entre cidades.

Uma construção produtora ou comercial pode ser ligada a vários armazéns e
silos concluídos do mesmo dono, dentro de 60 tiles. No painel da construção,
a lista **Armazéns e silos ligados** mostra os depósitos conectados. O dono pode
adicionar outro ao escolher **Ligar a outro armazém ou silo** e clicar nele no
mapa, ou remover individualmente um vínculo com **Desligar**. A rotina diária
considera o estoque já movimentado entre depósitos, evitando enviar ou abastecer
mais que o necessário.

O **Moinho** fica na categoria Indústrias; a **Fábrica de Pães** e a
**Fábrica de Queijo** ficam em Construções Artesanais. O Moinho (3 × 3, 30
funcionários) custa 1.500 madeiras, 300 pedras, 200 ferros e 200 aços, exige
1.500.000 Work Points e guarda até 50 farinhas. Seu dono escolhe no
painel lateral da construção concluída se o insumo será trigo, cevada ou milho;
somente a matéria-prima escolhida é recebida do armazém ligado, até 10 unidades.
Trocar a seleção descarta o
estoque restante da matéria-prima anterior. Cada unidade de grão e 300 Work
Points produz 5 farinhas. A Fábrica de Pães (3 × 3, 60 funcionários) custa 4.500
madeiras, 1.000 pedras, 500 ferros e 750 aços, exige 4.750.000 Work Points e guarda 60 farinhas e 60 pães;
cada farinha e 100 Work Points produz 1 pão. Ela guarda até 60 Ferramentas e a
demanda é 1 Ferramenta por funcionário/dia, com a penalidade por falta.
A Fábrica de Queijo (3 × 3, 100 funcionários) custa 4.500 madeiras, 1.000
pedras, 500 ferros e 750 aços, exige 3.750.000 Work Points e guarda 225 litros
de leite, 15 unidades de sal e 15 queijos; 15 litros de leite, 1 unidade de sal
e 665 Work Points produzem 1 queijo. Ela guarda até 25
Ferramentas e demanda 0,25 Ferramenta por funcionário/dia, com a penalidade
por falta. Os três edifícios recebem seus insumos pelo armazém ligado e enviam a
produção ao armazém. A **Fábrica de Chocolate** (4 × 4, 60 funcionários) custa
4.500 madeiras, 1.000 pedras, 500 ferros e 750 aços, exige 7.750.000 Work Points e guarda 4 chocolates, 1
cacau, 26 litros de leite, 2 açúcares, 20 carvões e 60 Ferramentas. A cada
6.000 Work Points, 1 cacau, 20 carvões, 2 açúcares e 26 litros de leite produzem
4 chocolates. A penalidade de ferramentas consome 1 Ferramenta por trabalhador
por dia.

As **Fazendas de Ovelha e de Algodão** ocupam 4 × 4, empregam até 10 pessoas,
custam 60 madeiras/20 pedras e exigem 130.000 Work Points. A primeira guarda
1.000 lãs; a segunda, 3.000 algodões. Ambas completam um ciclo em 12 meses e
oferecem as mesmas opções de automatização de plantio e colheita das outras
fazendas. A fazenda de ovelha produz até 1.000 lãs, com 500 Work Points diários e
50 por unidade colhida; a eficiência de plantio é 20%, 100%, 80% e 100% por
trimestre. A de algodão produz até 3.000 unidades, com 1.000 Work Points diários
e 50 por unidade colhida; sua eficiência trimestral é 40%, 80%, 100% e 60%.
Nas configurações avançadas de fazendas, **Definir equipe de colheita por data
de término** (ou de abate, na Fazenda Bovina) calcula a meta diária de Work
Points para concluir o estoque restante no primeiro dia 1º de um dos meses
selecionados. O cálculo usa as datas reais do calendário do jogo:
`teto(unidades restantes × Work Points por unidade ÷ dias até o prazo)`.
Quando o dia 1º selecionado já passou, a meta considera o próximo mês escolhido;
no próprio dia 1º, considera um dia disponível. A equipe é recalculada
diariamente, convertida conforme jornada e técnica e limitada ao máximo da
fazenda. Esse modo é exclusivo da meta manual de Work Points da colheita/abate.

A **Cava de Areia** (4 × 4, 30 funcionários) é um recurso rural que custa
60 madeiras/30 pedras, exige 240.000 Work Points, guarda 30 areias e produz
1 unidade a cada 600 Work Points. A **Usina de Aço** (5 × 5, 40 funcionários)
custa 1.000 madeiras, 600 pedras e 400 ferros, exige 20.000.000 Work Points,
guarda 1 aço e recebe até 3 ferros e 14 carvões. Cada 400 Work Points,
2 ferros e 10 carvões produzem 1 aço.

As novas indústrias ocupam 5 × 5, empregam até 40 pessoas e recebem insumos e
ferramentas do armazém ligado. O estoque máximo de Ferramentas é 10 na Fiação,
40 na Têxtil, 20 na Fábrica de Móveis, 10 na de Utilitários e 10 na de Vidros.
A **Fábrica de Fiação** custa 800 madeiras, 500 pedras, 300 ferros e 100 aços,
exige 7.000.000 Work Points e, a cada 300 Work Points, 1 algodão, 1 lã e 4
carvões produzem 2 linhas. A **Fábrica Têxtil** custa 1.000 madeiras, 600
pedras, 400 ferros e 100 aços, exige 10.000.000 Work Points e transforma 1
linha e 2 carvões em 2 roupas a cada 400 Work Points. A **Fábrica de Móveis**
tem o mesmo custo e Work Points da Têxtil; cada 400 Work Points e 1 madeira
produzem 1 móvel. A **Fábrica de Utilitários** custa 2.000 madeiras, 1.200
pedras, 800 ferros e 300 aços; cada 400 Work Points, 1 aço e 5 carvões
produzem 8 utilitários. A **Fábrica de Vidros** tem o mesmo custo e Work Points
e consome 0,5 Ferramenta por funcionário/dia;
cada 400 Work Points, 10 areias e 20 carvões produzem 8 vidros. As fábricas
enviam a produção ao armazém ligado. Os estoques máximos de produto são 8
linhas, 12 roupas, 10 móveis, 80 utilitários e 4 vidros. Os limites de insumos
são 2 algodões, 2 lãs e 4 carvões na Fiação; 2 linhas e 4 carvões na Têxtil;
2 madeiras na de Móveis; 1 aço e 5 carvões na de Utilitários; 5 areias e 4
carvões na de Vidros.

As novas fábricas industriais ocupam 5 × 5. As de tintura, tapetes e porcelana
empregam 60 pessoas, custam 1.000 madeiras, 500 pedras, 500 ferros e 500 aços e
exigem 21.000.000 Work Points. Cada lote usa 300 Work Points: 10 carvões
produzem 10 tinturas; 1 lã e 4 carvões produzem 10 tapetes; 3 areias e 4
carvões produzem 10 porcelanas. Os estoques máximos são 170 tinturas, 25 tapetes
e 25 porcelanas, e os limites de Ferramentas são 50, 75 e 60, respectivamente.
Os limites de carvão são 126, 100 e 80; os de lã e areia são 25 e 60.
A penalidade de ferramentas consome 4 por funcionário/dia. As
fábricas de azeite, tabaco, álcool e vinho empregam 30 pessoas, custam 100
madeiras, 50 pedras, 50 ferros e 50 aços e exigem 3.000.000 Work Points. Cada
lote usa 600 Work Points e 20 carvões: 6 azeitonas produzem azeite, 4 fumos
produzem tabaco, 80 canas produzem álcool e 5 uvas produzem vinho. Os estoques
máximos dos produtos são 60 azeites, 120 tabacos, 40 álcoois e 90 vinhos; os de
Ferramentas são 240, 120, 240 e 180, e os de carvão são 40, 30, 48 e 30,
respectivamente. Os limites de azeitonas, fumo, cana e uva são 24, 8, 320 e 15.

### Comércio

Na categoria **Comerciais**, a **Loja de Arroz** (2 × 2 tiles, até 1 funcionário,
estoque máximo de 5 unidades de arroz) custa 20 madeiras e 10 pedras e exige
10.000 Work Points. Cada unidade vendida requer 20 Work Points. Cada tile deve
estar coberto por uma ou mais áreas urbanas,
ao lado de uma estrada e sem sobrepor outras construções. O fluxo (prévia, obra,
demolição, painel lateral com raio de busca de 60 tiles) é o mesmo das fazendas.
As vendas usam arroz entregue pelo armazém ligado e o preço configurado pelo
dono.

As **Lojas de Batata, Milho, Cevada e Trigo** seguem os mesmos limites de
funcionários e estoque da Loja de Arroz. Cada uma custa 20 madeiras, 10 pedras
e 10.000 Work Points; vende o respectivo produto por 20 Work Points/unidade. O
**Açougue** também emprega até 1 funcionário e guarda 5 unidades; cada unidade
vendida exige 25 Work Points, e a construção tem o mesmo custo. A **Peixaria**
emprega até 2 pessoas, guarda 5 peixes e usa 40 Work Points por unidade; custa
20 madeiras, 10 pedras e 10.000 Work Points. A **Leitaria** emprega 1 pessoa,
guarda 165 litros e usa 0,6 Work Point por litro; custa 20 madeiras, 10 pedras
e 10.000 Work Points.

As lojas de **Açúcar**, **Especiarias**, **Vegetais** e **Sal** empregam até 4
pessoas e custam 120 madeiras, 40 pedras e 120.000 Work Points. Respectivamente,
guardam 7, 8, 100 e 20 unidades; cada unidade vendida requer 61, 53, 4 e 22
Work Points.

A **Padaria** (2 × 2, até 8 funcionários, estoque máximo de 10 pães) custa 200
madeiras e 50 pedras e exige 100.000 Work Points; cada unidade requer 78 Work
Points. A **Queijaria** (até 8 funcionários, 4 queijos) custa 100 madeiras e 40
pedras e exige 80.000 Work Points; cada unidade requer 246 Work Points. A
**Frutaria** (até 8 funcionários, 12 frutas) custa 120 madeiras e 40 pedras e
exige 120.000 Work Points; cada unidade requer 69 Work Points. A
**Chocolateria** (até 8 funcionários, 1 chocolate) também custa 120 madeiras e
40 pedras e exige 120.000 Work Points; cada unidade requer 1.185 Work Points.
Todas recebem estoque do armazém ligado e permitem definir o preço.

As novas **Lojas de Roupas, Móveis e Utilitários** e a **Vidraçaria** ocupam
2 × 2, empregam até 12 pessoas, guardam 5 unidades do produto vendido e custam
40 madeiras/20 pedras e 15.000 Work Points. Cada venda usa 300 Work Points.
Seus estoques são abastecidos pelo armazém ligado, e esses quatro produtos
participam da cesta básica de bens.

As lojas das cestas nobres também ocupam 2 × 2 tiles e recebem estoque do
armazém ligado:

| Lojas | Estoque | Funcionários | WP por unidade vendida | Custo de construção | Obra |
|---|---:|---:|---:|---|---:|
| Loja de Azeite, Loja de Tabaco, Bar e Loja de Vinhos | 20 | 12 | 420 | 40 madeira, pedra, ferro e aço | 260.000 |
| Tintura, Tapetes e Porcelanas | 40 | 16 | 120 | 40 madeira, pedra, ferro e aço | 260.000 |
| Casa de Artes e Joalheria | 20 | 16 | 600 | 60 madeira, pedra e ferro; 40 aço | 350.000 |
| Raridades | 10 | 30 | 2.100 | 30 madeira, pedra e ferro; 20 aço | 250.000 |

Ao terminar a construção de um comércio, o preço inicial deixa de ser sempre
C$ 10: primeiro é usada a média dos preços atuais de comércios concluídos do
mesmo tipo pertencentes ao jogador. Se ele ainda não tiver um comércio desse
tipo, usa-se a média desse tipo na cidade, considerando todos os jogadores.
Somente quando não houver nenhum comércio similar concluído na cidade o preço
inicial será C$ 10. O dono pode alterar esse preço depois no painel.

Lojas concluídas também permitem ativar **Preço dinâmico** abaixo do campo de
preço. Às **23:30 do horário do jogo**, o servidor estima o volume potencial
`Vp` para três
preços — 80%, 100% e 120% do preço atual — usando a mesma demanda potencial
mostrada em **Ver concorrência** e `Vp = min(oferta, demanda potencial)`.
Para cada amostra, calcula `Lp = Vp × (Pv − Pc)`, em que `Pc` é o custo
unitário estimado do produto em **Contábil → Produto**. Um polinômio de segundo
grau interpolado nesses pontos é maximizado dentro do intervalo amostrado; o
resultado é arredondado para centavos e aplicado antes das vendas das 00:00.
O processamento é registrado por dia do jogo para evitar repetição e pode ser
recuperado no próximo tick se o relógio avançar além das 23:30. O tooltip mostra
a previsão calculada com os dados atuais; ela pode mudar até o horário do
recálculo. É necessário haver um custo estimado para ativar a opção.
Ao lado, **Maximizar disponibilidade** escolhe o preço que minimiza a soma
`Σ (benefício associado da residência − 1)²`, avaliando cada residência
concluída no raio da loja uma vez. A opção também amostra 80%, 100% e 120% do
preço atual, interpola um polinômio de segundo grau e aplica o menor ponto
estimado às 23:30, sem precisar de custo estimado do produto. As duas opções
são mutuamente exclusivas; ativar uma desativa a outra. Seu tooltip mostra a
previsão do próximo preço.

O botão **Simular venda**, abaixo do preço, consulta o estado atual no servidor:
considera residências concluídas empregadas a até 60 tiles da loja e, para cada
residência, comércios do mesmo tipo a até 60 tiles dela. Usa preços médios
recentes da cidade, estoques, funcionários e capacidades atuais, além do preço,
salário e carga horária informados no painel; não depende do cache local.
**Simular contratação**, abaixo do salário,
consulta o servidor autenticado, que calcula a estimativa com os dados completos
da cidade sem enviar ao navegador informações privadas de outras construções.

Nas construções artesanais, comerciais, fazendas, recursos, indústrias e obras
em andamento, o dono também pode definir a **Técnica mínima necessária** para
contratar, de 10 a 90 (padrão 10). Na distribuição diária de empregos, uma
residência só concorre às vagas se a técnica de seus moradores, calculada a
partir do bem-estar, alcançar esse mínimo. A simulação de contratação respeita
o mesmo limite. Quando residência e local de trabalho pertencem ao mesmo jogador,
o benefício associado ao emprego recebe multiplicador conforme o patrimônio total
dele: 5× até C$ 1 milhão; 4× acima de C$ 1 milhão até C$ 3 milhões; 3× acima de
C$ 3 milhões até C$ 9 milhões; 2× acima de C$ 9 milhões até C$ 27 milhões; e 1,2×
acima de C$ 27 milhões. O tooltip de **Patrimônio total** em **Contábil → Resumo**
informa a faixa atual e o multiplicador. Para moradores extraordinários
concorrendo a vagas de professor, aplica-se sempre o bônus fixo de 5×, sem
acumular o bônus da faixa patrimonial, mesmo quando escola e residência têm o
mesmo dono. O painel informa a técnica média dos trabalhadores atualmente
alocados à construção; sem trabalhadores, exibe “—”.

Cada cidade também tem um pool de trabalhadores temporários: 100 pessoas, mais
10 por novo jogador com construções na cidade e patrimônio total da conta abaixo
de C$ 500.000. A Assembleia mostra quantos ainda estão disponíveis. Esses
trabalhadores podem ser contratados por qualquer construção elegível de novos
jogadores da cidade, sem limite de distância; recebem o salário normal do
empregador, mas não ocupam residências nem consomem produtos. Sua técnica e QA
são as médias ponderadas dos moradores ativos da cidade, incluindo moradores
extraordinários ativos e excluindo dependentes. A alocação diária reavalia quem
se qualifica e libera trabalhadores para o pool quando necessário. Também podem
ser contratados imediatamente em obras, respeitando a cota diária da construção.

### Pesqueiro e Peixaria

Na categoria **Construções Artesanais**, o **Pesqueiro** (2 × 2 tiles, até 4
funcionários, estoque máximo de 6 peixes e 2 Ferramentas) custa 50 madeiras e
20 pedras e exige 40.000 Work Points. Deve ficar em área urbana, ao lado de uma
estrada e com pelo menos um tile sobre a água (o resto pode ser terra). Produz
diariamente (00:00) 1 peixe a cada 100 Work Points. Consome Ferramentas: 0,5 por
funcionário/dia (valores abaixo de 1 são probabilidade). Sem Ferramentas, a
eficiência cai 30% e a penalidade sobe 10% por dia até 90%; ao suprir, ela cai 10%
por dia até zerar. Ferramentas (5 kg, 0,01 m³, sem validade) chegam por armazém
ligado.

Na categoria **Comerciais**, a **Peixaria** (2 × 2, 2 funcionários, estoque
máximo de 5 peixes) custa 20 madeiras e 10 pedras e exige 10.000 Work Points. As
vendas e o consumo das residências seguem a mesma fórmula do arroz; o consumo de
peixe aparece em "Ver consumo da casa".

### Fazenda leiteira e Leitaria

Na categoria **Fazendas**, a **Fazenda leiteira** (3 × 3 tiles, até 10
funcionários, estoque máximo de 400 litros) custa 80 madeiras e 30 pedras e
exige 40.000 Work Points. Ela produz 1 litro a cada 5 Work Points efetivos; sua
eficiência é de 40% nos meses 1–3, 100% nos meses 4–6, 80% nos meses 7–9 e
60% nos meses 10–12. O leite produzido segue para o armazém ligado.

Na categoria **Comerciais**, a **Leitaria** ocupa 2 × 2 tiles, emprega até 1
pessoa, guarda 165 litros, custa 20 madeiras e 10 pedras e exige 10.000 Work
Points para construir. Cada litro vendido requer 0,6 Work Point. Seu preço
padrão é C$ 10 e pode ser alterado pelo dono.
A loja recebe leite do armazém
ligado e vende às residências pelo mesmo cálculo de demanda e benefício usado
para os demais produtos.

As **Lojas de Açúcar, Vegetais, Sal e Especiarias** ocupam 2 × 2 tiles e seguem
os limites e custos definidos na seção Comércio. Cada loja recebe seu produto
do armazém ligado e vende por preço definido pelo dono.

O consumo diário desejável por morador das **cestas básica, intermediária,
avançada, nobre, básica de bens, intermediária de bens, avançada de bens e nobre de bens**
pode ser ajustado em [`config/demanda_basica.txt`](./config/demanda_basica.txt).
Na cesta básica: 0,03 de arroz, trigo, cevada, milho, batata, peixe e carne
vermelha; e 1 litro de leite. Na cesta intermediária: 0,039 de açúcar, 0,585 de
vegetais, 0,1096 de sal e 0,045 de especiarias. Na cesta avançada: 0,122 pão,
0,039 queijo, 0,139 frutas e 0,0081 chocolate. Na cesta básica de bens, roupas
usam 0,03, móveis 0,036, utilitários 0,18 e vidros 0,0125 por pessoa/dia. A
cesta nobre inclui 0,082 azeite, 0,187 tabaco, 0,059 álcool e 0,125 vinho. A
cesta intermediária de bens inclui 0,125 tintura, 0,02 tapete e 0,021 porcelana;
a cesta avançada de bens inclui 0,055 artes e 0,055 jóias; a cesta nobre de
bens inclui 0,092 raridades. O servidor lê o arquivo ao iniciar; reinicie o
serviço depois de alterá-lo.

Os novos produtos usam os seguintes dados para transporte e validade:

| Produto | Peso | Volume | Validade |
|---|---:|---:|---:|
| Tintura | 1 kg | 0,001 m³ | 2 anos |
| Tapete | 8 kg | 0,15 m³ | 20 anos |
| Porcelana | 5 kg | 0,02 m³ | 50 anos |
| Artes | 3 kg | 0,05 m³ | 50 anos |
| Jóias | 0,5 kg | 0,001 m³ | Permanente |
| Raridades | 2 kg | 0,01 m³ | Permanente |
| Ouro | 1 kg | 0,00006 m³ | Permanente |
| Prata | 1 kg | 0,0001 m³ | Permanente |

A deterioração diária considera somente a quantidade que já estava no estoque
antes das entradas daquele dia. A produção e os produtos recebidos por comércio
ou transferência ficam protegidos até o próximo dia; se essas entradas forem
iguais ou maiores que o estoque atual, não há perda naquele dia.

O preço médio de cada produto é ponderado pelas vendas do período definido em
`config/formulas/consumo.txt` (30 dias por padrão) ou,
na ausência de vendas, pela média dos preços anunciados na cidade. `RR` é a soma
de necessidade diária × preço médio dos produtos básicos com preço disponível;
`RR2` é a mesma soma para os produtos intermediários, `RR3` para os avançados
e `RR4` para os produtos da cesta nobre.

As compras básicas usam a fórmula existente com `RR`: `Pf = preço local ×
necessidade`, `w = (1 − Pf/RR)^4`, `q = (0,8^w − 1) × Rf`, benefício de erro
`Dᵢ × ((Rf − Pf − q)/RR)^4` quando `Rf ≥ Pf` e benefício ideal
`(Rf/RR − 0,125/RR)^4`. Para os produtos intermediários, usa-se
`w = (1 − Pf/(RR + RR2))^3` e o mesmo cálculo de `q`. O benefício de erro é
`Dᵢ × ((Rf − Pf − q)/(RR + RR2))^3` somente quando `Rf > Pf + 1` e
`Rf > RR/6 + RR2/3`; caso contrário, é zero. O benefício ideal é
`((Rf − 1/6)/(RR + RR2) − 1/180)^3`. Em ambas as cestas, o benefício associado
continua sendo `(benefício de erro / benefício ideal)^4`. Para a cesta avançada,
usa-se `w = (1 − Pf/(RR + RR2 + RB1 + RR3))^2` e o mesmo `q`; o benefício de erro é
`Dᵢ × ((Rf − Pf − q)/(RR + RR2 + RB1 + RR3))^2` quando `Rf > Pf + 4` e
`Rf > RR/6 + RR2/3 + RR3/4`, caso contrário é zero. O benefício ideal é
`((Rf − 1/6)/(RR + RR2 + RB1 + RR3) + 1/17)^2`. O benefício associado permanece
`(benefício de erro / benefício ideal)^4`. `Rf` é a renda média
por morador e `Dᵢ = √(60/(60 + distância))`. A demanda efetiva ainda depende da
distribuição de moradores entre lojas, estoque e capacidade de venda. `RB1` é
o custo diário por pessoa da própria cesta de bens, calculado por necessidade
diária × preço médio municipal para roupas, móveis, utilitários e vidro.
A cesta básica de bens usa `RR_total = RR + RR2 + RB1`,
`w = (1 − Pf/RR_total)^3` e `q = (0,8^w − 1) × Rf`. Seu benefício de erro é
zero quando `Rf ≤ RR_total/2`; acima disso, é
`Dᵢ × ((Rf − Pf − q)/RR_total)^3`. O benefício ideal é
`(Rf/RR_total − 1/(6 × RR_total) + 1/17)^3` e o associado é
`(benefício de erro / benefício ideal)^6`.
Para as cestas, `B` é cumulativo nesta ordem: básica `RR`;
intermediária `RR + RR2`; básica de bens `RR + RR2 + RB1`; avançada
`RR + RR2 + RB1 + RR3`; intermediária de bens
`RR + RR2 + RB1 + RR3 + RB2`; nobre, que soma `RR4`; avançada de bens, que
soma `RB3`; e nobre de bens, que soma `RB4`. Nessas quatro cestas de nível superior,
`w = (1 − Pf/B)^2`, `q = (0,8^w − 1) × Rf` e o benefício de erro é
`Dᵢ × ((Rf − Pf − q)/B)^2`. A cesta nobre usa benefício ideal
`(Rf/B − 3/B)^2` e expoente 4 no benefício associado. RB2 usa
`(Rf/B − 1/(6B) + 1/20)^2` e expoente 8; RB3 usa
`(Rf/B − 1/(6B) + 1/100)^2` e expoente 5; RB4 usa
`(Rf/B − 1/(6B) − 1/9)^2` e expoente 3. Se o benefício ideal for zero,
o benefício associado é zero.
As necessidades e os parâmetros dessas fórmulas, inclusive as eficiências
usadas no benefício do trabalho e os Work Points por distância, estão nos
arquivos de configuração indicados acima. O transporte usa
`quantidade × (Work Points por m³ × volume + Work Points por kg × peso)` e um
raio configurável para ligações e transferências.

### Recursos e Ferramentaria

Na categoria **Recursos** (área rural, ao lado de estrada):

| Construção | Tam. | Func. | Estoque máx. | Custo | Work Points | Produção diária |
|---|---|---|---|---|---|---|
| Madeireira | 2 × 2 | 10 | 30 madeiras, 5 Ferramentas | 110 madeira, 40 pedra | 70.000 | 1 madeira / 1000 WP |
| Pedreira | 2 × 2 | 10 | 10 pedras, 5 Ferramentas | 60 madeira, 20 pedra | 120.000 | 1 pedra / 3000 WP |
| Mina de Ferro | 3 × 3 | 10 | 5 ferro, 5 Ferramentas | 60 madeira, 20 pedra | 120.000 | 1 ferro / 3000 WP |
| Mina de Ouro | 3 × 3 | 90 | 1 ouro, 180 Ferramentas, 40 carvões | 300 madeira, 300 pedra, 100 aço | 2.900.000 | 1 ouro / 9000 WP + 40 carvões |
| Mina de Prata | 3 × 3 | 90 | 2 pratas, 180 Ferramentas, 40 carvões | 300 madeira, 300 pedra, 100 aço | 2.900.000 | 2 pratas / 9000 WP + 40 carvões |
| Coleta de Sal | 2 × 2 | 40 | 40 sal, 20 Ferramentas | 1.500 madeira, 300 pedra, 200 ferro | 500.000 | 1 sal / 100 WP efetivos; fração é chance diária |

Abaixo do mínimo de WP, a fração vira probabilidade de produzir 1 unidade. A
demanda de Ferramentas é 0,5 por funcionário/dia (0,15 na Mina) com a mesma
penalidade do Pesqueiro, que reduz os WP efetivos. A Coleta de Sal deve ficar ao
lado de uma estrada e de um tile de água; ela ocupa somente terra. Como o mapa
ainda não diferencia rios de outros tiles aquáticos, qualquer água adjacente é
aceita. As minas de ouro e prata consomem 2 Ferramentas por funcionário/dia; o
limite de 40 carvões em cada mina permite manter ao menos uma receita completa.

Na categoria **Artesanais** (área urbana, ao lado de estrada), a **Ferramentaria**
(2 × 2, 5 funcionários, estoque máx. 50 Ferramentas, 15 carvões e 3 ferro)
custa 300 madeiras e 120 pedras e exige 140.000 Work Points. Cada 1.000 WP,
1 ferro e 5 carvões produzem 100 Ferramentas. Com menos de 1.000 WP, a produção
é proporcional (por exemplo, 500 WP produzem 50 Ferramentas); o consumo
fracionário de ferro e carvão é arredondado probabilisticamente de forma
independente. Carvão e ferro chegam pelo armazém ligado.

Na mesma categoria **Artesanais**, a **Casa de Engenho** (3 × 3, até 30
funcionários) custa 1.000 madeiras, 600 pedras e 400 ferros e exige 1.000.000
Work Points. Armazena até 20 unidades de açúcar, 30 de cana, 10 de carvão e 3
Ferramentas. Cada lote de 600 Work Points efetivos, 2 carvões e 6 canas produz
4 açúcares. A demanda de Ferramentas é 0,05 por funcionário/dia, com a mesma
penalidade de eficiência do
Pesqueiro. Cana, carvão e Ferramentas são recebidos pelo armazém ligado; a cana
armazenada na construção também está sujeita à validade de 3 dias.

A **Carvoaria** (3 × 3, até 4 funcionários) custa 300 madeiras e 120 pedras e
exige 90.000 Work Points. Armazena até 10 carvões, 2 Ferramentas e 30 madeiras
(limite de madeira adotado como nas outras oficinas). Cada 200 Work Points
efetivos e 1 madeira produzem 5 carvões. Ferramentas e madeira são recebidas
pelo armazém ligado; a demanda de Ferramentas é 0,5 por funcionário/dia e
segue a penalidade do Pesqueiro. O carvão pesa 5 kg, ocupa 0,015 m³ e tem
validade infinita.

As novas oficinas artesanais ocupam 2 × 2 tiles e empregam até 7 pessoas. A
**Oficina do Artista** custa 200 madeiras e 100 de cada um dos demais materiais
(pedra, ferro e aço), exige 4.200.000 Work Points e guarda 100 artes, 50 tinturas,
25 madeiras e 85 Ferramentas; cada 1.000 Work Points, 2 tinturas e 1 madeira
produzem 4 artes. A **Oficina do Joalheiro** custa 1.000 madeiras, 500 pedras,
500 ferros e 500 aços, exige 21.000.000 Work Points e guarda 100 jóias, 2 ouros,
3 pratas e 70 Ferramentas; cada 1.000 Work Points, 1 ouro e 2 pratas produzem
60 jóias. A **Oficina do Artesão** custa 200 madeiras e 100 de cada pedra, ferro
e aço, exige 4.200.000 Work Points e guarda 100 raridades, 50 utilitários, 200
carvões e 50 Ferramentas; cada 1.000 Work Points, 1 utilitário e 4 carvões
produzem 2 raridades. As três oficinas exigem 10 Ferramentas por funcionário/dia.

### Fazendas

Na categoria **Fazendas**, as fazendas de arroz, batata, trigo, cevada e milho
têm 4 × 4 tiles, até 30 funcionários, estoque máximo de 300 unidades, custo de
60 madeiras e 20 pedras e exigem 60.000 Work Points. A Fazenda Bovina também
ocupa 4 × 4 e emprega até 30; custa 50 madeiras e 20 pedras e exige 40.000 Work
Points. Cada tile deve
estar coberto por uma ou mais áreas rurais, sem sobrepor estradas ou construções,
e ao lado de uma estrada. Toda obra e fazenda concluída têm um raio de 60 tiles
para procurar trabalhadores (exibido no painel; veja "Empregos e salários"),
limitado à própria cidade. O
funcionamento é o mesmo das residências (prévia, obra, demolição e painel
lateral), mas sem moradores nem aluguel.

| Fazenda | Produto | Eficiência pelo mês de plantio (1–3 / 4–6 / 7–9 / 10–12) | Crescimento | Work Points por dia / por unidade colhida | Rendimento máximo |
|---|---|---|---:|---:|---:|
| Arroz | Arroz | 100 % / 60 % / 40 % / 20 % | 6 meses | 1.000 / 20 | 1.500 |
| Batata | Batata | 50 % / 100 % / 20 % / 80 % | 6 meses | 1.000 / 20 | 1.500 |
| Trigo | Trigo | 40 % / 50 % / 60 % / 100 % | 6 meses | 1.000 / 20 | 1.500 |
| Cevada | Cevada | 30 % / 70 % / 100 % / 60 % | 6 meses | 1.000 / 20 | 1.500 |
| Milho | Milho | 80 % / 100 % / 10 % / 10 % | 6 meses | 1.000 / 20 | 1.500 |
| Bovina | Carne vermelha | 40 % / 100 % / 80 % / 60 % | 24 meses | 500 / 40 | 4.000 |
| Cana | Cana | 90 % / 80 % / 100 % / 90 % | 6 meses | 200 / 25 | 2.000 |
| Especiarias | Especiarias | 100 % / 60 % / 60 % / 60 % | 6 meses | 4.000 / 80 | 3.200 |
| Vegetais | Vegetais | 20 % / 40 % / 100 % / 80 % | 2 meses | 4.500 / 4 | 15.000 |
| Frutas | Fruta | 100 % / 80 % / 60 % / 40 % | 12 meses | 5.000 / 20 | 8.000 |
| Cacau | Cacau | 100 % / 90 % / 70 % / 50 % | 12 meses | 2.000 / 62 | 400 |
| Oliveira | Azeitona | 40 % / 30 % / 40 % / 100 % | 8 meses | 5.000 / 12,5 | 1.500 |
| Fumo | Fumo | 80 % / 60 % / 100 % / 80 % | 6 meses | 5.000 / 50 | 800 |
| Uva | Uva | 50 % / 60 % / 80 % / 100 % | 4 meses | 10.000 / 42 | 600 |

As fazendas de Oliveira e Fumo empregam até 50 pessoas; a de Uva, até 100.
Cada uma ocupa 4 × 4, custa 2.000 madeiras e 1.000 pedras e exige 1.200.000
Work Points. Seus estoques máximos correspondem ao rendimento máximo exibido
na tabela.

O mês em que o plantio começa define a eficiência sazonal do ciclo. A média diária
de `min(1, Work Points / requisito diário)` durante o crescimento também reduz
proporcionalmente o rendimento. O botão do painel inicia ou reinicia o ciclo;
durante a colheita (ou corte, na fazenda bovina), cada unidade exige os Work
Points indicados e a produção é limitada ao estoque livre. A carne vermelha tem
validade de 30 dias. A Fazenda de Cana e a Fazenda de Especiarias ocupam 3 × 3
e empregam até 10 e 50 funcionários, respectivamente. Cana custa 60 madeiras e
20 pedras, com 55.000 Work Points; especiarias custa 700 madeiras e 200 pedras,
com 800.000 Work Points. Seus estoques máximos são 2.000 canas e 3.200
especiarias; o excedente da colheita aguarda no campo até haver espaço livre.
A Fazenda de Vegetais também ocupa 3 × 3, emprega até 50 funcionários, custa
600 madeiras e 200 pedras, exige 400.000 Work Points e guarda até 15.000 vegetais.
A Fazenda de Frutas ocupa 4 × 4, custa 1.000 madeiras, 600 pedras e 400 ferros,
e exige 1.000.000 Work Points; a Fazenda de Cacau também ocupa 4 × 4, custa
700 madeiras e 200 pedras e exige 700.000 Work Points.
Nas fazendas com ciclo de cultivo ou criação, **Configurações avançadas** permite
automatizar o replantio: selecione os meses permitidos e defina, separadamente
para crescimento/criação e colheita/abate, um número fixo de funcionários ou
uma meta diária de Work Points. A meta é convertida em funcionários com a
produtividade atual e limitada ao máximo da fazenda. A automação não interrompe um
ciclo ativo; quando a fazenda ficar livre, ela aguarda um dos meses selecionados
para iniciar outro. Na Fazenda Bovina, os meses selecionados controlam o início
de um novo ciclo de criação, com trabalhadores configurados separadamente para
criação e abate. É possível desativá-la no mesmo painel. Sem automação, o
proprietário continua iniciando os ciclos manualmente.

### Empregos e salários

Em obras, fazendas, comércios e indústrias o dono define a quantidade de
**funcionários desejados** ou ativa **por Work Points**, informando a meta
diária. O número necessário é arredondado para cima com base nos Work Points
diários por pessoa (`12,5 × horas × saúde/100 × técnica/10 × fator de
descanso`) e não ultrapassa o limite da construção. Sem funcionários na
construção, a técnica usada vem do bem-estar médio ponderado pelos moradores
da cidade; se a cidade não tiver moradores, a técnica é 10.
As obras pagam os salários em quatro parcelas iguais ao longo do dia, nos
checkpoints das 00:00, 06:00, 12:00 e 18:00; a última parcela ajusta eventuais
centavos de arredondamento para preservar o total diário. A folha de prédios
concluídos continua sendo processada uma vez por dia.

Nas construções artesanais e industriais concluídas, **Máximo de Work Points**
ajusta diariamente a meta para consumir os insumos locais disponíveis, limitada
pelas matérias-primas que permitem produzir os lotes e pelo espaço livre no
estoque de saída; sem insumos suficientes para um lote ou com o estoque cheio,
a meta passa a zero. Recursos com produção probabilística usam o espaço de saída
para estimar a meta. Nos armazéns e silos, a meta diária usa o maior valor entre
a demanda de transporte do dia mais recente registrado nos últimos 30 dias e a
média diária desse período, com margem de 10%, arredondamento para cima e mínimo
de 100 Work Points. Se o armazém ou silo tiver gerado mais Work Points que a
meta anterior e tiver consumido de 95% a 100% do total gerado, a meta sobe para
110% da geração do dia. As configurações manuais ficam preservadas para quando a
opção for desativada. Para produtoras, a opção também pode ser alterada em
**Contábil**.

O **salário ofertado** pode ser fixo (C$ por dia de trabalho) ou definido como
uma taxa em C$ por ponto de técnica. No segundo modo, o salário diário acompanha
a técnica média dos empregados da construção; sem empregados, usa técnica 10.
O cálculo respeita o salário mínimo municipal. A carga horária permanece
configurável (4 a 14 h). Essas opções também podem ser editadas em **Contábil**.
Nas fazendas automatizadas, as metas de Work Points são configuradas à parte
para crescimento/criação e colheita/abate.

Uma obra nova começa oferecendo 10 vagas, com salário igual à média salarial
municipal dos empregados alocados (ou ao salário mínimo municipal se ainda não
houver empregados) e jornada de 8 horas. Ao concluir uma loja, ela passa a
oferecer o máximo de vagas do catálogo, com o salário médio atual da cidade. O
preço inicial do produto usa a média anunciada por lojas do mesmo produto num
raio de 60 tiles; se não houver concorrentes próximos, usa a média municipal
e, se a cidade também não tiver preço, o padrão do catálogo.

Durante a obra é possível definir até 100 funcionários, independentemente do
limite final do edifício; ao concluir, o número desejado e os empregados são
reduzidos ao máximo definitivo da construção (por exemplo, 1 na Leitaria). Em
construções concluídas vale o limite do catálogo. Todo dia às 12:00 (horário do mundo), cada
residência considera ofertas com vagas a até 60 tiles na mesma cidade. O benefício de
cada oferta é `vagas × bônus × F_H² × (salário diário ÷ horas) × fator_distância`, com
`F_H = 1 − 0,5·(|H−8|/6)²` e `fator_distância = 60 / (60 + d)`, onde `d` é a
distância entre os centros da residência e do trabalho. O bônus depende das
vagas abertas: ×5 (1–4), ×3 (5–10), ×2 (11–20), ×1 (21–40), ×0,9 (41–100),
×0,8 (101–300) e ×0,7 (mais de 300). Os moradores são
repartidos entre os postos proporcionalmente a esses benefícios. O arredondamento
inteiro pelo método dos maiores restos mantém a soma igual ao número de moradores
que podem ser contratados; se uma oferta atingir suas vagas, o excedente é
redistribuído entre as demais. As vagas restantes são atualizadas antes de
processar a próxima residência. A ordem das residências é pelo apreço interno,
do maior para o menor; em caso de empate, desempata-se pelo bem-estar,
também do maior para o menor, e depois pelo ID crescente. O apreço interno segue
a regra dos apreços residenciais e é
recalculado antes da alocação, considerando a média salarial da cidade ponderada
pelos moradores e a média regional de residências concluídas em até 10 tiles,
inclusive residências desocupadas. A prévia de contratação usa a mesma ordem.
Às 00:00 o dono paga o
salário de cada funcionário (o dinheiro some e o caixa pode ficar negativo). Também
às 00:00 cada funcionário gera
`12,5 × horas × saúde/100 × técnica média/10 × fator de descanso` Work Points
(fator 1,2 com 4 h, 1 com 8 h, 0,8 com 14 h). A técnica média da construção é
ponderada pela quantidade de trabalhadores de cada residência; técnica 10
preserva o rendimento-base. Com 8 horas, saúde 100 e técnica 11,81, cada
funcionário gera 118,1 WP (10 funcionários geram 1.181 WP). Saúde permanece
fixa em 100. A fórmula é usada por obras, vendas, produção, fazendas e transporte.

Nas lojas de arroz, batata, milho, cevada, trigo, peixe, leite, açúcar, vegetais,
sal, especiarias e no Açougue, o dono define o preço (a partir de C$ 0,01, com
até duas casas decimais). Às 00:00, a capacidade de venda considera os Work
Points gerados pelos funcionários no dia: arroz/batata/milho/cevada/trigo usam
20 WP/unidade; peixe, 40; carne vermelha, 25; açúcar, 61; especiarias, 53;
vegetais, 4; sal, 22; e leite, 0,6 WP/litro. Padaria, Queijaria, Frutaria e
Chocolateria usam, respectivamente, 78, 246, 69 e 1.185 WP por unidade. Para cada
produto, cada residência considera apenas lojas do produto na mesma cidade e em
até 60 tiles; somente moradores empregados entram na demanda e na divisão entre
as lojas. O custo de
referência `RR` é o custo diário por pessoa
da cesta básica e `RR2`, o da cesta intermediária. Ambos usam preços médios
ponderados pelas unidades vendidas nos últimos 30 dias. Produtos sem vendas no
período usam a média dos preços atuais anunciados na cidade; produtos sem loja
na cidade são omitidos do custo da cesta correspondente.

Para cada residência e loja, `Pf` é o preço local multiplicado pela necessidade
diária por pessoa empregada, e `Rf` é a renda média dos trabalhadores da
residência. As fórmulas de benefício
e a distinção entre produtos básicos e intermediários estão descritas acima.
`Dᵢ = √(60 / (60 + dᵢ))`, onde `dᵢ` é a distância entre a residência e a loja.
Para cada produto, as residências são processadas por bem-estar decrescente;
em caso de empate, a ordem é por ID crescente. Como estoque e capacidade são
consumidos durante o processamento, uma residência prioritária pode receber
estoque que já não estará disponível para as seguintes. Os moradores empregados
são divididos entre as lojas elegíveis da mesma cidade e em até 60 tiles,
proporcionalmente ao benefício associado. O
arredondamento pelo método dos maiores restos mantém o número de consumidores
inteiro e igual à população empregada da residência quando existe benefício
positivo. Se o custo de
referência da cesta aplicável (`RR` ou `RR + RR2`) for zero, ou todas as lojas
tiverem benefício zero, não há compra. A quantidade desejada em cada loja é
trabalhadores alocados × necessidade diária por pessoa × benefício associado e pode
superar a necessidade diária. Frações de unidade são arredondadas
aleatoriamente, preservando a quantidade esperada ao longo do tempo. Estoque e
capacidade limitam as vendas; trabalhadores alocados a uma loja sem unidades
disponíveis não são realocados para outra. O dono recebe o valor das vendas;
moradores não são cobrados.

### Bem-estar residencial

Cada residência concluída tem um bem-estar calculado pela média móvel dos
últimos 30 dias do jogo. Para cada produto, a satisfação é a quantidade
consumida dividida pela necessidade diária multiplicada pelos dias-consumidor
registrados; cada produto conta no máximo como 100% suprido pelo consumo-base.
O excedente de um item já suprido pode complementar itens faltantes da mesma
cesta. Para cada pontuação máxima do item doador, é necessário consumir mais
duas vezes seu consumo-base; os pontos disponíveis são distribuídos
proporcionalmente aos pontos faltantes e não ultrapassam o máximo da cesta.
Por exemplo, com consumo-base de 0,03, 0,09 de arroz fornece 12,5 pontos pelo
próprio arroz e pode cobrir mais 12,5 pontos de outro item faltante.
Os pesos são 12,5 pontos para cada produto básico, 6,25 para cada produto
intermediário e para cada bem básico, e 3 para cada produto avançado e da cesta
nobre. Os bens intermediários valem 5 pontos cada, os bens avançados 4 e os
bens nobres 3, totalizando até 200 pontos. O painel da residência mostra o
bem-estar e a técnica média dos trabalhadores: 10 × (1 + Bn/100) até Bn 100; 10 ×
(2 + (Bn−100)/25) até 125; 10 × (3 + (Bn−125)/25) até 150; 10 ×
(4 + (Bn−150)/12) até 162; 10 × (5 + (Bn−162)/15) até 177; 10 ×
(6 + (Bn−177)/12) até 189; 10 × (7 + (Bn−189)/8) até 197; e 10 ×
(8 + (Bn−197)/3) até 200. A técnica máxima é 90.

A loja vende somente o estoque que tiver (começa em 0; pode ser abastecida por
um armazém ligado). O histórico do comércio mostra os valores financeiros
diários e as unidades perdidas por validade; ele não exibe nem armazena mais o
detalhamento dos cálculos da demanda.
O painel também mostra funcionários atuais,
desejados e vagas; nas residências, as pessoas empregadas. Nos painéis de
construções produtivas, uma descrição antes
dos dados de funcionários resume os Work Points e os insumos usados por unidade
ou lote; lojas mostram a capacidade de venda e armazéns, o custo de transporte.
O dono pode usar **Desativar construção** no painel de qualquer construção
concluída ou em obra. Construções desativadas não contratam funcionários, não
recebem matéria-prima nem trabalham automaticamente e residências desativadas
não recebem novos moradores. O botão muda para **Ativar construção** e restaura
o funcionamento normal.

**Armazéns e logística:** no painel de uma construção concluída sua que aceite
armazém, use **Ligar a um armazém** e clique em um armazém seu, concluído, a até
60 tiles (ou **Desligar**). Às 00:00 a produção das construções ligadas vai para
o armazém até o **Estoque Máximo Desejável** e os 50 m³; compras entre
armazéns também respeitam esse máximo. O armazém abastece comércios e insumos
das construções ligadas sem depender de a ordem do produto ser Compra ou Venda,
preservando o **Estoque Mínimo Desejável**. Se o produto
disponível acima do mínimo não bastar para atender todos, as unidades são
repartidas proporcionalmente ao que falta em cada construção. O transporte
custa Work Points do armazém:
`100 × m³ + 0,125 × kg`; os pontos vêm dos funcionários do armazém e limites de
espaço ou Work Points podem impedir parte do transporte.
Em **Produtos e estoque**, o dono pode ativar **Coletor ativo** para recolher
estoque de produção principal de suas construções concluídas dentro do mesmo
raio, inclusive as não ligadas; silos continuam limitados aos produtos que podem
armazenar. Em armazéns e silos, **Fornecedor ativo** abastece construções suas com
demanda de produto ou insumos dentro do raio, também sem exigir vínculo. Essas
duas opções começam desativadas e são processadas diariamente somente depois de
todos os vínculos normais: primeiro os coletores e depois os fornecedores. Assim,
usam apenas os Work Points e estoques que sobrarem, respeitando capacidade e
espaço; em cada fase, os silos são processados antes dos armazéns. Ao abastecer,
o depósito preserva o estoque mínimo configurado.
**Equalização dos armazéns/silos**, também desativada inicialmente, redistribui
cada produto somente entre depósitos próprios do mesmo tipo a até 60 tiles:
armazéns com armazéns e silos com silos, buscando saldos iguais. A equalização
entre Galpões é separada. Antes do balanceamento normal, depósitos ativos enviam
o estoque acima do próprio máximo desejável a destinos abaixo do máximo desejável e com
espaço físico. Os vizinhos não precisam ativar essa opção. O transporte acontece
depois das demais rotinas, na etapa diária de transporte às 00:00. Respeita o
mínimo da origem e os limites desejáveis e físicos do destino (`MAX` usa o espaço
físico). O armazém que envia paga o transporte com seus Work Points restantes.
A atividade aparece no **Histórico do armazém**. Se a origem estiver desativada,
um depósito ativo com equalização pode retirar todo o estoque dela, inclusive
abaixo do mínimo; quem recebe paga esse transporte.
O painel do armazém mostra o estoque real e o espaço ocupado. A barra superior
mostra Madeira, Pedra, Ferro e Aço dos armazéns próprios a até 60 tiles do centro
da câmera; os totais são atualizados ao explorar outra área e periodicamente.

**Transferência manual:** no painel **Produtos e estoque** de um armazém seu,
clique em **Transferir** na linha do produto, selecione outra construção sua
concluída a até 60 tiles e informe a quantidade. A transferência usa os Work
Points diários ainda disponíveis no armazém e preserva o **Estoque Mínimo
Desejável** da origem. O destino precisa armazenar aquele produto; o limite da
quantidade considera sua capacidade própria ou, para outro armazém, o **Estoque
Máximo Desejável** e o espaço livre em m³. Madeira e Ferramentas, por exemplo,
podem ser enviadas diretamente aos estoques de insumos de construções que as
utilizam. Se ocorrer uma falha técnica, a mensagem informa a etapa e um código
de diagnóstico; envie esse código ao administrador para localizar o erro
correspondente nos logs do servidor.

**Influência:** o botão **Ver influência** no painel de qualquer construção
desenha no mapa o raio de 60 tiles dela.

**Comércio entre armazéns:** às 03:00 e 15:00 os armazéns com produtos em modo
**Compra** procuram, em até 60 tiles, armazéns de outros jogadores com o produto
em modo **Venda**. O vendedor oferece apenas o estoque acima do seu **Estoque
Mínimo Desejável**; o comprador aceita até o **Estoque Máximo Desejável** (ou
até a capacidade natural em m³ quando estiver em **MAX**). O comprador só compra
se o valor do vendedor for menor que seu limite. As ofertas mais baratas vêm
primeiro. O comprador gasta Work Points de transporte (cada rodada usa metade
dos pontos diários). O dono também pode usar **Procurar fornecedores** no
painel para executar uma tentativa imediata com as mesmas regras e limites.
O estoque dos Galpões vinculados também pode ser vendido por esse armazém; para
essa venda, só se verifica se o comprador está a até 60 tiles do armazém, sem
somar a distância do Galpão.
Armazéns da prefeitura não negociam com armazéns pessoais do prefeito atual
daquela cidade; a restrição vale nas duas direções, inclusive na busca manual.

**Demanda do armazém:** o painel do armazém mostra a demanda de Work Points do
último dia, a média do último mês (30 dias de jogo) e a previsão de pontos que
os funcionários atuais gerarão no próximo dia, para decidir se é preciso contratar.

**Fazendas agrícolas:** o dono inicia ou reinicia manualmente o ciclo no painel
da fazenda concluída; a automação segue a configuração avançada descrita acima.
O crescimento dura 6 meses (2 meses para vegetais), exceto a fazenda
bovina, que leva 24 meses até o corte. A eficiência sazonal, o requisito de Work Points diários e o
custo de colheita/corte são mostrados no painel e detalhados na tabela acima.
O rendimento é ajustado pela média de `min(1, Work Points / requisito diário)`
durante o crescimento. Na colheita ou corte, cada unidade consome os Work Points
indicados, limitada ao estoque livre (300; ligar a um armazém libera espaço).
Durante a colheita, a fazenda não inicia outro ciclo; a automação espera a
colheita terminar e um mês selecionado para replantar.
A **Fazenda de Frutas** e a **Fazenda de Cacau** ocupam 4 × 4 tiles, empregam
até 50 funcionários e levam 12 meses para crescer. A Fazenda de Frutas custa
360 madeiras, 240 pedras e 120 ferros e exige 960.000 Work Points. A Fazenda de
Cacau custa 180 madeiras, 120 pedras e 60 ferros e exige 480.000 Work Points.
A Fazenda de Frutas exige
5.000 Work Points/dia, colhe até 1.000 unidades a 20 Work Points por unidade
e tem eficiência sazonal de 100%, 80%, 60% e 40%. A Fazenda de Cacau exige
2.000 Work Points/dia, colhe até 400 unidades a 62 Work Points por unidade
e tem eficiência sazonal de 100%, 90%, 70% e 50%. Ambas armazenam a colheita
no próprio estoque e transferem o excedente para o armazém ligado.

**Consumo:** em residências concluídas, **Ver consumo da casa** mostra por
pessoa a quantidade consumida e, entre parênteses, a quantidade desejada de
todos os produtos das cestas básica (arroz, trigo, cevada, milho, batata, peixe,
carne vermelha e leite), intermediária (açúcar, vegetais, sal e especiarias),
avançada (pão, queijo, frutas e chocolate), nobre (azeite, tabaco, álcool e
vinho), básica de bens (roupas, móveis, utilitários e vidro), intermediária de
bens (tinturas, tapetes e porcelana), avançada de bens (artes e jóias) e nobre
de bens (raridades). A cesta nobre aparece antes da cesta básica de bens no
painel. Cada linha de cesta mostra também o custo por pessoa no último dia e a
média diária do custo nos últimos 30 dias, somando, para cada produto, a
quantidade consumida multiplicada pelo preço médio do respectivo período. Na
coluna **Preço médio (mês)** da linha da cesta aparece também o valor de
referência usado pelo comércio para calcular a demanda: a soma da demanda-base
diária de cada produto multiplicada por seu preço médio municipal. Esse cálculo
segue a mesma composição e as mesmas estimativas para itens sem preço explicadas
no **Histórico do comércio**. O consumo é mostrado no
último dia e a média diária por pessoa nos últimos 30 dias, além do preço médio
pago no dia e no mês. Em **Ver consumo da casa**, passe o mouse sobre o ícone de
um produto para consultar quantos pontos ele contribui atualmente para o
bem-estar da residência, calculados pelos últimos 30 dias, e os itens da mesma
cesta que ajuda a suprir com seu excedente. Como regra especial, o excedente de
pão também pode suprir arroz, trigo, cevada, milho e batata, e o excedente de
queijo pode suprir leite: cada 100% adicional da demanda-base substitui até
100% do bem-estar de um desses itens, respeitando o limite do item. A pontuação
do ícone doador inclui sua contribuição própria e a parcela destinada aos outros
itens; os produtos
beneficiados continuam exibindo a contribuição própria. Para casas de outros
jogadores, o botão aparece no resumo público e os dados só são pedidos ao
servidor depois do clique, limitados à casa selecionada; o proprietário continua
usando o painel completo. No painel da cidade, **Consumo** mostra esses mesmos
dados agregados, ponderando as médias
pelo número de consumidores de cada residência. A quantidade desejada é
repartida entre lojas que vendem o produto conforme o peso `A_i × O_i`, em que
`A_i` é o benefício associado e `O_i` é a oferta efetiva disponível (o mínimo
entre estoque e capacidade de venda restantes). Lojas sem oferta efetiva não
recebem participação; se todas estiverem sem oferta, nenhuma participa. A
necessidade atendida em cada loja continua sendo
multiplicada por seu benefício; a demanda efetiva por pessoa é
`necessidade básica × Σ(((A_i × O_i) / Σ(A × O)) × A_i)`. Com ofertas iguais,
benefícios 2, 1 e 0,5 produzem `necessidade básica × 1,5`. A meta operacional
de cada loja também considera a alocação inteira de moradores e pode diferir
ligeiramente por arredondamento. Quando os dados históricos de desejo ainda
não existem, o valor aparece como indisponível.

Use **Produtos** na barra inferior para consultar os 35 produtos especificados,
com seus ícones, unidade de medida, peso, espaço ocupado e validade padrão.
Validades informadas em anos são convertidas para dias considerando 365 dias
por ano; produtos sem deterioração aparecem com validade infinita. Peixe tem
validade de 3 dias, carne vermelha de 30 dias; farinha pesa 5 kg, ocupa
0,01 m³ e dura 2 anos, e queijo dura 3 anos. A validade também é usada para
calcular a perda diária dos estoques às 18:00, conforme descrito em **Validade e
espaço de armazenamento**. Produtos cujos atributos ainda não foram definidos
não aparecem.

## Sobre o jogo

O mapa parte do projeto procedural
`tilescape_projeto_completo_4000x4000_seed583921`. Suas dimensões
(4.000 × 4.000), semente `583921`, escala de ruído, nível do mar e biomas foram
mantidos. O renderizador PixiJS adapta o detalhe ao nível de zoom. Arraste para
explorar, use a roda do mouse para aproximar e as setas do teclado (esquerda,
direita, cima e baixo) para mover o mapa; clique em um tile para consultar
suas coordenadas e bioma.

As regras de construções, produção, estoques, trabalho e compra regional estão
em `RegrasGerais.odt` na pasta do projeto. Esta primeira etapa estabelece o mapa
e a infraestrutura persistente em tempo real, com a assembleia municipal como
primeira estrutura fundamental e estradas de terra como primeira infraestrutura
urbana. As construções e transações habilitadas são descritas nas seções acima.

## Comandos do Master

A conta Master vê o botão **Master** na barra superior. O painel permite mudar a velocidade do mundo (1:15, 1:30, 1:60 ou 1:240; dias mais rápidos aceleram folha, Work Points e vendas), adicionar C$ à própria conta (de C$ 0,01 a C$ 1.000.000.000 por vez) e ver os jogadores online conectados. O botão **Resetar servidor**, também na barra superior, pede confirmação e apaga o progresso de jogo de todos: cidades, estradas, construções e históricos. O relógio volta ao início do mundo, todos os saldos passam a C$ 75.000 e as contas/perfis de login são mantidos.

Jogadores que não são Master têm o botão **Resetar conta** na barra superior. Após confirmar, somente os dados de jogo daquela conta — construções, estradas, históricos e progresso — são apagados, e o saldo volta ao inicial, **C$ 25.000**. O tutorial também recomeça do primeiro passo. A conta e o perfil de login permanecem. A operação não pode ser desfeita.

## Histórico de produção

Fazendas, recursos, construções artesanais e residências produtivas concluídas — Chácara, Casa Rural, Carvoaria Rural e Ferramentaria Rural — têm o botão **Histórico de produção**, com os últimos 30 dias: Work Points gerados, unidades produzidas, unidades enviadas ao armazém e eficiência (penalidade de Ferramentas ou, nas fazendas, a relação entre os Work Points do dia e os 1.000 necessários).

## Histórico do comércio

O dono de qualquer loja de alimentos concluída — arroz, batata, milho, cevada,
trigo, peixe, leite ou Açougue — pode abrir **Histórico do comércio** para
consultar os últimos 30 dias por dia: gasto com funcionários, gasto com produtos
efetivamente pagos, unidades vendidas e perdidas por validade, preço unitário de
venda, receita e lucro/prejuízo. O abastecimento pelo armazém ligado do mesmo
dono é uma transferência interna sem cobrança e aparece com gasto de produto C$ 0.
As perdas por validade são registradas a partir desta atualização; dias anteriores
não podem ser reconstruídos.

## Contábil

O botão **Contábil** na barra inferior tem uma aba **Resumo** e sete abas
detalhadas. O resumo permite consultar a semana atual ou qualquer uma das quatro
semanas anteriores. O lucro/prejuízo inclui receitas das lojas, aluguéis e
vendas de armazéns, menos compras de armazéns, despesas de produtos e salários.
O **Resumo** também exibe o total global de imigrantes pessoais efetivamente
recebidos pelo jogador, de uma cota máxima de 100.
Todas as guias têm o filtro **Filtrar por cidade**; **Geral (todas as cidades)**
mantém a visão completa do jogador, e selecionar uma cidade restringe os dados
e totais daquela guia a ela.
Também mostra o número atual de funcionários empregados e os valores estimados
da empresa e do estoque. A empresa é avaliada pelos custos unitários estimados
dos materiais de cada construção na aba **Produto**, com fallback para preços
médios de venda anunciados nos armazéns. O estoque usa os custos unitários
estimados na aba **Produto**, com o mesmo fallback para preços anunciados, e
inclui armazéns, produtos principais e insumos das construções. Produtos sem
custo estimado nem preço anunciado contribuem com valor zero. Essa valoração
também integra o patrimônio por cidade, usado no rateio dos impostos entre
cidades e nos percentuais patrimoniais de elegibilidade eleitoral. Ela não
compõe a base do imposto sobre capital, que incide apenas sobre o saldo
monetário na carteira do jogador.
O resumo também mantém o patrimônio total e o detalhamento por cidade:
construções, estoques, parcela da carteira, percentual do total e quantidade
de tiles próprios (footprints de construções e estradas). A carteira global é
rateada pelas cidades conforme o patrimônio local positivo; se nenhuma cidade
tiver patrimônio positivo avaliado, usa-se a proporção de tiles.
Passe o cursor sobre **Patrimônio total** para consultar a faixa patrimonial
aplicada ao multiplicador de benefício por emprego entre residências e locais de
trabalho do mesmo jogador.
Os impostos são cobrados no início de cada ano do jogo. O imposto sobre capital
é progressivo sobre o saldo positivo em dinheiro na carteira do jogador, com
isenção até C$ 1 milhão e alíquotas marginais de 0,5%, 0,8%, 1,2%, 2%, 3% e 5%.
O imposto territorial aplica valores progressivos por tile;
nas faixas acima de 16.000 tiles, também há imposto sobre o lucro líquido do
ano completo anterior, com alíquota definida pela maior faixa territorial
alcançada. O valor devido é rateado entre as cidades conforme o patrimônio
local, debitado da carteira e creditado à tesouraria de cada prefeitura. A
cobrança é integral mesmo que deixe o saldo negativo; a cobrança mais recente
e sua divisão por cidade aparecem no resumo. O Resumo também mostra uma
previsão da próxima virada, calculada com carteira e tiles atuais e o lucro
acumulado no ano corrente; ela pode mudar até a apuração. A conta Master também
paga esses impostos quando possui carteira ou tiles tributáveis. Para a conta
da prefeitura, **Contábil → Resumo** mostra os impostos anuais recebidos por
contribuinte, a previsão de arrecadação do próximo ano, o balanço semanal das
leis municipais e as receitas semanais das tarifas de exportação e importação.
Cada tarifa é atribuída à cidade correspondente e à semana do jogo em que a
negociação ocorreu. O histórico tarifário anterior à implantação desses campos
não é reconstruído, pois o registro antigo não permite determinar com segurança
a cidade e o dia do jogo da negociação. O histórico financeiro das leis começa
a ser acumulado após a implantação do registro e não inclui períodos anteriores.
Cada jogador pode
ocupar no máximo 15.000 tiles por cidade e 850.000 no mundo,
somando construções e estradas próprias. A aba **Lojas comerciais**
lista todas as lojas do jogador e soma salários pagos, receita e unidades vendidas
e perdidas no período selecionado (último dia ou últimos 7 ou 30 dias). A receita
líquida estimada subtrai da receita o custo estimado atual do produto mostrado
na aba **Produto**, multiplicado pelas unidades vendidas e perdidas, e também os
salários. Esse custo atual é aplicado a todo o período selecionado; se não houver
estimativa disponível, o resultado aparece como indisponível quando houve vendas
ou perdas. As lojas podem ser filtradas por tipo nos blocos correspondentes às
cestas de consumo; as linhas também são agrupadas por cesta. A linha final soma
as lojas visíveis, e a receita líquida estimada total fica indisponível se alguma
loja visível não tiver estimativa. Use **+** ao lado do nome para expandir
funcionários atuais e desejados, carga horária, salário, técnica média atual e
técnica mínima desejável; lojas também permitem editar o preço de venda. Salve
cada grupo de campos no controle correspondente. **Visualizar** centraliza a
loja no mapa e abre seus detalhes.
**Armazéns** mostra os armazéns do jogador (também com **Visualizar**),
salários pagos e, por produto,
quantidades e valores comprados/vendidos, além do resultado bruto (receita de
vendas menos custo de compras). O resultado por produto não desconta salários.
**Residências** lista moradores, capacidade e aluguel efetivamente gerado para
cada casa no período selecionado, com o mesmo atalho **Visualizar**. **Escolas**
mostra alunos e professores atuais, QA média de cada grupo, salários pagos,
diárias recebidas e saldo operacional por unidade de ensino no período
selecionado. A média de QA considera a quantidade de alunos ou professores de
cada grupo. Os ganhos refletem as diárias registradas; os custos são salários
pagos. **Produção**
lista construções produtivas, seus salários e unidades produzidas no período
selecionado. Use **+** para expandir funcionários atuais e desejados, carga
horária, salário, técnica média atual e técnica mínima desejável.
**Fazendas** detalha eficiência do plantio e da mão de obra, Work Points
gerados e necessários, estoque atual, produção e consumo do produto no período.
O consumo é o total nas construções do jogador e não é atribuído a uma fazenda
específica. Passe o cursor sobre o ícone para ver a previsão de colheita; use o
filtro para selecionar o tipo de fazenda e **+** para editar jornada, salário e
automação do ciclo. **Produto** lista todos os produtos com o
estoque atual, produção, compras e vendas entre jogadores, consumo e custo
unitário estimado no período. O consumo separa residências e insumos industriais
no detalhe ao passar o cursor. Passe o cursor sobre cada **Custo estimado** para
ver a fórmula e os valores usados: Work Points e custo efetivo por Work Point,
custo por unidade de cada insumo ao preço do dia anterior, estoque inicial
valorizado pelo custo anterior, compras externas e como essas fontes formam a
média ponderada exibida. Nas fazendas, Work Points por unidade considera o fator
sazonal do mês de plantio e a mão de obra média observada no ciclo colhido;
colheitas de diferentes fazendas são ponderadas pelas unidades produzidas.
Ferramentas consumidas conforme o número de funcionários são rateadas pela
produção total do dia: ferramentas consumidas no dia ÷ unidades produzidas no
dia.
**Lojas e perda de estoque** soma as vendas das
lojas e as perdas por validade de todos os estoques; passe o cursor para ver
as parcelas de lojas, armazéns e demais locais. As perdas fora das lojas passam
a ser registradas com esta atualização; períodos anteriores não podem ser
reconstruídos para esses locais.
A busca filtra os produtos pelo nome, como no painel do armazém. O custo de
produção usa o custo salarial por Work Point e o custo estimado no dia anterior
para os insumos; o estoque inicial de todos os locais é valorizado pelo custo
anterior, e compras externas e produção própria são combinadas pela quantidade.
Usar o dia anterior evita ciclos de dependência entre produtos, como carvão e
ferramentas. Como é uma estimativa, insumos e estoques sem custo anterior entram
sem valor na média. Os históricos de consumo industrial e custos
começam com esta atualização; períodos anteriores não podem ser reconstruídos.
O histórico de aluguel começa com esta atualização; salários de construções não
comerciais anteriores a ela não podem ser reconstruídos. O histórico financeiro
de armazéns começa com esta atualização; transações anteriores não podem ser
reconstruídas.

## Ranking

O botão **Ranking**, na barra superior, abre classificações globais por valor
estimado da empresa, expansão territorial (soma de `largura × altura` de todas
as construções, inclusive em andamento), número de estradas, vendas e produção
por produto, lucro e investimento. A contagem de estradas usa os tiles criados
por cada jogador; trechos adjacentes se conectam mesmo entre proprietários
diferentes. O valor da empresa estima o custo de reposição das construções
pelos custos unitários estimados do jogador, com fallback para preços médios de
venda anunciados. Vendas por produto combinam
lojas e comércio entre jogadores; produção usa o histórico de produção. Os
rankings de vendas, produção e finanças podem ser vistos nos últimos 30 ou 365
dias. Cada lista mostra os 30 primeiros jogadores e também a posição do jogador
atual quando ele estiver fora do top 30.
O lucro considera vendas, aluguéis e comércio entre jogadores, descontando
compras de produtos e folha salarial. O investimento considera materiais de
construção e upgrades de estoque, subtraindo demolições e downgrades. O valor
dos materiais é estimado pelos custos registrados para o jogador, com fallback
para preços médios anunciados; se não houver estimativa nem preço, o material
contribui com valor zero.
O histórico de investimentos começa quando esta funcionalidade é implantada;
não é possível reconstruir valores de períodos anteriores, e a cobertura de 365
dias aumenta gradualmente.

- **Histórico do armazém:** o botão Histórico do armazém mostra, por dia, os Work Points gerados, cada transporte tentado e as compras e vendas de produtos. Nas negociações, exibe a contraparte, a rota, a quantidade, o preço unitário e os Work Points de transporte pagos pelo comprador. Nos transportes, exibe os saldos físicos de origem e destino antes e depois, quanto foi movido, os Work Points gastos e o motivo quando não foi tudo. Isso permite distinguir o estoque próprio do armazém daquele guardado nos Galpões. Falhas internas são exibidas separadamente, com a etapa e a mensagem do erro; registros antigos podem não ter saldos.
- **Validade e espaço de armazenamento:** às 18:00 de cada dia do jogo, a perda esperada de cada produto perecível é `estoque atual / validade em dias`. A parte inteira é removida e a fração vira probabilidade de perder uma unidade adicional (por exemplo, 10 unidades com validade de 100 dias: 0,1 unidade/dia, ou 10% de chance de perder uma). Não há controle por lote ou data de entrada; produtos recém-adicionados seguem a mesma regra sobre o estoque agregado. A regra cobre os estoques principais de fazendas, comércios, construções artesanais e recursos, além dos produtos nos armazéns (indústrias). Produtos sem validade, como madeira, pedra, ferro e Ferramentas, não se deterioram. O espaço ocupado é atualizado ao abrir **Produtos e estoque** e reconsultado enquanto o armazém está selecionado.

## Logs do processamento diário

O botão **Log**, na barra superior, mostra as medições mais recentes do
processamento do mundo: alocação de empregos, folha e aluguel, vendas,
produção, fazendas, transporte, imigração e publicação. Cada registro inclui
duração total, tempo acumulado das consultas ao PostgreSQL (inclui o tempo de
resposta), espera por lock, quantidade de consultas, contagens de residências,
locais de trabalho, lojas e armazéns, além do estado da etapa. **Fora do banco**
é uma estimativa que também pode incluir esperas que não são consultas.

Os registros são compartilhados entre instâncias pelo Redis e ficam limitados
aos 100 mais recentes, com expiração após sete dias. A rota é acessível somente
a usuários autenticados. As medições aparecem quando cada etapa é executada;
use **Atualizar** no painel para consultar os registros novamente.

O painel também agrega, por hora e por identificador SQL, as chamadas e o
tamanho estimado em JSON das linhas retornadas ao servidor. A lista destaca as
25 consultas com maior volume estimado nas últimas 24 horas. O identificador
usa o formato parametrizado da instrução; valores dos parâmetros não são
guardados. A estimativa não inclui o protocolo PostgreSQL nem representa
diretamente o egress faturado pelo Neon.
O conteúdo do painel é rolável por mouse, toque ou teclado; o cabeçalho com os
controles de atualização e fechamento permanece visível.
