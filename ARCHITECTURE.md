# Arquitetura de Valdora

Este documento descreve o jogo e o aplicativo conforme implementados. Consulte
[`AGENTS.md`](./AGENTS.md) e este documento antes de alterar o projeto e
confirme sempre o comportamento no código atual.

## Visão geral

Valdora é um jogo medieval de mundo compartilhado, renderizado no navegador.
O jogador entra com uma conta Google via Better Auth, explora um mapa procedural de
4.000 × 4.000 tiles e recebe as cidades, estradas, relógio e presença do mundo
em tempo real. O servidor Node.js/Express fornece a API e o WebSocket; Neon
PostgreSQL guarda o estado persistente; Redis coordena presença e distribui
atualizações entre instâncias.
Cada carteira pessoal persiste sua cidade preferencial, escolhida pelo maior
patrimônio calculado por cidade no fechamento anual. O processamento anual
atualiza essa escolha na mesma transação resiliente dos impostos; a API da
carteira a fornece ao cliente, que exibe a informação do jogador e centraliza o
mapa nessa cidade ao entrar. A conta municipal continua priorizando sua própria
cidade ao abrir.

A interface ativa inclui um tutorial interativo de 24 etapas conduzido pelo
Téo. O cliente acompanha as ações da sessão para destacar categorias, cartões,
mapa, painéis de construção e estoque. Ao apresentar a cidade, centraliza a
câmera na cidade escolhida (ou na mais populosa) e conduz o jogador da
Assembleia à visualização somente leitura das zonas; esse modo mostra apenas
as zonas da cidade selecionada e, ao fechar, retorna o zoom à Assembleia. A
visualização não altera as zonas nem requer permissão de gestão; edição continua
no fluxo existente da prefeitura. Durante o posicionamento, o mapa não é
escurecido e a câmera procura espaços rurais e urbanos livres, próximos da
Assembleia e do Armazém, usando as regras compartilhadas de posicionamento. A
etapa da residência orienta a configuração de funcionários, a contratação
regular às 12:00 e o timer de conclusão. A zona urbana usa azul royal saturado
para se distinguir da água. A validação do jogo e a persistência das construções
continuam sob responsabilidade do servidor. As quatro ilustrações do personagem
são servidas de `public/tutorial/`. O índice e o estado do tutorial (em
andamento, pausado, dispensado ou concluído) são armazenados no `localStorage`,
com chave separada por conta, sem alterar banco ou API; o enquadramento da
câmera é salvo junto com o índice e o identificador da etapa, para restaurar
somente quando continuar na mesma etapa. Após dispensar, o tutorial reabre
quando a condição da etapa muda ou quando chega um horário de explicação
agendado. Se a explicação de contratação precisar ser adiada para o próximo
meio-dia, o instante-alvo também é salvo localmente e a fala interrompe
brevemente a etapa atual, retornando ao mesmo passo após ser reconhecida. A
checagem de estrada do tutorial usa a rede conectada à Assembleia da cidade
escolhida (ou da mais populosa) e avança automaticamente quando encontra uma
estrada válida. Após posicionar o Armazém, o tutorial pede para selecioná-lo e
mostrar sua zona de influência antes de seguir aos materiais; nessa explicação,
a câmera apenas afasta o zoom para mostrar o círculo, sem escurecer a tela nem
exibir foco retangular. A câmera encontra footprints válidos para cada etapa de
construção, e o foco do footprint respeita o retângulo real da construção. A
primeira Chácara precisa concluir antes da
segunda escolha; quando ambas estiverem prontas, o tutorial direciona o jogador
à primeira, exige escolher e salvar outro produto e seleciona a loja compatível
com o produto salvo. A primeira Casa Rural também é aberta para apresentar o
campo de produção; a etapa da segunda aguarda a conclusão das duas obras, pede
Pedra e exige salvar a alteração. A loja compatível precisa concluir antes da
vinculação; ao iniciar o vínculo, a câmera centraliza no Armazém próprio. O
helper compartilhado `getRequiredConstructionWorkPoints` mantém a primeira
Residência simples 1 e a primeira construção de cada tipo de loja em 1.000
Work Points; o servidor usa o número da construção por jogador e tipo ao
avançar a obra, enquanto a interface mostra o mesmo total efetivo. As
construções seguintes continuam usando a configuração global. Ao resetar a
conta, o cliente reinicia o progresso local, limpa o lembrete pendente e abre
o tutorial desde o primeiro passo. As duas Chácaras, as duas Casas Rurais e a
loja compatível construídas no tutorial começam com 40 funcionários desejados;
essa configuração só é aplicada nas respectivas etapas iniciais.

Os parâmetros de custos, capacidades, estoques, receitas de produção e taxas de
venda são definidos nos arquivos de `config/construcoes/` e validados pelo
gerador de configuração compartilhada. Nas construções artesanais, de recursos
e industriais, os Work Points geram lotes completos e a fração restante é a
probabilidade de um lote adicional. Insumos fixos só são debitados junto com os
lotes produzidos; insumos fracionários em `batchInputRates` são rolados
independentemente por lote. Construções em modo `chance` aplicam a mesma regra
à unidade de produção. Pesqueiros e Cavas de Areia também usam esse modo, em vez
de acumular o resto de Work Points. A Ferramentaria armazena até 200 ferramentas
para poder receber uma produção de dois lotes no mesmo ciclo.
Receitas com saída bônus podem definir uma unidade bônus probabilística por
lote, usada pela Porcelana e pela Joalheria.
Construções artesanais e industriais concluídas podem automatizar a meta diária
de Work Points pela quantidade de lotes possível com os insumos locais, limitada
também pelo espaço livre no estoque de saída; sem insumos suficientes para um
lote ou com o estoque cheio, a meta é zero. Recursos de produção probabilística
usam o espaço de saída para estimar a meta. Armazéns e silos usam o maior valor
entre a demanda de transporte do dia mais recente registrado nos últimos 30 dias
e a média diária desse período, acrescido de 10% e arredondado para cima, com
mínimo de 100 Work Points. Se a geração do dia superar a meta anterior e o
consumo chegar a 95–100% dos Work Points gerados, a meta sobe para 110% da
geração diária. Geração e demanda são comparadas para o mesmo dia. A meta
automática e sua ativação são persistidas por construção, sem substituir as
configurações manuais guardadas para quando a automação for desligada.

O mapa base é determinístico: não é persistido tile a tile. Cidades, estradas
e residências são sobrepostas ao terreno gerado. Atualmente, a Prefeitura
oferece Estrada de Terra a todos e Assembleia somente à conta master. Cada
cidade também tem uma conta municipal não autenticável, administrada pelo
prefeito eleito durante o mandato; o prefeito pode ajustar salário mínimo e
zonas urbana/rural da própria cidade, além de promulgar leis municipais para
complementação de renda, consumo de alimentos, incentivos setoriais e imposto
sobre salários.
Todos os jogadores autenticados podem iniciar as construções do catálogo nas
respectivas zonas e ao lado de estradas; o primeiro armazém de cada jogador é
gratuito, instantâneo e inicia com quatro vagas desejadas; a contratação depende
da rotina diária. As obras regulares progridem por Work Points. A conta master
pode concluí-las instantaneamente. Uma obra nova oferece inicialmente 10 vagas,
salário médio municipal ponderado pelos empregados alocados (com fallback ao
salário mínimo municipal) e jornada de 8 horas. Ao concluir uma loja, as vagas
desejadas passam ao limite do catálogo, o salário volta à média municipal atual
e o preço inicial usa a média anunciada do mesmo produto num raio de 60 tiles,
com fallback à média municipal e depois ao preço padrão do catálogo. A quantidade
desejada é
persistida também como meta fixa para que o processamento diário preserve as
vagas iniciais mesmo quando ainda não há trabalhadores contratados. O jogo
também possui um catálogo de produtos, estoques
persistentes e produção para as construções habilitadas; estoques perecíveis
sofrem deterioração diária conforme a validade, calculada apenas sobre o estoque
que já existia antes da produção e das entradas do mesmo dia. Armazéns e silos
armazenam e transportam produtos; construções produtoras e comerciais podem se
ligar a mais de um deles.
População e pessoas empregadas são agregadas a partir das residências e dos
vínculos de trabalho; trabalhadores temporários são vínculos sem residência e
não entram na população nem no consumo residencial. A economia da cidade compara
os gastos residenciais com produtos registrados nos últimos 30 dias com a massa
salarial mensal estimada (`30 × salário médio diário × empregados remunerados`);
aluguéis são informativos e não entram nesse índice. O payload das cidades inclui
o detalhamento desses componentes e a receita de aluguel dos últimos 30 dias
para o tooltip da Assembleia. O bem-estar individual das residências é calculado
pelas necessidades supridas. No dia 7 de cada mês, às 03:00, a população cresce
ou decresce por residência conforme o bem-estar, o desemprego municipal, as
vagas de emprego e a capacidade habitacional. O decrescimento exige ao mesmo
tempo desemprego acima de 10% e população municipal de pelo menos 2.000 pessoas.
Casas parcialmente ocupadas crescem pela própria taxa de bem-estar; o
crescimento adicional calculado sobre os moradores das casas que estavam
lotadas, com bem-estar médio ponderado pela população, é distribuído em ordem
de ID entre residências da mesma cidade que ainda tenham espaço, inclusive as
parcialmente ocupadas. Depois do crescimento, a população é redistribuída entre
residências concluídas da mesma cidade usando o benefício associado. Para uma
cidade com população `TC` menor que a capacidade total `TE`, o limiar é
`BAP_total = Σ(capacidade_i × benefício_associado_i) / TC`. Casas com benefício
acima do limiar são preenchidas; as demais recebem
`floor(capacidade_i × benefício_associado_i / BAP_total)`. As pessoas restantes
ocupam vagas em ordem decrescente de benefício associado, com ID como desempate.
Se `TE <= TC`, as ocupações atuais são preservadas; se todos os benefícios forem
zero, o desempate por ID distribui os moradores. As taxas mensais incluem 0,1%
para bem-estar de 0 a 50. A escala máxima de bem-estar residencial é 200; entre
163 e 200 a regra populacional existente mantém a taxa de crescimento de 0,3%.
A emigração pode ser recebida por uma cidade vizinha elegível a menos de 850
tiles. O servidor persiste em
`city_assemblies.population_change_last_month` a variação líquida de cada cidade
resultante do último processamento mensal e a publica no estado das cidades.
O jogo também processa rotinas diárias de imigração, emprego, consumo, produção,
vendas e aluguel. As leis municipais são persistidas por cidade em
`city_assemblies.municipal_laws` e validadas no servidor. A complementação
considera a renda líquida média diária por morador, inclui dependentes no valor
por residência e distribui os pagamentos proporcionalmente até o saldo positivo
disponível da conta municipal; receber algum pagamento altera o bem-estar em
`+4`, enquanto as demais residências sofrem `−4%` com a lei ativa. A Restrição
Alimentar limita compras diárias por pessoa dos oito produtos da cesta básica,
sem permitir limites abaixo da demanda-base; cobra diariamente
`0,05 × salário médio líquido municipal × população` e ajusta o bem-estar de
todas as residências para `0,875 × bem-estar calculado + 12,5`. Incentivos
industriais (exceto lojas e fazendas), agrícolas e comerciais creditam aos
proprietários 10% dos salários correspondentes e debitam a conta da cidade.
O imposto salarial retém 10% por categoria selecionada, credita a prefeitura e
usa a renda líquida ao calcular poder de compra e renda residencial.
A lei de Isenção e Taxação Territorial ajusta a parcela anual de imposto
territorial atribuída a cada cidade. Uma parcela igual ou inferior ao patamar
pode receber reembolso de 0–100%; acima do patamar, a parcela pode receber
sobretaxa de 0–300%. O acerto anual cobra o território já ajustado do
contribuinte e credita o mesmo valor à cidade, permitindo que isenção e
sobretaxa funcionem simultaneamente. Cada lei territorial aprovada armazena seu
ano de expiração quatro anos após a promulgação; o processamento anual a
desativa ao atingir esse ano e a interface exibe os anos restantes.
O painel da prefeitura estima o custo, a receita e o resultado líquido com as
parcelas territoriais atuais previstas para a próxima virada de ano.
O Incentivo ao Estudo oferece níveis baixo, médio e alto, com custo diário
`Cb × Pe × 0,5`, `Cb × Pe × 2` ou `Cb × Pe × 12`, respectivamente. `Cb` é o
salário líquido médio diário usado pelas leis municipais e `Pe` conta estudantes
com matrícula em ciclo escolar ativo. Na transição anual, somente dependentes
estudantes usam a taxa reduzida (6,3%, 2,7% ou 0%); não estudantes permanecem
na taxa de 9%. A regra inclui grupos populacionais e moradores extraordinários.
O custo diário é debitado da tesouraria municipal. Durante o consumo, quando a
lei está ativa, somente dependentes matriculados em turma ativa entram na
contagem de consumidores e recebem renda diária igual ao custo unitário do
benefício do nível (`0,5 × Cb`, `2 × Cb` ou `12 × Cb`). A média passada à
simulação é
`(renda dos empregados + benefícios dos dependentes estudantes) / (empregados + dependentes estudantes)`;
com a lei desligada, permanecem a renda média e a contagem atuais, somente dos
empregados. O cálculo usa os grupos populacionais e moradores extraordinários.
**Livros Infantis Subsidiados** acrescenta 1 QA ao ganho total previsto por
ciclo de cada aluno da Escola I. O processamento escolar distribui esse ponto
proporcionalmente pelos dias em que a lei esteve ativa; a despesa diária é
`Sm × alunos matriculados em ciclos ativos da Escola I`, debitada da prefeitura
e registrada separadamente no Contábil.
**Festa Local da Cidade** tenta adicionar um residente ativo por dia durante
60 dias corridos, mesmo quando não há vaga. A chegada só é efetivada se houver
residência concluída com espaço e vaga de emprego na cidade; a imigração
convencional também reduz as vagas disponíveis consideradas pela festa. O prazo
é persistido no JSON das leis e expira por data. Cada proposta de ativação é
marcada em `municipal_law_proposals`; uma nova votação só pode começar um ano
após o início da votação anterior, inclusive se ela foi rejeitada.
Mudanças nas leis municipais não são aplicadas diretamente: são persistidas em
`municipal_law_proposals` como uma proposta completa da configuração. Uma única
proposta pode ficar com `status = 'voting'` por cidade. Ela recebe o voto inicial
favorável do prefeito com peso 2 em `municipal_law_votes`; eleitores que representam
pelo menos 10% do patrimônio total da cidade podem votar favorável ou contrário com
peso 1. Ao alcançar o ano final da proposta, o servidor soma os pesos e aprova
com empate ou maioria favorável, aplicando `proposed_laws` à cidade; maioria
contrária rejeita sem alterar as leis vigentes. O processamento ocorre nas
sincronizações municipais e pelas rotinas que avançam o mandato. A governança
e o painel de leis informam a proposta ativa, os votos, o período e o voto
individual; a Assembleia mostra a tag verde/dourada “Lei em Votação”. Todos os
jogadores autenticados podem consultar as leis pela Assembleia; somente o
prefeito em exercício ou a conta Master pode apresentar propostas de alteração.
A tesouraria paga `P × Cb × 100` ao enviar cada proposta, aprovada ou não; `P`
é a população atual da cidade e `Cb` é o salário líquido médio diário usado
pelas leis municipais. O custo é debitado na mesma transação que grava a
proposta. Ao ativar a Festa Local, soma-se `Sm × 60 × 3.600` ao custo.
A descrição da proposta compara as leis vigentes com `proposed_laws` e é
publicada junto das cidades em `lawProposalSummary`; o mapa mundial renderiza
a tag verde/dourada abaixo da etiqueta da Prefeitura enquanto houver proposta.
Os movimentos financeiros das leis (imposto salarial, incentivos, Restrição
Alimentar, Complementação de Renda, Incentivo ao Estudo e Livros Infantis
Subsidiados) são persistidos por
cidade e dia em `municipal_law_finance_history`; a despesa de apresentação de
propostas também é registrada no dia do envio. As colunas novas são adicionadas
com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` para bancos existentes. O Contábil
agrega os movimentos e calcula o saldo líquido; o histórico começa com a
implantação desse registro e não é reconstruído para períodos anteriores.
No dia 7 de cada mês, às 03:00, o servidor primeiro aplica a
variação populacional e depois redistribui moradores entre residências concluídas
da mesma cidade pelo benefício associado. Uma alteração de aluguel recalcula
imediatamente essa distribuição para a cidade da residência alterada. O cálculo
do benefício considera os próprios custos, renda e apreço de cada residência;
moradias vazias usam a renda média municipal. A imigração diária para cidades
com menos de 1.000 habitantes adiciona imigrantes ativos e sem escolaridade
(nível 0), distribuídos pelas residências concluídas com vaga segundo os
critérios de custo e apreço existentes. A partir de 1.000 habitantes atuais,
cada jogador pode receber até quatro imigrantes pessoais por dia de jogo,
globalmente entre cidades, ocupando somente residências próprias concluídas com
vaga; a cota persistente é de 100 pessoas realmente acomodadas por jogador e é
exibida em Contábil → Resumo. Contas municipais técnicas não recebem imigração
pessoal. O crescimento natural continua adicionando dependentes. A transferência
de emigrantes para cidades vizinhas continua usando seus critérios de destino.
A técnica média da cidade é ponderada pela quantidade de moradores ativos
(empregados ou desempregados, inclusive moradores extraordinários), usando a
técnica derivada do bem-estar da residência; dependentes são excluídos. O pool
de trabalhadores temporários herda essa mesma média. A Prefeitura conta somente
ofertas de emprego cujo requisito de técnica seja igual ou inferior à média da
cidade; a Festa Local usa a mesma contagem de vagas elegíveis para validar a
chegada diária.
A alteração do aluguel é validada pelo servidor: se o aluguel atual for igual ou
superior à média dos aluguéis das residências concluídas da cidade, um aumento
não pode exceder duas vezes o aluguel atual. A gravação do aluguel, da nova
ocupação e do histórico `residence_relocation_log` é atômica.
As qualificações da população são persistidas por residência em
`resident_population_groups`, agrupadas por status ativo/dependente e nível
escolar (0–4), com QA média. A inicialização cria os grupos existentes com 90%
de ativos, 10% de dependentes, escolaridade 0 e QA 5. Segmentos de QA seguem a
distribuição exponencial de média 5 (`Λ = 0,2`); segmentos de pelo menos 100
pessoas podem gerar moradores extraordinários individuais, persistidos em
`extraordinary_residents`. O cidadão fundador de cada cidade surge como ativo,
nível 4, idade 28 e QA de 100 a 150 quando houver vaga residencial concluída.
No início de cada ano, 9% dos dependentes tornam-se ativos e 1,5% dos ativos
tornam-se dependentes, reiniciando estes últimos na escolaridade 0 e QA 5.
Moradores extraordinários mantêm identidade ao mudar de status e só são
removidos quando morrem; a morte os substitui por um dependente agregado.
A ocupação e os grupos individuais/agregados são redistribuídos juntos quando
a população muda de residência. O painel de uma residência concluída permite
consultar os dez grupos e os moradores extraordinários, incluindo idade, status,
escolaridade, QA e local de trabalho. A rota autenticada
`GET /api/residential-buildings/:id/residents` retorna esses dados. A Assembleia
municipal também oferece **Ver moradores**, agregando os dez grupos para toda a
cidade e listando seus moradores extraordinários. **Visualizar** abre os dados
completos de um morador extraordinário em uma nova janela. A rota autenticada
`GET /api/cities/:id/residents` fornece esse resumo municipal.
As escolas I–IV ficam na categoria **Prefeitura**. Apenas dependentes podem
estudar; a Escola I recebe moradores sem escolaridade (armazenados internamente
com `education_level = 0`), e as Escolas II–IV recebem quem concluiu,
respectivamente, as Escolas I–III. Não há um nível escolar “0”. A alocação
diária considera qualificação mínima, vagas dos professores, custo da cesta
aplicável, renda, preço, apreço e distância.
Para cada grupo de alunos, a participação entre escolas é ponderada pelo
benefício associado multiplicado pelas vagas restantes nas turmas com
professor; as vagas são recalculadas após cada alocação.
Professores são trabalhadores normais e estão sujeitos ao QA mínimo configurado
pelo dono. A prévia de contratação usa o mesmo limite de QA, avaliando
moradores comuns pela média da residência e moradores extraordinários pela QA
individual. A jornada escolar é fixa em oito horas. Matrícula e progresso só
ocorrem enquanto o dono mantém ativo o ciclo de ensino. Durante esse período,
somente o tamanho das turmas e a quantidade desejada de professores ficam
bloqueados; salário ofertado, custo da diária e QA mínima dos alunos podem ser
alterados, também pelas rotas do servidor. Os meses decorridos de cada turma
são contados desde o início do ciclo, que ocorre quando há professor e ao menos
um aluno; a graduação acontece ao completar os meses previstos. Diariamente, o
ganho de QA previsto para o ciclo é dividido pela duração do ciclo e multiplicado
pelo número de alunos presentes. O progresso acumula QA pessoa-dia e alunos-dia;
a QA já adquirida é o primeiro valor dividido pelo tamanho médio da turma
(alunos-dia / dias decorridos). Ao concluir, a turma gradua até o tamanho médio
histórico arredondado, limitado aos alunos atuais, distribui as graduações
proporcionalmente entre as coortes presentes e aplica a QA acumulada por pessoa.
Ao concluir a Escola IV, os graduados passam automaticamente para o status
ativo. Essa promoção vale tanto para grupos agregados quanto para moradores
extraordinários individuais.
A turma é reiniciada e busca alunos para novo ciclo. Interromper o ciclo apaga
as coortes em andamento, liberando os alunos para nova matrícula sem reverter
graduações já concluídas. `school_cycle_teachers` registra a QA do professor por
turma e o ID do professor extraordinário quando aplicável. A coluna de identidade
é migrada para bancos existentes e permite abrir os dados do professor em
**Ver turmas**. `school_cycle_class_progress` armazena data de início, meses
decorridos, dias processados, alunos-dia e QA pessoa-dia por turma, e permite
processamento idempotente por dia. Turmas já existentes preservam seus alunos,
mas reiniciam o progresso sob esse modelo. A cobrança da escola usa a diária dos
alunos, sem aluguel residencial. **Ver turmas** abre um painel centralizado fora
do painel lateral da construção. O progresso pode continuar ao trocar de escola
do mesmo nível. A rota
`GET /api/residential-buildings/:id/school-summary` fornece alunos, professores,
progresso médio, receita da última diária e data do último processamento;
`GET /api/residential-buildings/:id/school-classes` retorna os dados de cada
turma. **Simular número de alunos** calcula uma previsão somente de leitura
com as configurações do painel, os professores contratados e as escolas com
ciclo ativo na cidade, usando a mesma alocação e os mesmos critérios do
processamento diário. A coluna **QA final esperada** soma a QA média atual, a QA
já adquirida e o ganho projetado para os dias restantes pela mesma fórmula
diária do ciclo, mantendo professor, QA média atual e tamanho configurado da
turma constantes. Os dias restantes respeitam a duração calendária da turma,
inclusive anos bissextos. Como NPCs não têm carteiras individuais, a receita da
escola é creditada ao dono sem débito separado dos alunos.
Na alocação diária de empregos, as residências concluídas com moradores são
processadas por apreço interno decrescente; em empate, por bem-estar decrescente
e, persistindo o empate, por ID crescente.
O apreço é calculado com as rendas médias residenciais e a média salarial
municipal ponderada pelos moradores, incluindo todas as residências concluídas
da cidade e considerando as residências desocupadas na média regional de 10
tiles. Cada construção com trabalhadores (inclusive uma obra) persiste o nível
mínimo de técnica exigido (10–90; padrão 10). Na alocação diária, cada residência
só pode oferecer trabalhadores quando sua técnica, derivada do bem-estar, atinge
o mínimo configurado pela construção. Tanto a distribuição diária quanto a prévia
de contratação exigem que residência e local de trabalho pertençam à mesma
cidade. A primeira etapa diária mantém o raio de busca de 60 tiles; logo após,
uma segunda etapa tenta alocar os moradores ativos e preencher vagas restantes
sem limite de distância, ainda dentro da mesma cidade. Ela mantém os mesmos
requisitos de técnica e QA e a mesma fórmula de benefício, inclusive o fator de
distância `60 / (60 + d)`. Para cada residência, essa etapa reduz o bem-estar em
`16 × (trabalhadores empregados na segunda etapa / total de trabalhadores
empregados da residência)`, limitado inferiormente a zero; sem empregados da
segunda etapa, não há redução.
O fator de distância do benefício da oferta de trabalho é `60 / (60 + d)`,
onde `d` é a distância entre os centros da residência e do local de trabalho.
Movimentar uma construção entre cidades remove imediatamente as atribuições
incompatíveis, e as existentes são reconciliadas na inicialização do servidor.
Moradores ativos e trabalhadores temporários podem trabalhar; dependentes não
entram na alocação. Personagens extraordinários ativos são alocados
individualmente em ordem decrescente de QA, seguidos pelo pool temporário e
pelos grupos agregados das residências. A ordem das residências agregadas
permanece por apreço interno, bem-estar e ID. Para um
extraordinário, o benefício de uma vaga de professor em qualquer Escola I–IV
recebe um multiplicador fixo de cinco, na alocação diária e na prévia de
contratação; esse multiplicador substitui a faixa patrimonial do mesmo
proprietário e não se acumula com ela.
Cada cidade mantém um pool de trabalhadores temporários com capacidade de
`100 + 10 × novos jogadores`. É novo jogador quem possui construções naquela
cidade e tem patrimônio total da conta inferior a C$ 500.000; contas municipais
não contam. Temporários só podem ser contratados por esses jogadores, estão
disponíveis em toda a cidade sem limite de distância e recebem o salário normal
do empregador. Sua técnica e QA são médias ponderadas por pessoa dos moradores
ativos da cidade, incluindo moradores extraordinários ativos e excluindo
dependentes. Não ocupam residências nem consomem produtos. O pool é reavaliado
na alocação diária; a Assembleia exibe quantos temporários ainda estão
disponíveis. A contratação também pode ocorrer imediatamente em construções,
respeitando a cota diária por obra. `job_assignments` diferencia vínculos
residenciais dos vínculos temporários e persiste técnica/QA do grupo temporário.
O benefício de emprego recebe multiplicador conforme o patrimônio total do
proprietário quando residência e local de trabalho pertencem ao mesmo jogador:
5× até C$ 1 milhão; 4× acima de C$ 1 milhão até C$ 3 milhões; 3× acima de
C$ 3 milhões até C$ 9 milhões; 2× acima de C$ 9 milhões até C$ 27 milhões; e
1,2× acima de C$ 27 milhões. O servidor calcula o patrimônio em lote para os
proprietários das residências, incluindo construções, estoques e carteira, e usa
o mesmo valor na alocação diária e na prévia de contratação, exceto para
extraordinários concorrendo a vagas de professor. O resumo contábil mostra a
faixa atual no tooltip do patrimônio total. Na matrícula, o benefício é
multiplicado por cinco quando a residência e a escola pertencem ao mesmo dono.
Nas compras de produtos, o benefício associado recebe bônus de 10% entre
residência e loja do mesmo proprietário.
O painel mostra a técnica média dos trabalhadores atualmente alocados a cada
construção. Nas vendas, uma loja só atende residências da mesma cidade e ainda
respeita o raio de alcance de 60 tiles. **Simular venda** consulta o servidor e
recalcula a estimativa pelo endpoint
`POST /api/residential-buildings/:id/simulate-sales` com as residências
concluídas a até 60 tiles da loja selecionada; para cada residência, considera
concorrentes do mesmo tipo de construção a até 60 tiles dela, usando estoques,
preços e empregos atuais, além dos parâmetros editados no painel. A rota valida
a propriedade da loja e lê um snapshot consistente sem persistir alterações; a
simulação calcula os resultados no servidor sem depender do histórico de
diagnósticos.
O botão **Demanda Local** aparece nas construções concluídas das categorias
artesanais, comerciais, recursos, indústrias e fazendas, além de Chácara, Casa
Rural, Carvoaria Rural e Ferramentaria Rural, próprias ou de outros jogadores.
`GET /api/residential-buildings/:id/local-demand` agrega, em
um snapshot somente de leitura, as residências concluídas da mesma cidade a até
60 tiles: moradores ativos e dependentes, empregados e folha salarial, além das
vagas de trabalho próximas. Para cada produto, a quantidade diária para atender
100% das necessidades usa o total de moradores multiplicado pela demanda diária
configurada por pessoa. A Demanda Potencial Total soma a demanda potencial de
cada loja concluída do produto a até 60 tiles da construção consultada. A
demanda de cada loja é calculada com os moradores empregados ao alcance dela e
o rateio de benefício associado × oferta efetiva entre lojas concorrentes, como
em **Ver concorrência**. A Oferta total soma a oferta efetiva de cada loja
(mínimo entre estoque e capacidade de venda). O preço ponderado usa, para cada
loja, o mínimo entre sua oferta e demanda potencial como peso. A resposta contém
somente totais agregados e não exige que o jogador seja dono da construção.
Na tabela **Ver concorrência**, a loja consultada aparece primeiro e as demais
são ordenadas por distância crescente entre os centros das construções.
**Bem-estar médio** usa a contribuição total do produto calculada pelo mesmo
helper de consumo residencial, incluindo substituições entre itens da cesta, a
partir do consumo dos últimos 30 dias. O valor é ponderado pelo número de
moradores empregados em cada residência concluída no raio; residências sem
moradores empregados não contribuem para a média. Sem moradores empregados no
raio, o valor não é definido.
O relatório contábil de produção inclui toda construção com regra de produção,
inclusive indústrias, e ordena os edifícios alfabeticamente por nome. Clique
simples em qualquer construção abre seu painel; a conta Master pode arrastar
uma construção para movê-la. O endpoint valida novamente a posição, mantém o
estado da construção e rejeita movimentos que invalidem vínculos com armazéns.
**Contábil → Fazendas** lista construções do tipo fazenda com dados do período
selecionado e estoque atual: Work Points e produção vêm de `production_history`,
e o consumo é o total do produto nas construções do jogador, sem atribuição a
uma fazenda individual. A eficiência do plantio usa o fator sazonal do ciclo
atual; a eficiência de mão de obra usa a média do ciclo agrícola ou, para a
fazenda leiteira, o último registro de produção normalizado pelo fator sazonal.
Work Points necessários são a
meta diária do cultivo multiplicada pelos dias com ciclo ativo; na fazenda
leiteira, são os Work Points por unidade produzida. A previsão do ícone usa o
ciclo persistido e a produtividade de mão de obra acumulada. A expansão permite
editar jornada e salário pelas configurações de trabalho existentes e editar a
automação pelo endpoint `PUT /api/residential-buildings/:id/farm-automation`,
que mantém a validação de propriedade e limites do servidor. Cada fase pode
definir trabalhadores fixos ou uma meta diária de Work Points; a meta é
convertida em funcionários com a técnica e jornada atuais e limitada ao
máximo do tipo de fazenda. No modo por data de término, a meta diária é
`ceil((rendimento - colhido) × Work Points por unidade / dias até o prazo)`;
o prazo é o primeiro dia 1º de um mês selecionado que ainda não passou,
contado no calendário real do jogo. A equipe é recalculada na distribuição
diária de empregos, e esse modo é exclusivo da meta manual de Work Points para
colheita/abate.
O Contábil também agrega estoques e movimentações de produtos e estima custos
unitários por jogador. O custo de mão de obra usa o custo salarial por Work
Point; matérias-primas usam o custo estimado do dia anterior. O estoque inicial
de todos os locais é valorizado pelo custo anterior, e produção própria e
compras entre jogadores entram na média ponderada por quantidade. Nas fazendas,
Work Points por unidade usa a eficiência sazonal do mês de plantio multiplicada
pela média observada de mão de obra do ciclo; cada colheita é ponderada pelas
unidades produzidas. Ferramentas consumidas pela quantidade de trabalhadores
são divididas pela produção total do dia (`production_history.produced_total`),
em vez de serem tratadas como insumo fixo por lote. O histórico persiste a
produção total diária, o estoque inicial e Work Points por unidade observados
para que reinicializações não alterem os cálculos. A
receita líquida estimada em **Contábil → Lojas** usa o custo unitário estimado atual da aba **Produto**
para valorar as vendas e perdas do período selecionado, além de subtrair os
salários. Os históricos de consumo industrial e custos são mantidos por 35 dias.
O painel **Ranking** expõe as classificações globais por valor estimado da
empresa, área ocupada por construções, quantidade de estradas, vendas e produção
por produto, lucro e investimento. As listas mostram o top 30 e a posição do
jogador autenticado quando fora dele. Os rankings financeiros usam períodos de 30 e 365 dias;
históricos anuais indisponíveis antes desta implantação crescem gradualmente.
Lucro agrega vendas, aluguéis e comércio entre jogadores, menos compras de
produtos e folha salarial. Investimento agrega materiais de construções e
upgrades de estoque; demolições e downgrades são subtraídos. A avaliação
empresarial e os upgrades priorizam os custos unitários estimados do jogador,
usando preços médios anunciados como fallback.
O schema aplicado na inicialização mantém a constraint
`all_buildings_building_type_check` sincronizada com todos os tipos do
catálogo, inclusive em bancos existentes; um teste de domínio verifica essa
correspondência para evitar que novas construções sejam rejeitadas pelo banco.
`all_buildings` é a tabela única de todos os tipos de construção; na inicialização,
`schema.sql` renomeia a tabela legada `residential_buildings` sem recriar seus
dados e relacionamentos, renomeia os índices de consulta e recria as constraints
de domínio com seus nomes atuais.
Ao abrir uma residência concluída, o cliente consulta
`GET /api/residential-buildings/:id/residence-benefit`. A rota calcula sob
demanda o custo mensal (`Cb`), os apreços de empregabilidade, região,
construção e interno, `benefício erro`, `benefício ideal` e o benefício
associado usando consumo dos últimos 30 dias, aluguel e salário médio dos
empregados da residência.
O dono também pode informar `?rent=<valor>` nessa consulta para simular o
benefício com outro aluguel; a rota valida o valor, o limite de aluguel vigente
para a população atual da cidade e a propriedade, sem gravar alterações. O
relatório `GET /api/accounting` calcula em lote o benefício associado das
residências concluídas do jogador usando os mesmos dados de cidade
e de ofertas de trabalho; construções ainda não concluídas retornam esse campo
como indisponível. A aba Contábil → Residências exibe o benefício e o aluguel
gerado, com o aluguel atual por pessoa no tooltip.
O salário médio da cidade é ponderado pelo número de empregados. O apreço de
empregabilidade usa o salário médio da residência quando há mais de dois
moradores e ao menos metade está empregada. Nos demais casos, considera as vagas
na mesma cidade e num raio de 60 tiles: se o total de vagas alcança a capacidade
máxima da residência, usa o salário médio ofertado ponderado pelo número de
vagas e pela distância (peso 2 até 10 tiles, 1,5 acima de 10 até 30 tiles e 1
acima de 30 até 60 tiles); se não, usa o salário médio da residência. O apreço da região é a média dos apreços de
empregabilidade das residências concluídas da mesma cidade num raio de 10 tiles,
incluindo a própria residência. O apreço interno é o maior
entre 10 e o produto dos apreços da construção e da região. A média diária de cada produto usa a
quantidade dividida pelo total de dias-consumidor empregados no período e o tooltip também lista a contribuição de
cada produto para o `Cb`; o cliente exibe os valores abaixo de “Salvar aluguel”.
O apreço de construção das residências recebe bônus de 80 pontos quando o
patrimônio total de seu proprietário (construções, estoques e carteira) é
inferior a C$ 500.000; o servidor calcula os patrimônios dos proprietários em
lote para a alocação diária, a realocação de moradores, o relatório contábil, a
simulação de benefício e a prévia de contratação. O limite é estrito.

Cada compartimento de estoque de uma construção pode ter nível 1–4, persistido
em `all_buildings.stock_levels`. O nível 1 é o padrão; cada nível multiplica a
capacidade original por esse número, e os limites são aplicados à produção,
transporte automático e transferência manual. O dono pode alterar os níveis no
painel de uma construção concluída. Upgrade para os níveis 2, 3 e 4 custa,
respectivamente, 10%, 40% e 100% do custo esperado da construção: materiais
precificados pela média das ofertas de venda ativas em armazéns/silos concluídos
mais Work Points convertidos à razão de 100 por salário médio municipal. Se não
houver preço de algum material requerido, o servidor não autoriza o upgrade.
Downgrade não custa, mas o servidor impede reduzir a capacidade abaixo do estoque
atual. A alteração e o débito da carteira são atômicos; a API valida novamente
propriedade, nível, capacidade e saldo, e publica o novo estado no mundo.

## Estrutura do repositório

O aplicativo de produção está em
[`tilescape_projeto_completo_4000x4000_seed583921/`](./tilescape_projeto_completo_4000x4000_seed583921/).
Os comandos de npm devem ser executados nessa pasta.

| Caminho | Responsabilidade |
| --- | --- |
| `src/main.tsx` | Monta o React, envolve o jogo com autenticação e carrega o CSS. |
| `src/auth/` | Login Google via Better Auth, sessão e restauração de acesso. |
| `src/GameApp.tsx` | Tela ativa do mundo, interface, estado de interação, comandos de reset na barra superior e chamadas da API. |
| `src/game/GameMap.tsx` | Renderização PixiJS, câmera, seleção de tiles, prévias e interação com cidades, estradas e residências. A visualização pública de zonas pode filtrar o overlay à cidade selecionada. Usa camadas separadas para terreno, estradas, construções e etiquetas; construções fora do viewport não são anexadas à camada visível, sprites são reutilizados por ID e texturas são cacheadas por asset. O ticker contínuo do Pixi fica desativado: a tela é redesenhada sob demanda, agrupando alterações de camadas por quadro, com atualização de etiquetas de obras a cada segundo e resize observado do canvas. |
| `src/game/worldClient.ts` | Autentica o WebSocket, valida mensagens recebidas e atualiza o estado compartilhado, incluindo estradas e construções da cidade atual. |
| `src/components/BuildingSummaryPanel.tsx` | Exibe os dados públicos básicos de uma construção que pertence a outro jogador. |
| `src/components/ConstructionBar.tsx` | Barra inferior de categorias; a seleção abre o catálogo de construções no painel lateral direito. |
| `src/components/CityAssemblyModal.tsx` | Informações da cidade, visualização pública das zonas, arrecadação anual de impostos, mandato, candidaturas, votação e acesso do prefeito à conta municipal. |
| `src/components/NewPlayerTutorial.tsx` | Diálogo e destaques do tutorial; avança com ações do jogador, incluindo seleção da Assembleia e abertura/fechamento do mapa de zonas. |
| `src/utils/tutorialPlacement.ts` | Busca posições livres para construções do tutorial, reaproveitando as validações compartilhadas de zona, terreno, estrada e colisão. |
| `src/components/WarehousePanel.tsx` | Produtos e estoque de armazéns e silos, com custo estimado unitário; tooltip nos ícones mostra peso e volume unitários e totais. |
| `src/types/city.ts` | Tipos, dimensões e regras geométricas de cidades/Assembleias. |
| `src/types/municipality.ts` | Calendário eleitoral sincronizado, regras de elegibilidade e tipos da governança municipal. |
| `src/types/road.ts` | Tipos, limites, validação, interpolação e escolha das peças de estrada. |
| `src/types/residence.ts` | Tipos, validação compartilhada e regras geométricas das construções. |
| `src/types/commerceDemand.ts` | Parsing e validação dos multiplicadores de demanda básica configurados no servidor. |
| `src/types/wellbeing.ts` | Pontuação residencial de bem-estar e conversão para técnica média dos trabalhadores. |
| `src/types/dairy.ts` | Eficiência mensal da produção leiteira. |
| `src/types/product.ts` | Catálogo estático dos produtos, unidades, peso, volume e validade padrão. |
| `src/components/ProductCatalog.tsx` | Interface pesquisável para consultar as fichas de produtos. |
| `src/components/CommerceHistoryPanel.tsx` | Histórico diário de despesas, vendas e resultado dos comércios. |
| `src/components/LocalDemandPanel.tsx` | Exibe população, empregos e agregados de demanda local por produto, agrupados por cesta. |
| `src/components/ShopCompetitionPanel.tsx` | Tabela de lojas do mesmo produto, com oferta diária, benefício ponderado por empregados e demanda potencial fracionada. |
| `src/components/AccountingPanel.tsx` | Relatórios agregados do jogador autenticado; lojas são agrupadas por cesta e têm filtros e totais; lojas e construções produtivas expandem configuração de funcionários, técnica e preços comerciais. |
| `src/types/accounting.ts` | Tipos dos dados contábeis de construção, estimadores de custo unitário e agregação dos totais das lojas exibidas. |
| `src/components/PerformanceLogPanel.tsx` | Exibição das etapas do processamento, métricas WebSocket e volume estimado de respostas SQL. |
| `src/types/performanceLog.ts` | Tipos dos registros de desempenho retornados pela API. |
| `src/components/CityZoneEditor.tsx` | Editor master das regiões urbanas e rurais de uma cidade. |
| `src/types/map.ts` | Tipos de configuração do mundo, terrenos, tiles e informações de mapa. |
| `src/utils/worldConfig.ts` | Configuração única do mapa usada pelo cliente e pelo servidor. |
| `src/utils/mapGenerator.ts`, `src/utils/perlin.ts` | Geração procedural determinística do terreno. |
| `src/utils/tileAssets.ts` | Catálogo de água/terra usado pelo gerador. |
| `server/index.ts` | API Express, autenticação de tokens, banco, Redis, relógio, WebSocket e telemetria de consultas SQL. |
| `server/database-query-traffic.ts` | Identificadores estáveis de consultas e estimativa em UTF-8 do JSON retornado pelo PostgreSQL. |
| `database/schema.sql` | DDL aplicado pelo servidor durante a inicialização. |
| `config/demanda_basica.txt` | Multiplicadores de demanda residencial por produto, carregados na inicialização do servidor. |
| `config/construcoes/*.txt` | Dados editáveis das 89 construções, um JSON por arquivo. |
| `config/formulas/*.txt` | Parâmetros editáveis de consumo, trabalho e transporte. |
| `server/generate-game-config.ts` | Valida os TXT e gera o módulo de configuração compartilhado. |
| `src/generated/gameConfig.ts` | Saída ignorada pelo Git, regenerada pelos comandos npm antes de uso. |
| `public/` | Imagens servidas pelo Vite/Express por URLs públicas. |
| `README.md` | Instalação, configuração local, publicação e instruções para jogadores. |

`src/main.tsx` monta `src/GameApp.tsx`, o cliente ativo do mundo autenticado.
`src/App.tsx` é o editor procedural TileScape original, com controles de
terreno, tiles, minimapa, waypoints e exportação ZIP; ele não é montado pelo
entry point atual. Os componentes de editor e de exportação que ele usa não
devem ser confundidos com as funcionalidades ativas do jogo.

## Tecnologias e execução

- React 19 e TypeScript para interface e lógica cliente.
- PixiJS 7 para desenhar o mapa em canvas, com camadas de terreno, construções,
  prévias e rótulos.
- Vite para o desenvolvimento e o build do cliente.
- Node.js, Express e `ws` para HTTP e WebSocket.
- Better Auth self-managed com Google OAuth e plugin JWT para autenticação.
- `jose` para verificar no servidor os JWTs emitidos pelo Better Auth.
- `pg` para acessar PostgreSQL/Neon.
- Redis para presença, eleição do processo que avança o relógio e Pub/Sub.

### Desenvolvimento local

O `docker-compose.yml` fica na raiz do repositório e inicia PostgreSQL e Redis.
`DATABASE_URL` guarda os dados do jogo e as tabelas de autenticação Better Auth
no mesmo PostgreSQL. Em desenvolvimento, `npm run dev` inicia o servidor de
API/WebSocket na porta 3001 e o Vite na porta 3000; `vite.config.ts` encaminha
`/api` e `/ws` para o servidor. O Google OAuth usa `BETTER_AUTH_URL` como origem
canônica; inclua a origem do Vite em `BETTER_AUTH_TRUSTED_ORIGINS`.

### Produção

O build do Vite gera `dist/`. `npm start` executa o servidor, que serve `dist/`
e atende às rotas HTTP e WebSocket na porta definida por `PORT` (padrão local
3001). O HTML usa `Cache-Control: no-cache` para revalidar a versão publicada;
arquivos estáticos públicos usam cache de um dia, e bundles JS/CSS com hash de
conteúdo do Vite usam cache imutável de um ano. Imagens públicas são JPEG XL
(`.jxl`), servidas com MIME `image/jxl`; o navegador precisa oferecer suporte a
esse formato. O Render pode compilar o cliente e hospedar esse processo como Web
Service.

### Publicação no Docker do PC do servidor

A cópia implantada fica em `C:\Valdora\The-Business-Planet`. O arquivo
`docker-compose.yml` da raiz constrói o serviço `game` a partir de
`tilescape_projeto_completo_4000x4000_seed583921/Dockerfile`; as configurações
privadas usadas pelo Compose ficam em
`tilescape_projeto_completo_4000x4000_seed583921/.env.docker`. O jogo é publicado
em `127.0.0.1:3001`, atrás do Cloudflare Tunnel. Um push ao GitHub, por si só,
não altera o contêiner que já está rodando.

Para disponibilizar uma mudança, primeiro valide e publique o commit no GitHub.
Depois confirme que a cópia implantada está limpa e na branch correta, atualize-a
com fast-forward e, a partir da raiz dessa cópia, reconstrua somente o jogo:

```powershell
git pull --ff-only origin main
docker compose --env-file .\tilescape_projeto_completo_4000x4000_seed583921\.env.docker up -d --build --force-recreate game
docker compose ps
Invoke-WebRequest http://localhost:3001/api/health
```

O endpoint de saúde deve retornar `{"status":"ok"}`. O serviço de aplicação
conecta ao PostgreSQL e Redis definidos na configuração do Compose; reconstruir
`game` não deve apagar nem recriar os volumes desses serviços. Não use
`docker compose down -v` para publicar. Se a cópia estiver suja, houver divergência
de branch ou algum passo de publicação falhar, preserve o estado e resolva o
bloqueio antes de prosseguir; uma versão só está disponível após a checagem de
saúde bem-sucedida.

## Autenticação e autorização

1. `src/auth/AuthGate.tsx` restaura a sessão Better Auth e oferece login e
   logout somente pelo Google.
2. `src/auth/authClient.ts` usa `better-auth/client`; o plugin JWT obtém um
   token assinado para as chamadas REST e para o WebSocket.
3. O cliente consulta `/api/me` para descobrir se a sessão tem acesso master.
4. O servidor hospeda os endpoints Better Auth em `/api/auth/*`. O schema de
   usuários, sessões, contas Google e chaves JWT é aplicado no PostgreSQL do
   jogo na inicialização. O servidor valida JWTs Bearer pela chave pública em
   `/api/auth/jwks`, exige o issuer configurado em `BETTER_AUTH_URL` e usa o
   `sub` como identidade autenticada.
5. O servidor lê nomes, e-mails e IDs da tabela Better Auth `"user"` no mesmo
   banco; a conta master continua determinada por `MASTER_EMAIL`. Ao acessar
   uma prefeitura, `x-active-municipality` pode indicar o contexto municipal;
   o servidor confirma que o usuário é o prefeito em exercício e só então
   resolve a conta de jogo municipal.

O retorno OAuth do Google é `/api/auth/callback/google`; a URI precisa estar
registrada no cliente OAuth. `BETTER_AUTH_SECRET` protege as sessões e as chaves
privadas JWT salvas no banco. O servidor usa apenas o provedor Google e não
habilita autenticação por e-mail/senha.

O comando `npm run auth:import-neon-users` importa uma única vez os perfis da
tabela antiga `neon_auth."user"` para `"user"`, preservando IDs e o estado de
verificação do e-mail. Ele usa `AUTH_DATABASE_URL` somente como origem de
migração. O primeiro acesso Google vincula o perfil antigo pelo mesmo e-mail
quando o Google o confirma como verificado; senhas e sessões antigas não são
migradas. Execute a importação antes de disponibilizar o login Google. Depois
disso, o login e as consultas de identidade não dependem mais do Neon Auth.

A aba Prefeitura é visível a todos, mas a permissão para criar ou renomear
Assembleias é validada pelo servidor. O acesso às contas municipais e à
administração de salário mínimo/zonas é validado pelo mandato armazenado no
PostgreSQL. Nunca aceite `isMaster`, IDs de usuário ou validações de
posicionamento fornecidas pelo browser como autoridade.

## Mapa e coordenadas

`WORLD_CONFIG` define os parâmetros usados para regenerar o mesmo mundo no
cliente e no servidor:

| Parâmetro | Valor atual |
| --- | --- |
| Dimensões | 4.000 × 4.000 tiles |
| Semente | `583921` |
| Escala | `0.008` |
| Nível do mar | `0.46` |
| Oitavas | `4` |
| Persistência | `0.5` |
| Lacunaridade | `2` |
| Escala de umidade | `0.006` |
| Densidade de flores | `0.5` |
| Preset | `continents` |

`createMapGenerator` combina campos de ruído determinísticos derivados da
semente para selecionar um tile de água ou terra e suas variantes de bioma.
`TileDefinition.category` é a classificação usada pelas regras de construção;
elas consultam o mesmo gerador tanto na prévia quanto no servidor. Terreno
gerado não é enviado ou salvo tile a tile.

No jogo, `GameMap` converte coordenadas de tela em tiles pela câmera e pelo
tamanho base de 24 pixels por tile. Em zoom distante, usa amostragem por blocos
e cores para reduzir custo; em zoom próximo, mostra as imagens dos tiles.
PixiJS atualiza objetos gráficos em camadas separadas para manter os rótulos
das cidades legíveis em tamanho fixo na tela.

## Cidades e Assembleias

- Uma Assembleia ocupa um footprint de 3 × 3 tiles, centralizado na coordenada
  escolhida.
- Cada cidade controla um quadrado municipal de 303 × 303 tiles, com raio
  inteiro de 151 tiles em cada eixo.
- A área precisa caber no mapa; para o mapa atual, cada coordenada central fica
  entre 151 e 3.848, inclusive.
- Áreas municipais não podem se sobrepor. A regra usa coordenadas centrais e
  não permite diferença menor que 303 tiles simultaneamente nos eixos X e Y.
- Os nove tiles do footprint precisam ser terra e não podem conter estrada ou
  outra Assembleia.
- A prévia verde/vermelha é uma indicação rápida do cliente. O servidor repete
  as validações sob lock transacional antes de inserir.
- A aba Prefeitura e a construção de estradas são acessíveis a todos os
  jogadores autenticados; a criação/renomeação de Assembleias permanece
  restrita à conta master.
- A conta master ou o prefeito em exercício pode abrir o editor de regiões ao
  clicar em uma Assembleia e definir até 100 retângulos urbanos ou rurais por
  cidade, arrastando no mapa. O prefeito precisa acessar a conta municipal para
  editar a cidade.
  Cada retângulo deve ficar dentro dos limites municipais. Regiões do mesmo
  tipo podem se sobrepor; regiões urbanas e rurais não podem compartilhar
  tiles. O servidor repete a validação sob o lock transacional antes de
  substituir a lista persistida.
- Áreas urbanas são mostradas em azul e rurais em amarelo durante a edição ou
  ao selecionar uma categoria correspondente. Artesanais, Comerciais e
  Residências mapeiam à área urbana; Fazendas, Recursos e Indústrias mapeiam à
  rural. No editor municipal, selecionar um retângulo na lista ou clicar nele
  no mapa sincroniza a seleção; a região ativa recebe contorno e realce visuais.
  Ao selecionar uma Escola, o mapa destaca a zona urbana; ao iniciar a
  construção de estradas, destaca ambas as zonas em todas as cidades.
  Cada tile do footprint deve estar coberto por pelo menos uma região do tipo
  exigido; a união de várias regiões do mesmo tipo pode cobrir a construção
  inteira, inclusive quando ela atravessa a interseção delas.
  Todas as categorias são exibidas para jogadores autenticados. O servidor
  aplica o mapeamento de zonas ao posicionar qualquer construção do catálogo.
- Qualquer jogador autenticado pode consultar cidades. `getCities` calcula a
  população, empregados nos estabelecimentos da cidade, vagas ainda abertas e
  salário diário médio ponderado por empregados, além do bem-estar residencial.
  A contagem de empregados também inclui os moradores de residências rurais
  concluídas e ativas com trabalhadores residentes fixos (Chácara, Casa Rural,
  Carvoaria Rural e Ferramentaria Rural); esses trabalhadores não alteram a
  média salarial nem a folha salarial usada pela economia municipal. Quando não
  há vagas, a Assembleia mostra em tooltip a quantidade de moradores ativos
  desempregados:
  população ativa menos empregados residentes alocados e trabalhadores
  residentes fixos ativos, sem incluir trabalhadores temporários.
  A economia é `INTEIRO(100 × gastos residenciais em produtos nos últimos 30
  dias / massa salarial mensal)`, com massa salarial igual a `30 × salário
  médio diário × empregados remunerados`; sem massa salarial, vale zero. As
  cidades são republicadas após mudanças diárias de emprego/população.
- O botão **Consumo** da Assembleia abre `GET /api/cities/:id/consumption`.
  A rota agrega as compras das residências da cidade, divide as quantidades pela
  soma de consumidores para obter médias ponderadas pelo número de consumidores
  de cada residência, no último dia e nos últimos 30 dias. Mostra quantidade
  consumida e desejada por   pessoa; a quantidade desejada efetiva por pessoa é a necessidade básica
  multiplicada pela média ponderada dos benefícios das lojas:
  `necessidade × Σ((A_i / ΣA) × A_i)`. Preços são
  ponderados pelas unidades compradas. Esse total desejado por pessoa é distinto
  da meta operacional de cada loja, que pode exceder a necessidade. O painel
  reaproveita `ConsumptionPanel`; a resposta inclui `baseConsumptionByProduct`
  com a demanda diária configurada por produto, usada nos tooltips dos ícones.
- Cada cidade tem uma conta técnica (`municipality:<city UUID>`) em
  `player_wallets` e uma linha em `municipality_accounts`; essa identidade não
  pode autenticar diretamente. Prefeitos existentes são inicializados como
  Master, com mandato ancorado em 1100, e a carteira municipal recebe o saldo
  histórico da tesouraria. Novas cidades começam com o Master criador como
  prefeito e carteira municipal própria.
- O calendário eleitoral é global e ancorado em 1100: anos 2 e 3 aceitam
  candidaturas, ano 4 aceita votos e o mandato seguinte começa no próximo ano.
  Candidatura exige 25% do patrimônio pessoal na cidade (exceto Master); voto
  exige 10%. Um jogador só pode candidatar-se e votar uma vez por cidade e
  mandato. A eleição escolhe o maior número de votos e desempata pela ordem de
  registro; sem candidatos, o prefeito atual permanece. As transições são
  idempotentes e atualizadas no avanço do relógio e na inicialização.
- O painel da Assembleia consulta `GET /api/cities/:id/governance`, que agrega
  a arrecadação anual de `city_annual_tax_payments` e expõe o estado eleitoral
  sem revelar IDs de conta municipal. Candidaturas e votos são gravados em
  `municipal_candidates` e `municipal_votes`, com uma candidatura por jogador e
  mandato e um voto por eleitor/cidade/mandato.
- **Leis** aparece na Assembleia para Master ou prefeito ativo. `GET` e `PUT`
  `/api/cities/:id/laws` limitam leitura e alteração ao administrador da cidade;
  o servidor valida todos os valores e limites alimentares contra a demanda-base.
  Configurações e estados das leis são gravados em
  `city_assemblies.municipal_laws`; o processamento diário aplica folha líquida,
  transferências da conta municipal, limites de consumo e modificadores de
  bem-estar. A apresentação de proposta debita `P × Cb × 100` e registra a
  despesa no histórico financeiro; o Incentivo ao Estudo cobra diariamente e
  reduz apenas a promoção de dependentes matriculados. Livros Infantis
  Subsidiados cobra `Sm × alunos da Escola I` e acrescenta 1 QA ao ganho do ciclo
  (rateado pelos dias ativos). A Festa Local soma `Sm × 60 × 3.600` ao custo de
  ativação, atrai no máximo um imigrante por dia durante 60 dias se houver vaga
  de moradia e emprego, e respeita intervalo anual entre propostas de ativação.
  O prazo do festival expira por data; a rotina anual também encerra as leis
  territoriais cujo prazo de quatro anos terminou.
- `x-active-municipality` só é aceito quando o JWT pertence ao prefeito cujo
  mandato está em vigor para aquela cidade. Nas rotas de economia, o servidor
  mantém separadas a identidade humana autenticada e a conta efetiva: saldo,
  construções, estoques e registros passam a pertencer à conta municipal. A
  conta só pode construir estradas e edifícios dentro da cidade vinculada.
  Salário mínimo e zonas aceitam Master em contexto pessoal ou prefeito no
  contexto ativo; a conta municipal não pode renomear nem apagar a cidade.
  Ao recarregar com esse contexto, `GameApp` aguarda a sincronização das cidades
  e centraliza a câmera uma vez na Assembleia correspondente.
- Demolir uma Assembleia usa a propriedade `created_by`. Chaves estrangeiras
  removem estradas e residências municipais quando a respectiva cidade é
  apagada.

As dimensões e validações compartilhadas estão em `src/types/city.ts`; não
reimplemente as fórmulas separadamente no React e no servidor.

## Estradas de Terra

- A opção aparece no catálogo da Prefeitura para todos os jogadores autenticados.
- Jogadores não-Master pagam por tile: C$ 100 quando possuem de 0 a 100
  estradas, C$ 200 de 101 a 200, C$ 400 de 201 a 300 e assim sucessivamente,
  dobrando a cada faixa. A conta master constrói gratuitamente. O servidor
  conta somente os tiles inseridos, calcula e debita o custo na mesma transação;
  em caso de saldo insuficiente ou custo além do limite monetário, nenhuma
  estrada é gravada.
- Tiles de proprietários diferentes continuam conectados pela geometria
  ortogonal; o renderizador considera todos os tiles vizinhos sem filtrar dono.
- O jogador clica e arrasta; os pontos entre eventos do mouse são interpolados
  como caminho ortogonal para que o traço não deixe buracos diagonais.
- Cada tile precisa ser terra, estar dentro de uma área municipal e não cruzar
  o footprint de uma Assembleia ou residência. O servidor revalida o trajeto
  inteiro sob lock transacional.
- O limite atual é de 600 tiles por solicitação.
- Cada jogador pode ocupar no máximo 15.000 tiles por cidade e 850.000 no
  conjunto do mundo, somando footprints de construções e estradas próprias.
  O servidor calcula a área persistida sob o mesmo advisory lock usado por
  construções e estradas; movimentos entre cidades também revalidam o limite
  municipal antes de alterar a posição.
- As imagens `public/buildings/roads/grass_dirt1.png` a `grass_dirt11.png`
  representam retas horizontal/vertical (1/2), curvas (3/4/5/6), cruzamento
  de quatro vias (7) e junções em T (8/9/10/11, respectivamente, sem ligação
  sul/norte/leste/oeste). `getRoadAssetIndex` seleciona a peça conforme os
  vizinhos ortogonais; a URL inclui versão de cache para carregar assets novos.
- Os tiles são persistidos individualmente em `road_tiles`; a chave primária
  garante um único tile de estrada em cada coordenada. Cada tile aponta para a
  cidade proprietária e para o jogador que o construiu; a remoção da cidade
  remove suas estradas por cascata. `road_tiles_created_by_idx` dá suporte à
  contagem de estradas por jogador.
- `POST /api/roads` valida a conectividade sob o lock global: para cada cidade
  tocada pelo trajeto, deriva por busca em largura a rede ortogonal ligada aos
  tiles adjacentes à Assembleia e simula o trajeto inteiro antes de gravar.
  Estradas históricas desconectadas permanecem no mapa e continuam disponíveis
  às construções, mas só voltam a integrar a rede válida quando reconectadas.
- No início de cada ano, uma busca em largura separada por cidade percorre as
  estradas a partir da Assembleia e identifica as construções adjacentes à rede
  válida. As demais são desativadas, têm as vagas desejadas zeradas e deixam de
  ter funcionários atribuídos; `all_buildings.road_connected` sincroniza o
  resultado com os clientes. A marca anual em `world_state` e as alterações
  ocorrem na mesma transação sob o lock global.
- Ao construir, a interface apresenta a Assembleia ou os tiles de estrada
  imediatamente como estado otimista enquanto aguarda a API. A resposta
  autoritativa substitui essa prévia; em caso de falha, os tiles temporários
  são removidos e o erro é mostrado ao jogador.
- O modo Demolir abre um painel lateral com um item por tipo de construção
  pertencente à conta, o respectivo ícone e a quantidade. Selecionar um tipo
  centraliza a câmera em uma construção desse tipo e limita os cliques de
  demolição a esse tipo. Estradas aparecem como tipo próprio; ao selecioná-las,
  a interface destaca com `/buildings/marcacao_vermelho.jxl` apenas os tiles
  próprios visíveis. `GET /api/roads/owned` fornece contagens por cidade e,
  quando recebe `cityId`, as coordenadas próprias daquela cidade.
- Sem tipo selecionado, o modo Demolir mantém o clique direto em construções e
  Assembleias. Clicar em um tile de estrada ou arrastar sobre um trecho remove
  os tiles atravessados sem confirmação. O cliente envia o caminho em uma
  chamada; o servidor exclui somente tiles do jogador indicado em
  `created_by`, usa o lock transacional do mundo e publica o novo snapshot de
  cidades e estradas. Pré-visualiza a remoção localmente enquanto aguarda a API;
  em caso de falha, os tiles reaparecem. A demolição de Assembleias continua
  pedindo confirmação.

## Produtos

- `src/types/product.ts` define os 35 produtos atualmente habilitados, com
  unidade de medida (unidade ou litro), peso em kg, espaço em m³ e validade
  padrão em dias. Sal tem 1,2 kg e 0,001 m³ por unidade; vidro tem 30 kg e
  0,01 m³. Validades em anos usam 365 dias por ano; `null` representa validade
  infinita.
- A barra inferior abre o catálogo pesquisável; cada ficha mostra os atributos
  e usa o ícone correspondente em `public/products/`.
- A lista contém os produtos especificados pelo usuário. Ícones adicionais sem
  atributos não são tratados como produtos.
- O catálogo também fornece os parâmetros usados pela deterioração diária dos
  estoques persistidos: queijo dura 1.095 dias (3 anos) e farinha 730 dias
  (2 anos); variações de validade por método de fabricação ainda não são
  modeladas.

As regras, o caminho ortogonal e o mapeamento de imagens estão em
`src/types/road.ts`. Não altere a ordenação dos assets sem atualizar esse
mapeamento e verificar todas as curvas.

## Residências

- A ordem de construção é explícita em `getConstructionMenuDefinitions`:
  Residências (simples, médias e altas, em três tamanhos), Comerciais
  (lojas de arroz, trigo, cevada, batata e milho; Peixaria, Leitaria,
  Açougue; lojas de açúcar, especiarias, vegetais e sal; Padaria, Queijaria,
  Frutaria, Chocolateria), Fazendas (arroz, trigo, cevada, batata, milho,
  leiteira, bovina, cana, vegetais, especiarias, cacau, frutas), Artesanais
  (Pesqueiro, Ferramentaria, Carvoaria, Casa de Engenho) e Indústrias (Armazém,
  Moinho, Fábrica de Pães, Fábrica de Queijo, Fábrica de Chocolate). O painel
  exibe custos em madeira, pedra, ferro e aço quando definidos.
- O catálogo gerado em `src/generated/gameConfig.ts` define nove residências
  urbanas com estrada adjacente, imigração e aluguel. Simples 1/2/3 medem 2 × 2,
  3 × 3 e 4 × 4 tiles; têm capacidade 4/32/128 e apreço local 50/40/30. Seus
  custos são, respectivamente, 60 madeiras/10 pedras/10.000 Work Points,
  300 madeiras/250 pedras/150.000 Work Points e
  1.500 madeiras/1.000 pedras/200 ferro/3.300.000 Work Points. As médias 1/2/3
  mantêm as mesmas dimensões e capacidades, com apreço 70/55/40 e custos de
  90 madeiras/15 pedras/15.000 Work Points, 450 madeiras/375 pedras/225.000
  Work Points e 2.250 madeiras/1.500 pedras/300 ferro/100 aço/4.000.000 Work
  Points. As altas 1/2/3 também mantêm essas dimensões e capacidades, com apreço
  100/80/60 e custos de 180 madeiras/30 pedras/15 ferro/15.000 Work Points,
  900 madeiras/750 pedras/50 ferro/50 aço/225.000 Work Points e
  4.500 madeiras/3.000 pedras/600 ferro/250 aço/4.000.000 Work Points.
- `chacara`, `casa_rural`, `carvoaria_rural` e `ferramentaria_rural` (categoria
  Residências, área rural) são residências produtivas: Chácara, Casa Rural e
  Carvoaria Rural ocupam 5 × 5 tiles; Ferramentaria Rural ocupa 4 × 4. Todas têm
  capacidade quatro, apreço 20, custo 30 madeiras/20 pedras/1.000 Work Points e
  não cobram aluguel. Ao selecionar uma construção, a máscara do mapa segue sua
  zona exigida, mesmo quando a categoria Residências normalmente destaca a área
  urbana. `fixedResidentWorkers` atribui moradores ativos como funcionários
  fixos; dependentes não estudam. A produção diária usa todos os ocupantes para
  calcular Work Points. A renda por morador usa 30% do valor produzido
  teoricamente (`Work Points gerados ÷ Work Points por unidade`), não as unidades
  efetivamente obtidas por chance; isso estabiliza a renda sem alterar produção,
  estoque ou histórico. A Chácara mantém o preço médio local e fallback pela
  metade da renda média da cidade (ou 5); Casa Rural, Carvoaria Rural e
  Ferramentaria Rural usam o menor preço de compra configurado para o produto
  em armazéns/silos concluídos da cidade, limitado ao teto salarial: `300 ×
  salário médio diário ÷ 10` para Madeira, `900 × salário ÷ 10` para Pedra,
  `15,6 × salário ÷ 10` para Ferramentas e `75 × salário ÷ 10` para Carvão.
  Sem ordem de compra, usa-se o preço-base: `100 × salário médio ÷ 10` para
  Madeira, `300 × salário ÷ 10` para Pedra, `5,2 × salário ÷ 10` para
  Ferramentas e `25 × salário ÷ 10` para Carvão. O salário médio usa a média
  ponderada dos empregados e, sem empregados, o salário mínimo municipal. A renda
  é persistida
  em `residence_production_daily_income` (migrada da antiga coluna
  `chacara_daily_income`). A Casa Rural seleciona Madeira ou Pedra e persiste a
  escolha em `selected_stock_product_id`; Carvoaria Rural produz Carvão e
  Ferramentaria Rural produz Ferramentas. Estoque e produção selecionável são
  definidos no catálogo. Os estoques podem ser transportados e vendidos por
  armazéns ligados; a seleção usa
  `PATCH /api/residential-buildings/:id/output-product`.
- `warehouse` (categoria Indústrias, `kind: 'warehouse'`, área rural, estrada
  adjacente) usa o mesmo catálogo/tabela: 4 × 4, até 100 funcionários,
  capacidade de 50 m³ para qualquer produto, 300 madeiras, 60 pedras e 20.000
  Work Points. Sprite `public/buildings/industrial/armazem.png`. As
  configurações por produto (estoque mínimo, estoque máximo numérico ou `MAX`,
  valor e tipo venda/compra) ficam em `warehouse_product_settings` (PK
  `building_id, product_id`, cascata na demolição). `MAX` é armazenado como
  `maximum_stock = NULL` e deixa a capacidade natural em m³ como limite. O
  schema migra configurações antigas: `desired_stock` positivo vira mínimo e
  máximo; zero vira mínimo 0 e máximo `MAX`. `src/types/warehouse.ts` valida os dados no cliente e no
  servidor. O preço médio local soma apenas o estoque ofertável acima do mínimo
  dos armazéns concluídos em até 60 tiles, ponderando pelo volume ofertável. O
  painel filtra produtos e permite uma tentativa imediata de compra pelo mesmo
  planejador de trocas (sem aguardar a rodada automática), sob o lock transacional
  do mundo. Rotas: `GET /api/residential-buildings/:id/warehouse` (qualquer
  usuário autenticado), `PUT` (somente o dono, armazém concluído, um produto por
  chamada) e `POST /api/residential-buildings/:id/warehouse/suppliers` (somente
  o dono, compra imediata respeitando ordem, preço, distância, espaço e Work
  Points). As opções `collector_active`, `supplier_active` e
  `equalization_active` ficam em `warehouse_automation_settings`, com leitura em
  `GET .../warehouse` e gravação por `PUT .../warehouse/automation`, somente pelo
  dono. Estão disponíveis em armazéns e silos e iniciam desativadas. A
  equalização redistribui diariamente os produtos somente entre depósitos
  próprios do mesmo tipo a até 60 tiles: armazéns com armazéns e silos com silos.
  Galpões são equalizados separadamente, apenas entre Galpões. Antes do
  balanceamento normal, depósitos ativos enviam o estoque acima do próprio
  máximo desejável a destinos abaixo do máximo
  desejável e com espaço físico; a rotina preserva o mínimo da origem e respeita
  os limites desejáveis e físicos do destino. O armazém que envia paga os Work
  Points de transporte restantes. Construções desativadas não operam,
  mas seus estoques podem ser drenados por uma equalização ativa, inclusive abaixo
  do mínimo; nesse caso, quem recebe paga o transporte.
- `silo` (categoria Indústrias, `kind: 'warehouse'`, área rural, estrada
  adjacente) ocupa 4 × 4, emprega até 100 pessoas e tem 400 m³ de capacidade.
  Custa 300 madeiras, 60 pedras e 20.000 Work Points. Só armazena Trigo,
  Cevada, Batata, Milho, Arroz, Fruta, Especiarias, Cacau, Cana, Azeitona, Uva,
  Fumo, Algodão e Lã; a restrição também é aplicada a transferências locais/manuais,
  compras e vendas. Sprite `public/buildings/industrial/silo.png`.
- `galpao` (categoria Indústrias, `kind: 'industry'`, área rural, estrada
  adjacente) ocupa 5 × 5, não emprega funcionários e armazena até 400 m³
  compartilhados entre Madeira, Pedra, Ferro e Aço. Custa 300 madeiras, 60
  pedras e 40.000 Work Points. A construção exige um armazém próprio concluído
  a até 60 tiles e cria um vínculo único com o mais próximo; o proprietário pode
  trocar o vínculo pelo painel do Galpão. O transporte diário reutiliza a
  logística do armazém e seus Work Points, gravando o estoque em
  `building_input_stock`. A opção `galpao_collect_active`, editável pelo dono
  em `PUT /api/residential-buildings/:id/galpao-automation`, permite coletar
  ativamente Madeira, Pedra, Ferro e Aço de construções e armazéns próprios
  dentro de 60 tiles do Galpão, além de outros Galpões com coleta desativada.
  Galpões cuja coleta esteja ativa são excluídos como fontes para evitar
  transferências circulares. Se a equalização do Galpão coletor estiver ativa,
  ela tem prioridade e a coleta ativa ignora todos os outros Galpões. A opção
  aparece no painel de informações do Galpão.
  `galpao_equalization_active`, salva pela mesma rota e desativada por padrão,
  equaliza os estoques somente entre Galpões próprios a até 60 tiles; os
  vizinhos não precisam ativar a opção. Quem envia paga pelos Work Points
  restantes do armazém vinculado. Se a origem estiver desativada, o Galpão ativo
  pode retirar todo o estoque, inclusive abaixo do mínimo, e o armazém vinculado
  ao destino paga o transporte.
  O estoque livre de um Galpão desativado também é transferido ao armazém
  vinculado, usando os Work Points restantes e o espaço físico disponível do
  armazém; a rotina é tentada diariamente enquanto o Galpão estiver desativado
  e o armazém vinculado estiver ativo, antes da equalização entre Galpões no
  mesmo ciclo. O saldo que não couber ou não puder ser transportado fica no
  Galpão para uma tentativa posterior e ainda pode ser coletado pela equalização
  ativa de outro Galpão; unidades reservadas por ofertas abertas permanecem
  reservadas no Galpão.
  A coleta usa os Work Points restantes do armazém vinculado, respeita o limite
  agregado de 400 m³ e grava os materiais diretamente no estoque do Galpão. Esse
  estoque é somado ao armazém no painel de Produtos e estoque, que discrimina
  por local no tooltip. O indicador de espaço ocupado nos painéis de detalhes
  e de Produtos e estoque considera somente o estoque e a capacidade próprios
  do armazém. Transferências manuais e vendas
  podem usar os estoques dos Galpões: primeiro saem unidades do armazém, depois
  dos Galpões, preservando o mínimo sobre o saldo agregado. A rota dessas
  unidades precisa caber no raio de 60 tiles pela soma
  Galpão→armazém→destino; Work Points continuam baseados em peso e volume, sem
  sobretaxa por distância. O estoque fica disponível para construções dentro do
  raio do armazém vinculado: antes da coleta ativa, esse armazém também pode
  usar os materiais guardados no Galpão para abastecer as demandas das
  construções produtivas próximas, debitando seus próprios Work Points. O
  abastecimento exclui todos os Galpões para não tentar transferir estoque para
  si mesmo ou para outra extensão de armazenamento. Isso
  independe da opção de coleta ativa. O Galpão não é um armazém comercial; seu
  estoque é oferecido e vendido pelas configurações do armazém vinculado. A
  demolição do armazém ligado é bloqueada até
  trocar o vínculo ou demolir o Galpão. Sprite
  `public/buildings/industrial/galpao.jxl`.
- `shop_rice` (categoria Comerciais, área urbana, `kind: 'shop'`) também usa o
  catálogo e a tabela `all_buildings`: 2 × 2, até 1 funcionário,
  estoque máximo de 5 de Arroz, 10 madeiras e 5 pedras, 5.000 Work Points.
  Exige zona urbana e estrada adjacente; sem moradores nem aluguel. Sprite:
  `public/buildings/commerce/loja_arroz.png`.
- `shop_potato`, `shop_corn`, `shop_barley` e `shop_wheat` (Lojas de Batata,
  Milho, Cevada e Trigo) são lojas urbanas 2 × 2, com até 1 funcionário,
  estoque máximo de 5 unidades e custo de 10 madeiras, 5 pedras e 5.000 Work
  Points. `shop_butcher` (Açougue) tem 1 funcionário, estoque máximo de 5,
  custo de 15 madeiras, 10 pedras e 5.000 Work Points. Vendem,
  respectivamente, `potato`, `corn`, `barley`, `wheat` e `red_meat`, recebem
  estoque do armazém ligado e têm preço editável pelo dono. Os sprites ficam em
  `public/buildings/commerce/loja_batata.png`, `loja_milho.png`,
  `loja_cevada.png`, `loja_trigo.png` e `loja_acougue.png`.
- `farm_rice` (categoria Fazendas, área rural) usa o mesmo catálogo e a mesma
  tabela `all_buildings`: 4 × 4, até 30 funcionários, estoque máximo de
  300 de Arroz, custo de 100 madeiras e 40 pedras, 30.000 Work Points. As
  fazendas de trigo, cevada, batata e milho compartilham dimensão, limite de
  funcionários e custos. A Fazenda Bovina custa 250 madeiras/75 pedras e exige
  125.000 Work Points. Exige
  zona rural, estrada ortogonalmente adjacente (como as casas), não recebe imigrantes e não tem aluguel
  (`PATCH .../rent` só vale para casas). Toda obra e a fazenda concluída têm
  uma área de busca de trabalhadores de 60 tiles de raio a partir do centro
  (`WORKER_SEARCH_RADIUS`, `isWithinWorkerSearchRadius`); a contratação ainda
  não existe. O CHECK de `building_type` é recriado
  de forma idempotente no schema. Sprite: `public/buildings/farms/fazenda_arroz.png`.
- `farm_dairy` (categoria Fazendas, área rural) ocupa 3 × 3 tiles, emprega até
  10 funcionários, guarda até 400 litros de leite, custa 50 madeiras/15 pedras
  e exige 25.000 Work Points. A regra `accumulate` produz 1 litro a
  cada 5 Work Points efetivos, com eficiência mensal de 40%, 100%, 80% e 60%
  nos respectivos trimestres. Seu leite é transferido ao armazém ligado.
  Sprite: `public/buildings/farms/fazenda_leiteira.png`.
- `farm_cane`, `farm_spices` e `farm_vegetables` (categoria Fazendas) usam o ciclo agrícola comum
  em áreas rurais: 3 × 3. Cana custa 100 madeiras/40 pedras/40 ferros e exige
  10.000 Work Points; especiarias custa 200/80/80 e exige 320.000 WP; vegetais
  custa 100/40/40 e exige 110.000 WP.
  Cana e especiarias empregam até 10/50 pessoas, armazenam 2.000 canas/400
  especiarias e têm requisitos diários de 100/5.000 WP, crescimento de seis
  meses, colheita de 25/10 WP por unidade, rendimento de 2.000/600 e eficiências
  sazonais 90/80/100/90% e 100/60/60/60%. Vegetais emprega até 50 pessoas,
  armazena 100 unidades, requer 5.000 WP/dia, cresce por dois meses, colhe a 10 WP
  por unidade, rende até 1.000 e tem eficiências sazonais 20/40/100/80%. O
  excedente da colheita permanece pendente até haver espaço no estoque.
  Sprites: `public/buildings/farms/fazenda_cana.png`,
  `public/buildings/farms/fazenda_especiarias.png` e
  `public/buildings/farms/fazenda_vegetais.png`.
- `farm_fruit` e `farm_cocoa` usam o ciclo agrícola comum em áreas rurais. Ambas
  ocupam 4 × 4 e empregam até 50. Frutas custa 360 madeiras/240 pedras/120 ferros
  e exige 960.000 WP; cacau custa 180/120/60 e exige 480.000 WP. A Fazenda de
  Frutas armazena 1.000 unidades, exige 5.000 WP/dia,
  cresce por 12 meses, colhe a 20 WP/unidade, rende até 1.000 e tem eficiências
  sazonais 100/80/60/40%. A Fazenda de Cacau armazena 400, exige 2.000 WP/dia,
  cresce por 12 meses, colhe a 62 WP/unidade, rende até 400 e tem eficiências
  100/90/70/50%. Sprites em `public/buildings/farms/`.
- As fazendas podem salvar automação e equipes em
  `PUT /api/residential-buildings/:id/farm-automation`. O servidor valida dono,
  fase da construção, meses (1–12) e limites de funcionários do tipo antes de
  gravar meses de replantio e equipes separadas de crescimento e colheita/abate.
  Durante a alocação diária, uma fazenda automatizada sem ciclo inicia outro
  somente se o mês atual estiver selecionado; ciclos ativos não são interrompidos.
  A equipe desejada muda conforme a fase e as configurações são propagadas pelo
  mesmo snapshot de construções. Desativá-la não cancela um ciclo em andamento.
  A equipe de colheita/abate pode ser definida por funcionários fixos, meta
  diária manual de Work Points ou data de término. No modo por data, o servidor
  calcula `ceil(unidades_restantes × WP_por_unidade / dias_ate_o_prazo)` usando
  o rendimento e o total já colhido, divide pelos dias de calendário até o
  próximo dia 1º selecionado e converte a meta em funcionários conforme jornada
  e técnica atuais, até o limite da fazenda. Um prazo no dia atual conta como
  um dia disponível; meses cujo dia 1º passou são ignorados até o próximo ano.
  O modo por data e a meta manual são mutuamente exclusivos, validados também
  pelo servidor e pela constraint de `all_buildings`.
- `shop_fish` (Peixaria) usa 2 × 2 tiles, 2 funcionários, estoque máximo de
  5 peixes, custo de 15 madeiras/10 pedras e 5.000 Work Points; vende 1 unidade
  por 50 WP. `shop_milk` (Leitaria) tem 1 funcionário, 120 litros, custo de 10
  madeiras/5 pedras e 5.000 WP; vende 1 litro por WP. Sprite da Leitaria:
  `public/buildings/commerce/loja_leite.png`.
- `shop_sugar`, `shop_vegetables`, `shop_salt` e `shop_spices` ocupam 2 × 2 e
  empregam até 4 pessoas, com 60 madeiras/40 pedras e 70.000 Work Points.
  Açúcar/especiarias guardam 5 unidades e usam 125 WP/unidade; vegetais/sal
  guardam 25 e usam 20 WP/unidade. Vendem,
  respectivamente, `sugar`, `vegetables`, `salt` e `spices`, abastecidas pelo
  armazém ligado. Seus sprites ficam em `public/buildings/commerce/`.
- `shop_bread` (Padaria), `shop_cheese` (Queijaria), `shop_chocolate`
  (Chocolateria) e `shop_fruit` (Frutaria) são comércios urbanos 2 × 2, com
  até 8 funcionários cada. Custam 180 madeiras, 120 pedras, 60 ferros e
  480.000 WP. Estoques máximos: 350 pães, 35 queijos, 20 chocolates e 6 frutas;
  limites de venda: 3, 26, 54 e 160 WP/unidade, respectivamente.
  Seus produtos participam da cesta avançada e recebem estoque do armazém ligado.
  Sprites em `public/buildings/commerce/`.
- `shop_clothing`, `shop_furniture`, `shop_utilities` e `shop_glass` são lojas
  urbanas 2 × 2, com 12 funcionários, estoque de 5 e venda a cada 300 WP. Os
  produtos recebem estoque do armazém ligado e participam da cesta de bens.
- `farm_sheep` e `farm_cotton` usam a mesma automação e ciclo genérico das
  demais fazendas. Cada regra de colheita está no catálogo gerado; algodão e lã
  também são aceitos pelo Silo.
- `sand_pit`, `steelworks`, `thread_factory`, `textile_factory`,
  `furniture_factory`, `utilities_factory` e `glass_factory` usam as regras de
  produção genéricas (`accumulate`/`batch`) e insumos em
  `building_input_stock`. Os custos de construção aceitam também aço e são
  debitados atomicamente dos armazéns concluídos próximos. As fábricas de
  fiação, têxtil, móveis, utilitários e vidro recebem Ferramentas e compartilham
  a penalidade diária configurada por falta; a fábrica de vidro consome 0,5
  Ferramenta por funcionário/dia. Os insumos genéricos são tratados
  como `input:<produto>` mesmo quando o ID coincide com compartimentos legados
  (`wood_stock`, `iron_stock` ou `charcoal_stock`); assim, a Fábrica de Móveis
  recebe madeira em `building_input_stock`, separada do estoque de madeira de
  oficinas como a Carvoaria. A produção encaminha o consumo ao mesmo
  compartimento configurado, evitando descontar os insumos genéricos também dos
  estoques legados e reverter a etapa diária.
- O preview usa o sprite correspondente com tonalidade verde/vermelha. Toda a
  área ocupada deve ficar dentro da cidade e da zona exigida pela construção
  (urbana ou rural), em terra, sem
  sobrepor Assembleia, estrada ou residência, e deve encostar ortogonalmente
  em pelo menos uma estrada. Cliente e servidor compartilham a regra; o
  servidor revalida sob o lock transacional do mundo.
- O primeiro armazém de cada jogador é gratuito e criado diretamente como
  concluído, sem aguardar Work Points, e recebe no próprio estoque inicial 200
  unidades de Madeira e 100 de Pedra. `player_warehouse_claims` persiste esse
  direito mesmo após demolição e é inicializada para jogadores com armazéns
  existentes. A concessão dos materiais ocorre na mesma transação e somente
  durante a criação do primeiro armazém. Todos os jogadores autenticados podem
  iniciar qualquer construção do catálogo; a conta master mantém a permissão de
  iniciar sem materiais.
  Exceto o primeiro armazém, a construção exige os materiais definidos
  em `ResidenceDefinition.cost` (Madeira, Pedra, Ferro e, quando aplicável, Aço),
  debitados atomicamente dos armazéns e silos concluídos
  do jogador a até 60 tiles do centro do local escolhido; estoques de vários
  depósitos próximos e dos Galpões ligados podem ser combinados. Para jogadores
  comuns, estoque insuficiente rejeita a obra sem débito parcial. Obras regulares são
  persistidas com status `under_construction` e usam
  `public/buildings/em_construcao.png`.
- Toda construção possui `all_buildings.active`, migrado com valor verdadeiro
  para registros existentes. O endpoint proprietário `PATCH
  /api/residential-buildings/:id/active` desativa ou reativa a operação; ao
  desativar, remove atribuições de emprego daquele local e o processamento
  diário exclui a construção da contratação, produção, fazendas, transporte,
  abastecimento e recepção de novos moradores.
- Cada obra recebe 25% da produção diária de Work Points nos quatro checkpoints
  UTC do relógio do jogo (00:00, 06:00, 12:00 e 18:00). O marcador
  `world_state.last_construction_work_period` torna cada período idempotente; uma
  obra iniciada depois de um checkpoint só começa a progredir no seguinte. A
  conclusão ocorre ao atingir o requisito. A conta master também pode dar duplo
  clique na obra para concluí-la instantaneamente; a rota protege essa operação
  e recusa uma obra já concluída. Durante a obra, o limite de vagas é 100; na
  conclusão, o servidor reduz atomicamente `desired_workers` e as atribuições
  existentes ao máximo definitivo do tipo de construção.
- Estradas também consultam os footprints residenciais para impedir que um
  traçado posterior cubra uma casa. No modo Demolir, clicar em qualquer tile
  do footprint de uma residência a remove sem confirmação; o servidor só
  permite a remoção ao autor e publica o novo estado.
- Capacidade limita os moradores e apreço da construção desempata a ordem de ocupação
  quando os aluguéis são iguais; Work Points avançam obras e custos debitam
  materiais. A população é atualizada pela imigração; o consumo das cestas
  básica, intermediária, avançada e de bens é simulado nas lojas e considera
  somente moradores empregados.
- `GET /api/player/resources?x=&y=` agrega Madeira, Pedra, Ferro e Aço dos
  armazéns e silos concluídos do próprio usuário em até 60 tiles do centro da câmera,
  incluindo os estoques dos Galpões ligados a esses armazéns. A
  barra superior atualiza esses totais quando a área muda e em intervalo regular.
- A antiga barra lateral com dados do mundo foi removida. Fora dos modos de
  construção/demolição, clicar em uma residência abre `ResidencePanel`
  (`onResidenceSelect` em `GameMap`); clicar em outro tile a fecha. Concluída:
  ocupantes 0/capacidade (reais, vindos de `occupants`), bem-estar persistido em
  `all_buildings.wellbeing`, técnica calculada por `getWorkerTechnique`, saúde 100
  e felicidade 100 (fixas em `RESIDENCE_STATS`), empregados reais e salário médio
  (`averageIncome`: subquery em `ALL_BUILDING_COLUMNS` somando
  `job_assignments.count × wage` ÷ empregados atribuídos à residência; sem empregados,
  o valor é 0). O bem-estar da prefeitura é a média do bem-estar das residências
  concluídas ponderada pelo número de moradores; sem moradores, o valor é 0.
  Essa média pode ser fracionária e a validação das mensagens do mundo aceita
  valores decimais nesse campo.
  O planejador de vendas usa os
  moradores empregados como consumidores e calcula a renda média por trabalhador
  para a demanda. Em construção: Work Points
  0/necessários, empregados 0/até 100, salário diário (`wage`, C$ por dia
  de trabalho) e carga horária (`workHoursPerDay`, 4–14 h), editáveis só pelo
  criador (`created_by`). O criador também define o aluguel (`rent`, ≥ C$ 0,01,
  com até duas casas decimais, por pessoa) em qualquer status. O
  cliente consulta `GET .../ownership` porque o dono não é publicado no
  WebSocket; o servidor revalida a autoria nos `PATCH` com `parseWorkSettings`
  e `parseRent`.
- Imigração (`src/types/immigration.ts`): a cada virada de dia do relógio do
  mundo (00:00 UTC do jogo), `runDailyImmigration` em `server/index.ts` (chamada
  pelo líder do relógio em `advanceClock`, sob o lock `583921303`) leva 40
  pessoas a cada cidade com menos de 1000 habitantes. Elas ocupam primeiro as
  residências concluídas mais baratas com vaga; empate vai para o maior apreço
  local. `world_state.last_immigration_day` evita repetir o dia (recupera até 30
  dias perdidos). A população da cidade é a soma de `occupants` das residências
  (calculada em SQL em `getCities`; `city_assemblies.population` não é mais
  usada). A cobrança diária do aluguel é processada pelo job das 00:00.
- Emprego (`src/types/employment.ts`): obras e construções concluídas que não
  são residências têm `desired_workers` (0 até 100 durante a obra e 0 até
  `maxWorkers` após a conclusão; padrão 0), `wage` e `work_hours_per_day`.
  Cada cidade guarda `minimum_wage` (padrão C$ 1/dia), visível a todos e
  editável pela conta Master ou pelo prefeito em exercício da cidade. O servidor
  rejeita ofertas fixas abaixo do piso;
  aumentá-lo reajusta na mesma transação os salários menores nas construções
  daquela cidade. Novas construções começam com salário de pelo menos C$ 10 ou
  o piso vigente, o que for maior. A inicialização do esquema também eleva
  salários antigos que estejam abaixo do piso.
  `fixed_desired_workers` mantém o valor fixo editado, enquanto
  `desired_workers_by_work_points` e `desired_work_points_per_day` controlam a
  meta dinâmica. Às 12:00, `runDailyEmployment` recalcula a quantidade
  necessária como `ceil(meta / getDailyWorkPoints(jornada, saúde 100, técnica))`,
  limitada ao máximo da construção. A técnica média atual dos empregados é
  usada; sem empregados, usa a técnica derivada do bem-estar municipal médio
  ponderado pelos moradores (técnica 10 sem população). Para fazendas
  automatizadas, as metas e os modos são persistidos separadamente para
  crescimento/plantio e colheita.
  `wage_by_technique` e `wage_per_technique_rate` persistem a taxa salarial:
  no ciclo diário, o salário é recalculado como taxa × técnica média da
  construção, com técnica 10 sem empregados, respeitando o piso municipal. O
  salário atualizado é persistido antes da folha e novamente após a alocação
  para acompanhar a técnica dos novos empregados.
  `runDailyEmployment` (mesmo lock `583921303`, chamada em
  `advanceClock`) às 12:00 do mundo recalcula do zero `job_assignments`
  (`workplace_id`, `residence_id`, `count`): na primeira etapa,
  `allocateWorkers` percorre as residências por id e considera todas as ofertas
  com vagas no raio de 60 tiles.
  Para cada residência, cada oferta recebe `benefícioᵢ = vagas · bônus · F_H² · salário /
  horas · 60 / (60 + dᵢ)`, onde o bônus é ×5 para 1–4 vagas, ×3 para 5–10,
  ×2 para 11–20, ×1 para 21–40, ×0,9 para 41–100, ×0,8 para 101–300 e ×0,7
  acima de 300; `F_H = 1 − 0,5·(|H−8|/6)²` e `dᵢ` é a
  distância entre os centros da casa e do trabalho. Os moradores são repartidos
  proporcionalmente aos benefícios; o método dos maiores restos garante
  alocações inteiras cuja soma é a população empregável da casa, limitada pelas
  vagas elegíveis. Se uma oferta atingir seu limite, o excedente é redistribuído
  entre as demais; as vagas restantes e os benefícios são recalculados para a
  residência seguinte.
  Ao iniciar uma obra ou salvar suas configurações de trabalho, o servidor também
  tenta contratar imediatamente moradores desempregados ativos em residências da
  mesma cidade e a até 60 tiles. O limite é a parte inteira do total de
  desempregados registrado na primeira avaliação da obra em cada dia, multiplicado
  pela razão entre o salário ofertado e a média regional ofertada; a média
  pondera cada vaga pelo número de vagas e pelo peso de distância já usado no
  apreço de empregabilidade
  (2 até 10 tiles, 1,5 até 30 e 1 até 60), e a razão nunca passa de 100%.
  `all_buildings` persiste, por construção e dia, a população-base do cálculo e
  a quantidade `intermittent_hires_today`; novos ajustes só completam a
  contratação quando o novo limite excede essa quantidade. Ambos são zerados
  quando o dia do jogo muda. As vagas e qualificações continuam respeitando as
  regras normais de alocação.
  À 00:00 o mesmo job debita de cada dono `salário × empregados` em
  `player_wallets` (o dinheiro some; o saldo pode ficar negativo). Para cada
  residência concluída, calcula `occupants × rent`, credita o total ao dono e
  grava moradores, aluguel por pessoa e receita em `residence_rent_history`.
  Como moradores são NPCs sem carteira individual, não há débito pessoal. O
  crédito, o histórico e a folha são transacionais e idempotentes, protegidos
  pelo lock `583921303` e `world_state.last_payroll_day`.
  No primeiro avanço do relógio em um novo ano, `settleAnnualTaxesThroughYear`
  processa os anos pendentes em uma transação idempotente. O imposto sobre
  capital aplica alíquotas progressivas marginais (0% até C$ 1 milhão; depois
  0,5%, 0,8%, 1,2%, 2%, 3% e 5% nas faixas seguintes). O imposto territorial
  aplica o valor por tile de cada faixa até o total ocupado; a maior faixa
  atingida define também a alíquota sobre o lucro líquido do ano completo
  anterior. O lucro segue as categorias usadas no resumo financeiro: vendas,
  aluguéis e comércio entre jogadores, menos compras de produtos e folha.
  A base do imposto sobre capital é somente o saldo positivo em dinheiro na
  carteira do jogador; construções e estoques não entram nessa base. O imposto
  territorial usa os tiles ocupados. O total dos impostos é rateado entre as
  cidades conforme o patrimônio local (construções, estoques e parcela da
  carteira), usando tiles como fallback quando nenhuma cidade tem patrimônio
  positivo avaliado. Cada parcela é debitada da carteira e creditada à
  tesouraria da cidade na mesma transação, mesmo que o saldo do jogador fique negativo. A
  carteira da conta municipal recebe a parcela; as contas municipais são
  excluídas do cálculo de impostos anuais. A conta Master não tem isenção e
  paga os mesmos impostos que qualquer outro proprietário.
  `world_state.last_annual_tax_year` e `annual_tax_settlements` evitam cobrança
  duplicada após reinícios; `city_annual_tax_payments` registra a divisão por
  cidade. Se o processo ficar indisponível durante a virada, a cobrança é
  repetida no próximo avanço do relógio. `GET /api/accounting` também estima
  o imposto da próxima virada com saldo e tiles atuais e o lucro acumulado no
  ano corrente; a previsão é indicativa e pode mudar até a apuração.
  No mesmo job das 00:00, cada obra soma `work_points_done += empregados ×
  getDailyWorkPoints` (`12,5 · H · saúde/100 · técnica_média/10 ·
  fator_descanso`; fator 1,2 em 4 h, 1 em 8 h, 0,8 em 14 h, linear entre eles;
  saúde fixa em 100). A técnica é a média ponderada pelo número de trabalhadores
  das técnicas das residências empregadas; técnica 10 preserva o rendimento-base.
  A mesma fórmula alimenta obras, vendas, produção, fazendas e transporte. A obra
  é concluída automaticamente ao atingir os Work Points necessários.
- Vendas das cestas básica, intermediária, avançada e básica de bens (`src/types/commerce.ts`): lojas cujo catálogo tem
  `kind: 'shop'` e `stockProductId` participam das vendas; incluem arroz,
  batata, milho, cevada, trigo, peixe, carne vermelha, leite, açúcar, vegetais,
  sal, especiarias, pão, queijo, frutas, chocolate, roupas, móveis, utilitários
  e vidros. Todas têm `price` (padrão
  C$ 10, editável pelo dono em centavos via
  `PATCH /api/residential-buildings/:id/price`) e estoque abastecido pelo
  armazém ligado do mesmo dono. No job das 00:00, lojas de produtos por unidade
  têm capacidade definida pelo `salesWorkPointsPerUnit` do tipo de construção
  (WP = empregados × `getDailyWorkPoints`). Quando `dynamic_price_enabled` está
  ativo, antes das vendas o servidor calcula `Vp = min(oferta, demanda potencial)`
  para preços em 80%, 100% e 120% do preço atual, usando a mesma agregação de
  concorrência. Com `Pc` igual ao custo unitário estimado atual do produto em
  `player_product_costs`, calcula `Lp = Vp × (Pv − Pc)`, interpola um polinômio
  de segundo grau e escolhe seu máximo no intervalo amostrado. Às 23:30 do
  horário simulado, o servidor recalcula os preços e os aplica antes das vendas
  das 00:00; `world_state.last_dynamic_pricing_day` e o lock global garantem
  execução idempotente por dia e recuperação se o relógio avançar além do
  horário agendado. A faixa respeita os limites legais do preço; o resultado é
  arredondado a centavos. A opção só pode ser ativada pelo dono se existir custo
  estimado. O tooltip consulta
  `GET /api/residential-buildings/:id/competition?dynamicPricePreview=1`,
  restrito ao dono, usando a mesma lógica com os dados correntes.
  `dynamic_availability_enabled` é a opção mutuamente exclusiva que minimiza
  `Σ (benefício associado da residência - 1)²`, amostrando 80%, 100% e 120% do
  preço atual e escolhendo o mínimo da interpolação quadrática. Também roda às
  23:30, não requer custo estimado, e usa a mesma trava e marcador diário.
  `config/demanda_basica.txt` define as necessidades diárias por trabalhador
  empregado: na
  cesta básica, arroz, trigo, cevada, milho, batata, peixe e carne vermelha
  começam em `0.03`, leite em `1`; na cesta intermediária, açúcar `0.039`,
  vegetais `0.585`, sal `0.1096` e especiarias `0.045`; na cesta avançada, pão
  `0.122`, queijo `0.039`, frutas `0.139` e chocolate `0.0081`; roupas `0.03`,
  móveis `0.036`, utilitários `0.18` e vidros `0.0125` na cesta de bens.
  `commerce_history` fornece os preços e unidades vendidas nos últimos 30 dias.
  `getCityProductAveragePrices` calcula a média ponderada por unidades vendidas,
  por produto e cidade; se ainda não houve venda do produto, usa a média dos
  preços atuais anunciados na cidade. Em cada cesta, produtos sem preço recebem
  uma contribuição estimada pela média das contribuições dos produtos com preço
  naquela mesma cesta; sem nenhum produto precificado, não há estimativa e o
  custo da cesta permanece zero. `RR` é o custo diário por pessoa da cesta básica, `RR2`
  o da cesta intermediária, `RR3` o da cesta avançada e `RB1` o da cesta de
  bens. Para todos os produtos, `Pf = preço local × necessidade
  diária por pessoa`, `Dᵢ = √(60 / (60 + dᵢ))`, onde `dᵢ` é a distância entre
  residência e loja. Na cesta básica, com `Rf` como renda média por trabalhador
  empregado:
  `w = (1 − Pf / RR)^4`, `q = (0,8^w − 1) × Rf`,
  `benefício_erro = 0` se `Rf < Pf`, senão
  `Dᵢ × ((Rf − Pf − q) / RR)^4`, e
  `benefício_ideal = (Rf / RR − 0,125 / RR)^4`.
  Na cesta intermediária, `w = (1 − Pf / (RR + RR2))^3`,
  `q = (0,8^w − 1) × Rf`; o benefício de erro é
  `Dᵢ × ((Rf − Pf − q) / (RR + RR2))^3` somente se
  `Rf > Pf + 1` e `Rf > RR/6 + RR2/3`, e zero caso contrário. Seu benefício
  ideal é `((Rf − 1/6) / (RR + RR2) − 1/180)^3`. Na cesta avançada,
  `w = (1 − Pf / (RR + RR2 + RB1 + RR3))^2`; `q` mantém a mesma fórmula. O benefício
  de erro é `Dᵢ × ((Rf − Pf − q) / (RR + RR2 + RB1 + RR3))^2` se
  `Rf > Pf + 4` e `Rf > RR/6 + RR2/3 + RR3/4`, caso contrário zero; o ideal é
  `((Rf − 1/6) / (RR + RR2 + RB1 + RR3) + 1/17)^2`. Nas cestas básica,
  intermediária e avançada, `benefício_associado = (benefício_erro /
  benefício_ideal)^4`; se o ideal for zero, o associado também é zero. Na cesta
  de bens, `RR_total = RR + RR2 + RB1`, `w = (1 − Pf/RR_total)^3` e
  `q = (0,8^w − 1) × Rf`. O benefício de erro é zero se
  `Rf ≤ RR_total/2`; caso contrário, é
  `Dᵢ × ((Rf − Pf − q)/RR_total)^3`. O ideal é
  `(Rf/RR_total − 1/(6 × RR_total) + 1/17)^3` e o associado é
  `(benefício_erro / benefício_ideal)^6`.
  Os totais são cumulativos: básica `RR`; intermediária `RR + RR2`; básica de
  bens `RR + RR2 + RB1`; avançada `RR + RR2 + RB1 + RR3`; intermediária de
  bens soma `RB2`; nobre soma `RR4`; avançada de bens soma `RB3`; e nobre de
  bens soma `RB4`. Para a cesta nobre e para as três cestas de bens de nível
  superior,
  `w = (1 − Pf/B)^2`, `q = (0,8^w − 1) × Rf` e
  `benefício_erro = Dᵢ × ((Rf − Pf − q)/B)^2`, sem os limites de renda das
  fórmulas antigas. `benefício_ideal = (Rf/B − 3/B)^2` e expoente 4 no
  associado da cesta nobre. A cesta intermediária de bens (tintura, tapete e
  porcelana) usa ideal `(Rf/B − 1/(6B) + 1/20)^2` e expoente associado 8.
  A cesta avançada de bens (artes e jóias) usa ideal
  `(Rf/B − 1/(6B) + 1/100)^2` e expoente associado 5. A cesta nobre de bens
  (raridades) usa ideal `(Rf/B − 1/(6B) − 1/9)^2` e expoente associado 3.
  Para cada produto, as residências são processadas por bem-estar decrescente;
  empates seguem ID crescente. Como estoque e capacidade remanescentes são
  atualizados a cada compra, as residências prioritárias podem consumir esses
  recursos primeiro.
  Os moradores empregados são repartidos entre as lojas do produto em 60 tiles
  na proporção de `benefício associado × oferta efetiva`, sendo a oferta o
  mínimo entre estoque e capacidade de venda restantes. Lojas sem oferta
  efetiva recebem participação zero. O método dos maiores restos garante
  alocações inteiras cuja soma é a população empregada da residência quando há
  peso positivo (`benefício × oferta efetiva`); se a base cumulativa aplicável
  (`RR`, `RR + RR2`,
  `RR + RR2 + RB1`, `RR + RR2 + RB1 + RR3` ou as somas correspondentes até
  `RB2`, `RR4`, `RB3` ou `RB4`) ou todos os pesos forem zero, não há compra.
  A distância define a elegibilidade no raio de 60 tiles e também
  reduz o benefício por `Dᵢ`. A quantidade desejada por loja é `trabalhadores
  alocados × necessidade diária por pessoa × benefício associado`, com
  arredondamento aleatório das frações, e pode exceder a necessidade diária.
  Não há redistribuição de moradores quando
  estoque ou capacidade da loja é insuficiente. Vendas são limitadas pelo
  estoque e capacidade diários; o dono recebe `quantidade × preço`.
  `employed` em `ResidentialBuilding` é calculado por subquery em
  `ALL_BUILDING_COLUMNS` (empregados da construção ou moradores empregados).
  `residence_consumption` registra quantidade, gasto, ocupantes e consumidores
  empregados por residência/produto/dia. Linhas diárias inclusive sem compras
  guardam os dias-consumidor usados na média móvel de bem-estar dos últimos 30
  dias. As APIs usam consumidores para normalizar consumo por pessoa e para o
  custo residencial (`Cb`). Registros históricos sem a contagem de empregados
  permanecem com `consumers` nulo e são excluídos dessas médias por trabalhador.
  A capacidade de venda converte Work Points diários pelos limites
  `salesWorkPointsPerUnit` definidos por construção; `bread`, `cheese`, `fruit`
  e `chocolate` participam da cesta avançada; `clothing`, `furniture`,
  `utilities` e `glass` participam de `RB1`; azeite, tabaco, álcool e vinho
  compõem `RR4`; tintura, tapete e porcelana compõem `RB2`; artes e jóias
  compõem `RB3`; raridades compõem `RB4`.
  O bem-estar residencial (`src/types/wellbeing.ts`) soma a satisfação por
  produto nos últimos 30 dias, limitada a 100% da necessidade: cada básico vale
  12,5; cada intermediário e bem de `RB1`, 6,25; cada avançado ou nobre da
  cesta de consumo, 3; cada bem de `RB2`, 5; cada bem de `RB3`, 4; e cada bem
  de `RB4`, 3 (máximo 200). O excedente de um produto após atender seu próprio
  consumo-base pode cobrir, dentro da mesma cesta, déficits dos demais itens:
  cada duas vezes o consumo-base adicional do doador cobre pontos na proporção
  do valor máximo de bem-estar desse produto. O excedente é distribuído entre
  os déficits proporcionalmente aos pontos faltantes, e a contribuição total
  de cada cesta nunca ultrapassa a soma de seus pontos. Além dessa regra,
  excedentes de pão podem cobrir déficits de arroz, trigo, cevada, milho e
  batata; excedentes de queijo podem cobrir o déficit de leite. Para essas
  substituições especiais, cada 100% adicional da demanda-base do pão ou queijo
  gera até os pontos máximos de bem-estar de um item substituído, distribuídos
  proporcionalmente entre déficits restantes e limitados pelo máximo de cada
  produto. O valor é persistido em `all_buildings.wellbeing`, cuja constraint
  permite 0–200 também em bancos já existentes. `all_buildings.wellbeing_breakdown`
  guarda a pontuação por cesta, o dia do
  cálculo e os efeitos efetivamente aplicados pelas leis de Restrição Alimentar
  e Complementação de Renda. O painel residencial usa esses dados no tooltip de
  bem-estar para distinguir a lei ativa do repasse realmente recebido. A técnica
  residencial vai de 10 a 90; Bn 100, 125, 150, 162, 177, 189, 197 e 200
  correspondem, respectivamente, às técnicas 20, 30, 40, 50, 60, 70, 80 e 90,
  com interpolação linear entre eles. Os limites de técnica mínima e o SQL que
  calcula a média dos trabalhadores usam a mesma escala.
  Para cada loja concluída, o job registra em `commerce_history` o salário dos
  funcionários, gastos efetivamente pagos com produtos, unidades vendidas e
  preço unitário de venda e custo médio ponderado do produto nos armazéns da
  cidade naquele dia. Esse custo fica persistido em `average_unit_cost` para
  preservar o contexto diário. A rotina de validade soma a `units_lost` da mesma
  tabela as unidades perdidas pelo estoque da loja a cada dia. A estimativa de
  receita líquida em **Contábil → Lojas** usa o custo estimado atual do produto
  em `player_product_costs`, multiplicado pelas unidades vendidas e perdidas no
  período selecionado, e subtrai os salários; se houver movimentação sem custo
  estimado, o resultado fica indisponível. O histórico do comércio contém
  somente os dados financeiros e as unidades
  perdidas por validade. Não grava os detalhes do cálculo da demanda; a API
  autenticada de histórico retorna apenas esses dados financeiros.

  ## Configuração editável das regras

  Os 89 arquivos `config/construcoes/<tipo>.txt` são a fonte dos dados do catálogo:
  nome, imagem pública, categoria funcional, zona e requisitos de posicionamento,
  dimensões, custos, Work Points de obra, capacidade de trabalhadores, estoques
  de produtos/insumos, receitas, regras de produção e safras sazonais. Os arquivos
  `config/formulas/consumo.txt`, `trabalho.txt` e `transporte.txt` guardam as
  necessidades e os coeficientes/limites usados pelas fórmulas de cesta, busca e
  alocação de empregos, Work Points e transporte. `config/demanda_basica.txt`
  continua definindo as quantidades diárias desejadas de cada produto.

  Os TXT de construções e fórmulas usam sintaxe JSON, apesar da extensão `.txt`.
  `server/generate-game-config.ts` valida conteúdo, tipos, limites e catálogo e
  gera `src/generated/gameConfig.ts`, ignorado pelo Git. Vite e Node importam o
  mesmo módulo gerado para manter cliente e servidor consistentes. `predev`,
  `prebuild`, `prelint` e `pretest` executam a validação e geração; configuração
  inválida interrompe o comando sem aplicar valores padrão silenciosos. As regras
  matemáticas e o comportamento específico de cada tipo continuam implementados
  em código; apenas dados e parâmetros expostos nos arquivos são editáveis. Novos
  tipos ou comportamentos exigem alteração do código e do validador.

  Não há recarga a quente. Reinicie o processo de desenvolvimento com `npm run
  dev` ou gere um novo build/redeploy de produção para aplicar as alterações.
  `employed` em `ResidentialBuilding` é calculado por subquery em
  `ALL_BUILDING_COLUMNS` (empregados da construção ou moradores empregados).
  Para cada loja concluída, o job registra em `commerce_history` o salário dos
  funcionários, gastos efetivamente pagos com produtos, unidades vendidas e
  preço unitário de venda e custo médio ponderado do produto nos armazéns da
  cidade no dia, persistido em `average_unit_cost` para preservar o contexto
  diário. A deterioração soma `units_lost` ao histórico diário comercial; dias
  anteriores à migração não podem ser reconstruídos. A receita líquida estimada
  em **Contábil → Lojas** usa o custo atual do produto em `player_product_costs`
  para valorar as unidades vendidas e perdidas do período e subtrai os salários.
  O histórico do comércio armazena apenas os dados financeiros diários; os
  diagnósticos detalhados da demanda não são persistidos nem mantidos em cache
  no navegador. A inicialização remove `commerce_history.diagnostics` de bancos
  existentes sem usá-lo para preencher registros antigos de
  `residence_consumption.desired_quantity`. O cálculo e a gravação dos valores
  diários novos de consumo desejado continuam no processamento normal das vendas.
  Receita e lucro/prejuízo são calculados dos dados financeiros.
  Como o abastecimento pelo armazém do mesmo dono é uma transferência interna
  sem cobrança, esse movimento registra C$ 0 de gasto com produto. O histórico
  financeiro conserva até 365 dias para os rankings anuais, quando disponível,
  além dos cinco períodos semanais; só o dono consulta pela rota de histórico do
  comércio. O cache local legado de diagnósticos é removido ao iniciar o
  aplicativo; a
  simulação de contratação consulta o servidor autenticado, que restringe a
  leitura ao dono e calcula com dados completos da cidade sem enviá-los ao
  navegador. A coluna
  `transaction_details` de instalações anteriores não é mais lida ou atualizada;
  os registros existentes expiram junto com o histórico financeiro.
- Produção das fazendas agrícolas (`src/types/farming.ts`): `POST
  /api/residential-buildings/:id/plant` (só dono, fazenda concluída; iniciar ou
  replantar durante o crescimento zera o contador; bloqueado na colheita)
  grava `crop_phase`, `crop_planted_day` (dia do relógio do mundo),
  `crop_ratio_sum`, `crop_days`, `crop_yield`, `crop_harvested`. O job das
  00:00 (antes do transporte) usa as regras específicas da fazenda: arroz,
  batata, trigo, cevada, milho, cana e especiarias crescem por 6 meses;
  vegetais por 2 meses; a fazenda bovina por 24.
  Durante `growing`, soma `min(1, WP do dia / requisito diário)`; no dia de
  colheita/corte a produção é `floor(rendimento máximo · fator do mês do plantio
  · média diária)`. Os requisitos diários, rendimentos, eficiência sazonal e
  Work Points de referência estão em `FARM_CROP_RULES`. Ao colher, o custo
  estimado calcula Work Points por unidade com o fator sazonal do plantio e a
  média observada de mão de obra acumulada no ciclo; o valor diário é gravado em
  `production_history.work_points_per_unit` antes de o estado do cultivo poder
  ser limpo. A fase passa a `harvesting`; a produção é limitada ao espaço livre
  do estoque; ao terminar, o plantio é limpo e um novo pode ser feito.
  `ResidentialBuilding.crop` expõe o estado ao cliente.
- `fish` tem validade padrão de 3 dias e `red_meat` de 30 dias em
  `src/types/product.ts`.
- Consumo das residências: as compras de todos os produtos disponíveis da
  cesta básica (arroz, trigo, cevada, milho, batata, peixe, carne vermelha e
  leite) e da cesta intermediária (açúcar, vegetais, sal e especiarias) das
  00:00 são gravadas em
  `residence_consumption (building_id, product_id, day, quantity,
  desired_quantity, spent, occupants, consumers)` (cascata). A quantidade
  desejada é gravada separadamente da compra efetiva e pode ser reconstruída
  para históricos recentes a partir dos diagnósticos comerciais. As rotas
  `GET /api/residential-buildings/:id/consumption` e
  `GET /api/cities/:id/consumption` retornam valores realizados e desejados por
  pessoa no último dia e como média diária nos últimos 30 dias. Residências
  agregadas na cidade são ponderadas pelo número de consumidores em cada dia;
  os períodos anteriores à disponibilidade de dados desejados aparecem como
  indisponíveis. A rota residencial também retorna
  `wellbeingContributionByProduct` e `wellbeingContributionDetailsByProduct`:
  pontos próprios e pontos que cada produto doador direciona aos itens faltantes,
  além de `wellbeingBreakdown`, com as contribuições por cesta e os ajustes
  legais persistidos no último processamento diário.
  da mesma cesta. O cálculo usa a mesma média móvel de 30 dias do bem-estar
  persistido; o tooltip do ícone mostra ambas as parcelas. Preços médios
  continuam ponderados pelas unidades compradas.
  Jogadores que não são proprietários recebem somente `ResidentialBuildingSummary`
  na sincronização do mundo, sem dados de consumo. Em residências concluídas,
  `Ver consumo da casa` solicita ao servidor, após o clique, o consumo apenas
  do ID selecionado; o proprietário mantém o botão no painel completo.
- Pesqueiro e lojas de peixes/leite/açúcar/vegetais/sal/especiarias (`fishery`,
  `shop_fish`, `shop_milk`, `shop_sugar`, `shop_vegetables`, `shop_salt`,
  `shop_spices`):
  `src/types/fishing.ts`
  concentra as regras puras. O Pesqueiro (categoria Artesanais, `kind: 'fishery'`,
  2 × 2, 40 funcionários, estoque de 300 peixes e 10 Ferramentas, custa
  50 madeiras/15 pedras e exige 25.000 WP. Precisa de área urbana, ao lado de
  estrada e com pelo menos 1 tile sobre água (`requiresWater`;
  erro `not_on_water`; demais tiles podem ser terra). Colunas
  `tool_stock`, `efficiency_penalty` (0–90) e `production_progress` em
  `all_buildings` (migração aditiva em `schema.sql`, que também amplia o
  CHECK de `building_type`). Às 00:00 (`runDailyEmployment`): demanda de
  Ferramentas = 0,05 por funcionário (fração = probabilidade de 1 unidade,
  `rollToolDemand`); atendida se `tool_stock` cobre a demanda (consome), senão a
  penalidade vai a 30% e sobe 10 pontos/dia até 90%; atendida, cai 10/dia
  (`nextEfficiencyPenalty`). Produção: 100 Work Points por peixe, reduzidos pela
  penalidade, com o resto acumulado. As regras `accumulate` usam o custo por
  unidade de `ProductionRule.workPointsPerUnit`. Todas as lojas usam o planner
  compartilhado de vendas; cada uma vende seu `stockProductId`, incluindo as
  lojas de batata, milho, cevada, trigo, carne vermelha, açúcar, vegetais, sal e
  especiarias. Açúcar, vegetais, sal e especiarias têm necessidades configuradas
  em `config/demanda_basica.txt` e participam do cálculo de vendas da cesta
  intermediária. Ferramentas (`tools`) é um produto novo (5 kg, 0,01 m³,
  validade infinita); `planTransfers` leva peixe do Pesqueiro ao armazém e
  Ferramentas do armazém ao Pesqueiro (`Transfer.productId === 'tools'` grava em
  `  tool_stock`). A rota de preço e o histórico financeiro atendem todos os
  tipos em `SHOP_TYPES`.
- Produção leiteira: `getDairyFarmEfficiency` (`src/types/dairy.ts`) aplica
  fatores mensais de 40%, 100%, 80% e 60% à produção diária de `farm_dairy`.
  O produto existente `milk` (litro, 0,001 m³, validade de 7 dias) deteriora
  nos estoques da fazenda, armazéns e lojas pela rotina genérica de validade.
- Recursos e Ferramentaria (`lumber_mill`, `quarry`, `iron_mine` em `kind:
  'resource'`, categoria Recursos, zona rural, ao lado de estrada; `toolmaker`
  em `kind: 'workshop'`, categoria Artesanais, zona urbana). `KIND_CATEGORY` em
  `residence.ts` mapeia kind → categoria. A produção é declarada por
  `ResidenceDefinition.production` (`ProductionRule`: `accumulate`, `chance` ou
  `batch`) e executada por `planProduction` (`fishing.ts`) no bloco diário de
  `runDailyEmployment`, que serve a qualquer construção com `production`.
  Madeireira custa 20 madeiras/5 pedras e exige 35.000 WP; Pedreira e Mina
  custam 60 madeiras/20 pedras e exigem 120.000 WP. Madeireira: 1 madeira/1000
  WP; Pedreira e Mina: 1 pedra/ferro a cada 3000 WP
  (fração = probabilidade); demanda de Ferramentas 0,05 (0,15 na Mina) com a
  penalidade do Pesqueiro. Ferramentaria: armazena 30 carvões e 5 ferros; cada
  lote de 1.000 WP + 5 carvões + 1 ferro = 100 Ferramentas, sem penalidade.
  Ferramentaria e Carvoaria custam 60 madeiras/20 pedras e exigem 120.000 WP.
  Estoques de carvão e ferro são abastecidos pelo armazém ligado (`InputProduct`),
  em `charcoal_stock` e `iron_stock`.
- `salt_gatherer` (categoria Recursos, zona rural) ocupa 2 × 2, emprega até 10,
  guarda 100 sal e 5 Ferramentas, custa 100 madeiras/40 pedras/40 ferros e
  exige 10.000 WP.
  Precisa de estrada adjacente e água adjacente, sem ocupar água. A categoria
  de mapa ainda não distingue rios de outros tiles aquáticos, então qualquer
  água adjacente atende ao requisito. Produz sal pelo modo `chance`: 1 unidade
  por 400 WP efetivos, com fração como chance diária; demanda de Ferramentas
  0,05 por funcionário e penalidade igual à do Pesqueiro. Sprite
  `public/buildings/resources/coleta_sal.png`.
- `sugar_mill` (Casa de Engenho, categoria Artesanais, zona urbana) ocupa 3 × 3,
  emprega até 60, custa 100 madeiras/40 pedras/40 ferros e exige 60.000 WP. Guarda 200
  açúcares, 400 canas, 30 carvões e 5 Ferramentas. Cada lote de 600 WP efetivos
  + 3 carvões + 6 canas produz 1 açúcar; a penalidade por Ferramentas é igual à
  do Pesqueiro. `charcoal_stock` e `sugarcane_stock` são colunas aditivas no
  schema, exibidas no painel, abastecidas pelo armazém ligado e consumidas por
  `planProduction`; a cana nesse insumo também sofre validade de 3 dias. Sprite
  `public/buildings/artisan/casa_de_engenho.png`.
- `charcoal_works` (Carvoaria, categoria Artesanais, zona urbana) ocupa 3 × 3,
  emprega até 20, custa 60 madeiras/20 pedras e exige 120.000 WP. Guarda 100
  carvões, 10 Ferramentas e 30 madeiras (capacidade de insumo definida pelo
  padrão de outras oficinas). Cada lote de 200 WP efetivos e 1 madeira produz
  5 carvões. A demanda de Ferramentas é 0,05 por funcionário/dia, com a
  penalidade do Pesqueiro. Usa os estoques existentes `stock`, `tool_stock` e
  `wood_stock`; o armazém ligado abastece madeira e Ferramentas. O produto
  `charcoal` pesa 5 kg, ocupa 0,015 m³ e não perece. Sprites
  `public/buildings/artisan/carvoaria.png` e `public/products/carvao.png`.
- `flour_mill`, `bread_factory`, `cheese_factory` e `chocolate_factory` (categoria Indústrias, zona
  rural) recebem seus insumos pelo armazém ligado. O Moinho ocupa 3 × 3, emprega
  até 60, custa 100 madeiras/40 pedras/40 ferros e exige 110.000 WP; armazena 100 farinhas e
  até 20 unidades de cada grão elegível, mas só recebe o item selecionado pelo
  dono no painel lateral do Moinho concluído (trigo por padrão). O seletor e sua
  ação de salvar são renderizados independentemente do formulário de preço das
  lojas. Cada 300 WP + 1 grão produz 5 farinhas. Trocar a
  matéria-prima remove o saldo anterior de `building_input_stock`. A Fábrica de
  Pães ocupa 3 × 3, emprega 60, custa 180 madeiras/120 pedras/60 ferros e exige
  480.000 WP, armazena 300 pães/30 farinhas e produz 10 pães por farinha + 200 WP.
  A Fábrica de Queijo ocupa 3 × 3, emprega 200, custa 360 madeiras/240 pedras/
  120 ferros, exige 960.000 WP, armazena 100 queijos/2.000 litros de leite e
  produz 1 queijo por 20 litros + 200 WP. A Fábrica de Chocolate ocupa 4 × 4,
  emprega 40, custa 180 madeiras/120 pedras/60 ferros e exige 480.000 WP e armazena 50 chocolates,
  5 cacaus, 130 litros de leite, 10 açúcares, 100 carvões e 200 Ferramentas.
  Cada 4.000 WP, 1 cacau, 20 carvões, 2 açúcares e 26 litros de leite produzem
  10 chocolates; a penalidade de ferramentas consome 1 Ferramenta por trabalhador
  por dia. Os insumos perecíveis também passam pela deterioração diária. Sprites em
  `public/buildings/industrial/`.
- Comércio entre armazéns (`planWarehouseTrades` em `src/types/logistics.ts`): às
  03:00 e 15:00 (`world_state.last_warehouse_trade_slot`, ex. `2026-01-01T15`,
  garante uma execução por rodada) cada armazém em modo `buy` procura armazéns
  de outros donos em até 60 tiles em modo `sell`. Estoques dos Galpões ligados
  também entram na oferta do armazém: unidades de Galpão só são elegíveis se a
  soma Galpão→armazém→comprador couber em 60 tiles. As vendas debitam primeiro
  o estoque do armazém e depois os Galpões utilizados. O vendedor oferece só o
  que excede seu estoque mínimo, aplicado ao saldo agregado, ao preço dele; o comprador só compra se esse
  preço for igual ou menor que seu valor e recebe até seu estoque máximo numérico ou,
  em `MAX`, até o espaço livre (50 m³). As ofertas mais baratas são atendidas primeiro entre todos os
  fornecedores. O comprador gasta Work Points de transporte (mesma fórmula; cada
  rodada usa até metade dos pontos diários, limitado também ao saldo que resta no
  dia após outras demandas do armazém) e paga ao vendedor (carteira pode ficar
  negativa). Cada troca real grava produto, quantidade, preço unitário,
  comprador, vendedor e dia em `warehouse_trade_history`; as compras/vendas
  imediatas pela rota de fornecedores usam o mesmo registro. Armazéns de uma
  conta municipal não negociam com armazéns pessoais do prefeito atual daquela
  cidade, em nenhuma direção; o filtro também vale para a busca manual de
  fornecedores. `runDailyEmployment`
  grava em `warehouse_payroll_history` os salários efetivamente pagos por cada
  armazém. Os dois históricos são limitados aos últimos 30 dias do relógio do
  jogo; registros anteriores à instalação dessas tabelas não podem ser
  reconstruídos. Pedra exige 30 Work Points por unidade (160 kg, 0,1 m³), contra
  16,25 por unidade de Madeira (50 kg, 0,1 m³).
- Demanda de Work Points do armazém: `logWarehouseDemand` (server/index.ts)
  acumula por dia de jogo, na tabela `warehouse_demand (building_id, day, demand)`
  (cascata), a demanda das transferências locais (00:00) e das compras entre
  armazéns (03:00/15:00 e busca manual, armazém comprador). Rodadas e busca
  manual respeitam o saldo diário restante; nenhuma nova compra é planejada
  quando os Work Points do dia já foram consumidos. `GET .../warehouse` devolve
  `demand {lastDay, last, monthAverage}` (média = soma dos últimos 30 dias ÷ 30);
  a previsão do próximo dia é calculada no cliente (`WarehousePanel`:
  empregados × `getDailyWorkPoints`).
- Câmera: sem botões de zoom/centralizar; zoom pela roda do mouse e movimento
  pelas setas do teclado (`GameApp.tsx`, laço `requestAnimationFrame`, ignorado
  em campos de formulário).
- Vínculos logísticos (`src/types/logistics.ts`): `building_warehouse_links`
  permite ligar uma construção produtora ou comercial concluída a vários
  armazéns/silos concluídos do mesmo dono, a até 60 tiles. O Galpão é a exceção:
  mantém um único vínculo a um armazém (nunca silo), escolhido automaticamente
  pelo menor raio ao ser construído; o dono pode substituí-lo pelo painel. O endpoint
  `PUT /api/residential-buildings/:id/warehouse-link` adiciona um vínculo com
  `{warehouseId}`, remove um vínculo com `{warehouseId, linked:false}` ou limpa
  todos com `{warehouseId:null}`; o servidor valida dono, tipo, status e distância
  sob o lock transacional. `all_buildings.warehouse_id` mantém o primeiro
  vínculo legado e é migrado para a tabela associativa na inicialização. O painel
  da construção lista todos os depósitos conectados. O estoque real fica em `warehouse_stock`
  (`building_id, product_id, quantity`, cascata) e é devolvido por
  `GET .../warehouse` junto das configurações. No job das 00:00 (depois das
  vendas), `planTransfersDetailed` move produção dos ligados para cada depósito
  e abastece comércios/insumos a partir do saldo acima do mínimo. A rotina
  atualiza o estoque das construções entre depósitos na mesma rodada para não
  duplicar envios nem abastecimentos. Só depois de todos os vínculos existentes
  serem processados, o sistema executa primeiro os coletores ativos e depois os
  fornecedores ativos. Dentro de cada fase, silos são processados antes dos
  armazéns; a ordem das fases e as rotinas de Galpões permanecem inalteradas.
  Cada automação considera construções concluídas do mesmo
  dono cujo centro esteja no raio de 60 tiles, inclusive as que não têm vínculo
  com aquele depósito, incluindo residências com produção e produto de estoque
  fixo; atualiza o estado em memória compartilhada entre
  depósitos para evitar recolhas ou abastecimentos duplicados. O coletor
  reutiliza as regras de envio da produção principal e as restrições de produto
  do silo. O fornecedor existe apenas no armazém e reutiliza as regras de
  demanda de estoque e insumos. As duas fases usam somente Work Points restantes
  após os vínculos, respeitam capacidade e espaço, e o fornecedor preserva o
  estoque mínimo configurado. As
  preferências persistem independentemente das configurações por produto. O
  Galpão pode ainda ativar sua própria coleta: na mesma etapa, após os coletores
  dos armazéns, procura construções e estoques de armazéns próprios em até 60
  tiles do Galpão, além de Galpões com coleta desativada. Exclui Galpões com
  coleta ativa para evitar transferências circulares. Se a equalização do
  Galpão coletor estiver ativa, não recolhe de nenhum outro Galpão, deixando a
  redistribuição entre eles prevalecer. Limita os produtos aos materiais de
  construção aceitos e debita os Work Points restantes do armazém único
  vinculado; saques de outro armazém reduzem seu estoque, respeitando o mínimo
  configurado, enquanto a coleta de outro Galpão reduz seu `building_input_stock`.
  A preferência fica em
  `all_buildings.galpao_collect_active`, desativada por padrão. A equalização
  entre Galpões também roda ao fim da etapa diária de transporte e registra os
  eventos no histórico do armazém que pagou os Work Points.
  silo usa capacidade de 400 m³ e sua
  lista restrita de produtos; o armazém comum mantém 50 m³ para qualquer produto.
  A ordem Compra/Venda não bloqueia transferências locais. Cada carga consome
  Work Points do depósito (`100 · m³ + 0,125 · kg`; pontos = empregados ×
  `getDailyWorkPoints`); envios ao depósito fazem upsert positivo e
  retiradas atualizam apenas uma linha existente com saldo suficiente. Os
  deltas são separados antes da persistência para nunca tentar inserir uma
  quantidade negativa, evitando violar `warehouse_stock.quantity >= 0`. Quando
  o produto disponível acima do mínimo
  não cobre a soma dos déficits das construções ligadas, `allocateProportionalStock` divide as
  unidades proporcionalmente ao que falta em cada uma, com arredondamento
  inteiro determinístico; o histórico informa essa distribuição. O que não
  couber por espaço ou Work Points não é transportado, e a produção para o
  armazém tem prioridade sobre o abastecimento. No job diário, construções
  ligadas, estoques de insumos e inventários/configurações dos armazéns são
  carregados em consultas por lote, e alterações de estoque, construções,
  histórico e demanda são gravadas em lotes, em vez de repetir essas consultas
  para cada armazém. A persistência do transporte é atômica no savepoint da
  etapa: construções produtivas e automações de abastecimento são atendidas
  primeiro pelo estoque do armazém; em seguida, a extensão Galpão pode suprir
  déficits produtivos no raio do armazém vinculado, debitando seus Work Points.
  Essa etapa ocorre antes da coleta ativa do Galpão, que usa apenas os estoques
  e Work Points restantes e não bloqueia o uso do estoque já armazenado. O
  abastecimento final do Galpão também usa somente os saldos restantes. A coleta
  ativa também atualiza o saldo em memória dos armazéns de origem para que as
  automações seguintes não reutilizem a mesma carga; falha em uma gravação
  reverte o lote de transporte,
  sem desfazer as demais etapas econômicas. A transferência manual começa
  no painel do armazém por produto, seleciona um destino concluído do mesmo
  dono em até 60 tiles e consulta um limite no servidor. A rota executora volta
  a validar a origem e o destino sob o lock transacional global, respeita o
  estoque mínimo da origem, o limite natural/desejável do destino e os Work
  Points restantes do dia (`gerados - warehouse_demand`). Ela atualiza ambos
  os estoques, registra o movimento no `warehouse_transport_log` e debita os
  Work Points no `warehouse_demand`. Destinos não armazéns só recebem produtos
  para os quais tenham estoque de saída ou capacidade de insumo configurados.
  Insumos genéricos ficam em `building_input_stock`; o Moinho demanda somente o
  produto salvo em `all_buildings.selected_input_product_id`. O Galpão usa essa
  mesma tabela para armazenar os quatro materiais de construção, com limite
  agregado de 400 m³ e distribuição do espaço entre os materiais disponíveis.
  Falhas técnicas na execução retornam uma referência, a etapa e uma categoria
  segura do erro; os logs do servidor associam essa referência ao erro técnico
  completo, sem expor detalhes do banco ao cliente.
- Validade de estoques: não há lotes nem datas de entrada. Às 18:00 do dia do
  jogo, `applyDailySpoilage` calcula para cada estoque perecível a perda
  esperada `quantidade / PRODUCTS.shelfLifeDays`; a parte inteira é removida
  sempre e a fração arredondada estocasticamente para uma unidade. A rotina
  varre o estoque principal de todas as construções que produzem ou vendem um
  produto perecível (fazendas, comércios, construções artesanais, recursos e
  indústrias), os insumos perecíveis em `building_input_stock` e os produtos
  perecíveis em `warehouse_stock` (armazéns).
  `world_state.last_spoilage_day` garante execução única por dia. Estoques
  iniciam a mesma regra imediatamente, sem backfill; produtos de validade
  infinita, como madeira, pedra, ferro e ferramentas, não se deterioram.

## API HTTP

As rotas do mundo, exceto health check e `/api/auth/*`, exigem JWT válido do
Better Auth.

| Rota | Acesso | Função |
| --- | --- | --- |
| `GET/POST /api/auth/*` | Público ou sessão | Fluxos Better Auth, login Google, restauração de sessão, logout, emissão de JWT e endpoint JWKS. |
| `GET /api/health` | Público | Verifica conectividade com PostgreSQL e Redis. |
| `GET /api/me` | Autenticado | Retorna se o usuário é master. |
| `GET /api/performance-logs` | Autenticado | Retorna até 100 medições recentes de etapas globais, armazenadas no Redis por até sete dias. |
| `GET /api/cities` | Autenticado | Retorna população, capacidade total das residências concluídas, empregados (incluindo trabalhadores residentes fixos rurais), vagas abertas, salário médio diário e desempregados ativos para os tooltips da Assembleia. |
| `GET /api/cities/:id/residents` | Autenticado | Retorna os dez grupos agregados da cidade e seus moradores extraordinários, com residência e local de trabalho. |
| `GET /api/cities/:id/governance` | Autenticado | Retorna prefeito/mandato, fase eleitoral, elegibilidade e candidatos da cidade, além da arrecadação anual agregada por ano. |
| `GET /api/cities/:id/laws` | Master ou prefeito ativo da cidade | Retorna as leis promulgadas, a demanda-base dos produtos alimentares, o saldo municipal e estimativas diárias de complementação, custo da Restrição Alimentar e folha por categoria. |
| `PUT /api/cities/:id/laws` | Master ou prefeito ativo da cidade | Valida e persiste as leis municipais; limites alimentares não podem ficar abaixo da demanda-base configurada. |
| `GET /api/cities/:id/import-export-tariffs` | Autenticado | Retorna as tarifas de exportação e importação por produto da cidade. |
| `PUT /api/cities/:id/import-export-tariffs` | Master ou prefeito ativo da cidade | Valida e persiste tarifas individuais por produto, limitadas a 0–30%. |
| `POST /api/cities/:id/candidates` | Jogador elegível | Registra candidatura durante os anos 2 ou 3 do mandato, validando no servidor a participação patrimonial de 25% (Master isento). |
| `POST /api/cities/:id/votes` | Eleitor elegível | Registra um voto durante o ano 4 do mandato; unicidade e participação patrimonial de 10% são validadas no servidor. |
| `GET /api/cities/:id/consumption` | Autenticado | Retorna consumo e desejo médios por consumidor da cidade, ponderados pelas residências, além do preço médio ponderado, no último dia e nos últimos 30 dias; também retorna `baseConsumptionByProduct` com a demanda diária configurada. |
| `GET /api/residential-buildings/:id/consumption` | Autenticado | Retorna histórico de consumo, contribuições de bem-estar por produto e composição por cesta com os efeitos legais do último cálculo. Inclui os custos estimados de cada cesta usados pelo comércio, calculados com a demanda-base e os preços médios municipais do período; o valor fica nulo para residências sem cidade. |
| `GET /api/residential-buildings/:id/local-demand` | Autenticado | Retorna população, vagas e média ponderada pelo número de moradores empregados da contribuição de bem-estar por produto em até 60 tiles, além da soma da demanda potencial, oferta efetiva e preço ponderado das lojas próximas; o bem-estar usa o helper residencial dos últimos 30 dias e o preço `min(oferta, demanda potencial)`. |
| `GET /api/residential-buildings/:id/residents` | Autenticado | Retorna os dez grupos de população da residência e seus moradores extraordinários, com status, escolaridade, QA, idade e local de trabalho; aceita somente residências concluídas. |
| `GET /api/residential-buildings/:id/school-summary` | Autenticado | Para escolas, retorna alunos matriculados, contagem de professores, progresso médio em meses, receita da última diária e data do último processamento. |
| `GET /api/residential-buildings/:id/school-classes` | Autenticado | Retorna por turma o professor (QA), número e QA média dos alunos, meses decorridos desde o início do ciclo, QA já adquirida e tamanho médio da turma. |
| `POST /api/residential-buildings/:id/simulate-school-enrollment` | Dono de escola concluída | Simula, sem persistir alterações, a matrícula prevista com tamanho de turma, QA mínima de aluno e diária informados pelo painel; usa professores atualmente contratados, escolas ativas concorrentes e os mesmos critérios de matrícula diária. |
| `GET /api/wallet` | Autenticado | Cria a carteira sem saldo prévio com C$ 25.000 (idempotente), preserva saldos existentes e retorna `{ balance }`. |
| `GET /api/accounting?days=1\|7\|30&week=0\|1\|2\|3\|4&city=<uuid>` | Autenticado | Retorna relatórios detalhados no período selecionado e o resumo financeiro da semana indicada (0 = atual, 4 = quatro semanas antes), além de funcionários empregados, estimativas atuais do valor da empresa e do estoque e a contagem global de imigrantes pessoais recebidos. A cota de imigração é persistida em `player_wallets.immigrants_received` e limitada a 100 por jogador. `city` filtra todos os relatórios detalhados; omitido, retorna o geral. O resumo patrimonial permanece global e inclui valor total e distribuição por cidade, percentuais e tiles. Para jogadores, inclui a cobrança anual mais recente e a previsão do imposto devido; para a conta municipal, substitui essa cobrança pelos impostos recebidos por contribuinte, a previsão de arrecadação do próximo ano e o balanço semanal das leis municipais. Lojas e construções produtivas incluem funcionários atuais/desejados, jornada, salário e técnica atual/mínima para edição na interface; lojas incluem o preço atual de venda. A aba comercial calcula receita líquida com custos médios diários persistidos; Residências retorna benefício associado e aluguel atual; Escolas retorna matrículas e professores atuais, QA média de alunos/professores ponderada pelas respectivas populações e salários e diárias recebidos no período; Produto agrega estoque, produção, comércio entre jogadores e consumo residencial/industrial, além do custo unitário estimado e de seus componentes de cálculo: Work Points e custo efetivo por Work Point, insumos avaliados pelo custo anterior e ponderação com compras externas. |
| `GET /api/rankings?days=30\|365` | Autenticado | Retorna rankings globais com os 30 primeiros e a posição do jogador atual, se estiver fora do top 30: valor estimado da empresa, área total das construções, quantidade de tiles de estrada, vendas/produção por produto, lucro e investimentos no período selecionado. |
| `PUT /api/residential-buildings/:id/farm-automation` | Dono da fazenda concluída | Valida e salva meses de replantio, meses de prazo e limites de trabalhadores por fase; a equipe de colheita/abate pode seguir um prazo de calendário; desativar mantém as preferências e o ciclo atual, mas interrompe novos plantios automáticos. |
| `PATCH /api/residential-buildings/:id/input-product` | Dono do Moinho concluído | Seleciona trigo, cevada ou milho; descarta o estoque de outro insumo na mesma transação e publica a seleção/estoques. |
| `GET /api/player/resources?x=&y=` | Autenticado | Retorna Madeira, Pedra, Ferro e Aço dos armazéns concluídos do jogador em até 60 tiles das coordenadas validadas, incluindo estoques de Galpões ligados a esses armazéns. |
| `GET /api/residential-buildings/:id/warehouse-log` | Dono do armazém | Retorna `{ days: [{ day, workPoints }], events: [{ day, buildingType, productId, direction, wanted, moved, workPoints, phase, sourceId, sourceType, destinationId, destinationType, sourceStockBefore, sourceStockAfter, destinationStockBefore, destinationStockAfter, reason, errorDetail }] }` do armazém (tabela `warehouse_transport_log`, gravada às 00:00 na etapa de transporte e após transferências manuais, 30 dias; `workPoints` registra o custo da atividade e saldos antes/depois mostram a quantidade física no produto em cada ponta da rota; o tipo da fase diferencia coleta de produção, abastecimento, transferência ao Galpão, coleta ativa e equalização de armazéns com armazéns, silos com silos ou Galpões entre si; eventos antigos sem saldo mantêm esses campos nulos e os Work Points ausentes são calculados pela quantidade movida e fórmula atual; `reason` = `desired_reached`/`no_space`/`no_work_points`/`warehouse_empty`/`insufficient_stock` quando moveu menos que o desejado; erros internos registram etapa e detalhe em `errorDetail`). |
| `GET /api/residential-buildings/:id/warehouse` | Autenticado | Retorna configurações por produto (`minimumStock`, `maximumStock` numérico ou `null` para `MAX`, valor e modo), estoque agregado do armazém e Galpões ligados (`galpaoStock` separa a parcela dos Galpões), preço médio local ponderado pela oferta acima do mínimo e custo estimado unitário (custo do jogador, com média de venda da cidade como fallback); também retorna as opções de automação do depósito. |
| `GET /api/residential-buildings/:id/export-import` | Autenticado | Retorna ofertas abertas de venda e compra de todos os Centros ativos, filtráveis por produto e com expiração no tempo do jogo; para o dono, também retorna estoque vendável dos depósitos próprios concluídos na cidade, preservando o mínimo desejável, Work Points diários disponíveis, a contagem de ordens de compra abertas do Centro e as ordens automáticas abertas por ele. |
| `POST /api/residential-buildings/:id/export-import/offers` | Dono do Centro concluído e ativo | Reserva produtos de armazéns, silos e Galpões próprios da cidade, começando pelos depósitos mais próximos; permite preço e quantidade inteira. A oferta vence dez anos de jogo após a publicação. |
| `DELETE /api/residential-buildings/:id/export-import/offers/:offerId` | Dono do Centro vendedor | Cancela uma oferta aberta e libera as reservas restantes. |
| `POST /api/residential-buildings/:id/export-import/buy-offers` | Dono do Centro concluído e ativo | Publica uma ordem sem reservar dinheiro nem estoque; recebe produto, quantidade desejada, máximo por unidade já com impostos e limite de Work Points do comprador por unidade. Cada Centro pode manter até quatro ordens abertas, com atendimento parcial, e cada ordem vence dez anos de jogo após a publicação. |
| `DELETE /api/residential-buildings/:id/export-import/buy-offers/:offerId` | Dono do Centro comprador | Cancela uma ordem de compra aberta. |
| `POST /api/residential-buildings/:id/export-import/offers/:offerId/buy` | Dono de Centro comprador concluído e ativo | Inicia uma ordem automática para a quantidade escolhida, sem reservar unidades para o comprador. Cada Centro divide seus Work Points disponíveis igualmente entre as ordens automáticas que ainda aguardam tentativa naquele dia; a ordem usa a parcela disponível de ambos os Centros. |
| `POST /api/residential-buildings/:id/export-import/buy-offers/:offerId/quote` | Autenticado | Estima preço, tarifas, transporte e a parcela de Work Points dos dois Centros para a quantidade e preço por unidade informados, considerando as demais ordens automáticas. |
| `POST /api/residential-buildings/:id/export-import/buy-offers/:offerId/fulfill` | Dono de Centro vendedor concluído e ativo | Inicia uma ordem automática de venda para a quantidade e o preço escolhidos. Usa a parcela de Work Points igualmente dividida de cada Centro e repete diariamente, respeitando limite de preço, Work Points máximos por unidade, estoque disponível e capacidade de armazenamento, por até 120 dias. |
| `DELETE /api/residential-buildings/:id/export-import/automatic-orders/:orderId` | Dono do Centro que iniciou a ordem | Cancela uma ordem automática ainda aberta. |
| `PUT /api/residential-buildings/:id/warehouse/automation` | Dono de armazém/silo concluído | Salva `{ collectorActive, supplierActive, equalizationActive }`; as três opções estão disponíveis em ambos os tipos. |
| `PUT /api/residential-buildings/:id/galpao-automation` | Dono de Galpão concluído | Atualiza `collectActive` e/ou `equalizationActive`; o último habilita a equalização entre Galpões. |
| `GET /api/residential-buildings/:id/warehouse-transfer-quote?destinationId=&productId=` | Dono do armazém | Calcula o limite da transferência incluindo estoque do armazém e Galpões ligados; preserva o mínimo agregado, verifica capacidade/estoque desejável do destino e Work Points restantes, e só inclui estoque do Galpão quando Galpão→armazém→destino cabe em 60 tiles. |
| `POST /api/residential-buildings/:id/warehouse-transfer` | Dono do armazém | Transfere `{ destinationId, productId, quantity }` para construção concluída do mesmo dono; recalcula e valida todos os limites no servidor, debita primeiro o armazém e depois os Galpões elegíveis, grava o histórico e publica os estoques atualizados. Work Points não recebem sobretaxa de distância. Erros técnicos retornam `{ error, failureStage, reason, failureReference }`; a referência pode ser localizada nos logs do servidor. |
| `GET /api/residential-buildings/:id/stock-upgrades` | Dono da construção concluída | Retorna os níveis, capacidades, custos de upgrade e valores de downgrade por compartimento; materiais usam custos estimados do jogador com fallback para ofertas de venda em armazéns/silos, mais o salário médio municipal. |
| `PATCH /api/residential-buildings/:id/stock-upgrades` | Dono da construção concluída | Recebe `{ stockKey, direction: "upgrade" \| "downgrade" }`; valida os limites e a propriedade no servidor, cobra o upgrade atomicamente ou impede downgrade que descarte estoque, e publica a capacidade atualizada. |
| `POST /api/residential-buildings/:id/warehouse/suppliers` | Dono do armazém | Executa compras imediatas do armazém especificado pelo mesmo planejador das rodadas automáticas. |
| `GET /api/residential-buildings/:id/production-history` | Autenticado | Retorna `{ days: [{ day, workPoints, produced, transported, efficiency }] }` dos últimos 30 dias (tabela `production_history`, gravada às 00:00 pelas etapas de produção, fazendas e transporte; `transported` conta só envios ao armazém). |
| `GET /api/residential-buildings/:id/commerce-history` | Dono do comércio | Retorna os últimos 30 dias de dados financeiros e unidades perdidas por validade; não inclui diagnósticos detalhados da demanda. |
| `GET /api/residential-buildings/:id/competition` | Autenticado | Para uma loja concluída, retorna lojas concluídas da mesma cidade que vendem o mesmo produto e estão a até 60 tiles, incluindo o nome do proprietário consultado na tabela Better Auth `"user"` ou, para contas municipais, como `Prefeitura de <cidade>`, sem expor IDs. Oferta é o mínimo entre estoque e capacidade diária derivada de trabalhadores/Work Points; benefício médio é ponderado pelos empregados das residências. Também retorna a soma de `(benefício da residência - benefício médio)²` e a soma de `(benefício da residência - 1)²` sobre cada residência concluída no raio, uma vez cada. A demanda potencial distribui consumidores empregados entre lojas elegíveis pelo benefício associado × oferta efetiva, então aplica benefício associado × demanda base diária, preservando frações e sem limitar o resultado pela oferta da loja. O cálculo usa a fórmula compartilhada das compras e preços médios atuais/históricos da cidade. Com `?dynamicPricePreview=1`, somente o dono recebe a cotação do próximo preço dinâmico, baseada no custo estimado do produto; com `?availabilityPricePreview=1`, recebe a cotação por variância em torno de 1, sem exigir custo estimado. |
| `GET /api/master/online-players` | Master | Lista `{ players: [{ id, name, email, connections }] }` a partir da presença no Redis (`userId|uuid`) e da tabela Better Auth `"user"`. |
| `POST /api/master/time-scale` | Master | `{ timeScale }` validado por `isValidTimeScale` (`src/types/worldClock.ts`: 15, 30, 60, 240); avança o relógio com a velocidade antiga, grava `world_state.time_scale` e republica o snapshot. |
| `POST /api/master/grant-money` | Master | `{ amount }` (C$ 0,01 a C$ 1.000.000.000, com até duas casas decimais, `parseMasterGrant`) creditado na carteira do próprio Master; retorna `{ balance }`. |
| `POST /api/master/reset` | Master | Exige `{ confirmReset: true }`; limpa os dados persistentes do mundo, reinicia o relógio, redefine as carteiras de todas as contas para C$ 75.000 e publica o novo estado. As contas/perfis de login permanecem. |
| `POST /api/account/reset` | Jogador não-Master | Exige `{ confirmReset: true }`; apaga construções, estradas, históricos e progresso do jogador, redefine sua carteira para o saldo inicial de C$ 25.000 e publica as alterações. O cliente reinicia o tutorial local no primeiro passo. Residências ocupadas só são removidas se os moradores puderem ser realocados a casas concluídas de outros jogadores; sem capacidade livre, retorna `409 residents_need_housing`. A API recusa a conta Master. |
| `POST /api/cities` | Master | Valida e cria Assembleia/cidade. |
| `PATCH /api/cities/:id` | Master | Altera o nome de uma cidade. |
| `PUT /api/cities/:id/zones` | Master ou prefeito ativo da cidade | Valida e substitui as regiões urbanas/rurais da cidade. |
| `PATCH /api/cities/:id/minimum-wage` | Master ou prefeito ativo da cidade | Atualiza o salário mínimo e reajusta salários inferiores na mesma transação. |
| `DELETE /api/cities/:id` | Criador da cidade | Demole a Assembleia e remove as estradas da área somente quando não há ocupantes, grupos populacionais ou moradores extraordinários na cidade. |
| `POST /api/roads` | Autenticado | Valida conexão ortogonal à Assembleia/rede válida, terreno e ocupação; grava até 600 tiles, aplica também os limites de 15.000 tiles por cidade e 850.000 por jogador (construções + estradas), registra revisões por cidade e publica deltas aos sockets inscritos; tarifa progressiva de não-Masters é debitada atomicamente, Master é gratuito. |
| `GET /api/roads/owned[?cityId=<uuid>]` | Autenticado | Sem `cityId`, retorna a contagem de estradas próprias e uma coordenada de referência por cidade; com `cityId`, retorna as coordenadas dos tiles próprios da cidade para destacar e selecionar demolições. |
| `DELETE /api/roads/:x/:y` | Criador do tile | Demole um tile de estrada sem confirmação; grava a revisão da cidade e publica o delta aos jogadores que a visualizam. |
| `DELETE /api/roads` | Autenticado | Demole os tiles próprios de um caminho de até 600 tiles e publica deltas por cidade. |
| `POST /api/residential-buildings` | Autenticado | Valida os limites de tiles, o estoque e desconta atomicamente Madeira, Pedra e Ferro quando exigido pela configuração (exceto para Master); o primeiro armazém do jogador é concluído e gratuito. |
| `POST /api/residential-buildings/:id/complete` | Master | Conclui uma residência instantaneamente. |
| `DELETE /api/residential-buildings/:id` | Criador da construção | Demole sem confirmação; moradores são transferidos para casas concluídas com espaço e metade dos materiais pagos na obra, arredondada para baixo por material, é devolvida a Armazéns ou Galpões próprios concluídos em até 60 tiles, respeitando o espaço físico e os limites de estoque. Obras Master e o primeiro Armazém gratuito não geram reembolso. Sem capacidade residencial, retorna `409 residence_occupied`; depósitos com estoque reservado por ofertas abertas retornam `409 export_import_stock_reserved`. |
| `GET /api/residential-buildings/:id/ownership` | Autenticado | Informa se o usuário é o criador da construção. |
| `PATCH /api/residential-buildings/:id/work-settings` | Criador; obras e construções não residenciais concluídas | Valida o número fixo de funcionários (0–100 em obras ou 0–máximo após concluídas) ou a meta de Work Points/dia, salário fixo ou C$ por ponto de técnica, jornada (4–14 h) e técnica mínima (10–90); estima a equipe com técnica média atual ou técnica municipal na ausência de empregados e reduz empregados excedentes. Ao salvar uma obra, também tenta a contratação imediata dentro da cota diária persistida. Pode ativar a meta automática máxima para produções artesanais/industriais e armazéns/silos; o servidor atualiza a meta na alocação diária a partir dos insumos ou da demanda de transporte do dia anterior. Para escolas, força jornada de 8 horas e modo de equipe/salário fixos; durante um ciclo ativo, rejeita alteração do número desejado de professores, mas permite ajustar o salário ofertado. |
| `PATCH /api/residential-buildings/:id/school-settings` | Dono da escola | Salva tamanho de turma e QA mínima de alunos/professores; bloqueia mudanças no tamanho enquanto o ciclo estiver ativo, mas permite ajustar a QA mínima dos alunos. |
| `PATCH /api/residential-buildings/:id/school-cycle` | Dono da escola concluída | Inicia ou interrompe o ciclo. Interromper desativa-o e apaga coortes/progresso em andamento e alocações de QA das turmas. |
| `PATCH /api/residential-buildings/:id/price` | Dono de loja ou escola | Atualiza preço de venda ou custo da diária escolar. Para lojas, também aceita `{ dynamicPriceEnabled }` ou `{ dynamicAvailabilityEnabled }`; as opções são mutuamente exclusivas. Habilitar preço dinâmico exige custo estimado do produto em `player_product_costs`; maximizar disponibilidade não exige custo. O preço escolhido é aplicado às 23:30 do horário simulado para as vendas das 00:00. |
| `POST /api/residential-buildings/:id/simulate-hiring` | Dono da construção | Calcula uma prévia de contratação com funcionários fixos ou meta diária de Work Points e salário fixo ou por técnica, usando os dados da cidade no servidor sem expor ao navegador informações privadas de outras construções; para escolas, aplica o QA mínimo configurado e separa candidatos agregados dos extraordinários como na alocação diária. |
| `PATCH /api/residential-buildings/:id/rent` | Criador | Valida e grava o aluguel por pessoa (mínimo C$ 0,01 e até duas casas decimais) conforme a população atual: menos de 1.000 habitantes, até C$ 20; de 1.000 a 2.000, até C$ 40; de 2.001 a 6.000, até C$ 80; acima de 6.000, sem teto populacional, mantendo o teto geral de C$ 100.000. |
| `GET /api/world` | Autenticado | Retorna relógio, dimensões/semente e jogadores online. |

Na inicialização e após mudanças mensais de população, o servidor reduz os
aluguéis já salvos ao limite da faixa atual. O aumento da população não eleva
aluguéis automaticamente.

Falhas de validação são respostas HTTP explícitas; indisponibilidade de banco,
autenticação ou sincronização é registrada e não deve virar uma resposta falsa
de sucesso.

## Persistência e sincronização

`server/index.ts` carrega `database/schema.sql` ao iniciar:

- `world_state` guarda o relógio persistente do mundo, os marcadores de
  processamento diário (incluindo `last_dynamic_pricing_day`) e o período de
  construção mais recente. Ao iniciar o servidor,
  `last_real_at` é redefinido para a hora atual sem alterar `world_time`; assim,
  o relógio fica pausado durante a indisponibilidade e volta a avançar somente
  depois que o servidor retorna. `last_road_connectivity_year` torna idempotente
  a verificação anual de conexão das construções com as estradas.
- `city_assemblies` guarda nomes, centros, métricas, autorias e o salário
  mínimo diário (NUMERIC(12,2), padrão C$ 1); a alteração do piso atualiza
  salários menores em `all_buildings` na mesma transação e acumula
  `treasury_balance` dos impostos destinados à prefeitura.
  `import_export_tariffs` (JSONB) guarda alíquotas de exportação e importação
  por produto, ambas limitadas a 0–30%, com padrão de 10% para cada alíquota
  ausente. `municipal_laws` (JSONB com padrão vazio) guarda os parâmetros
  promulgados por cidade; a aplicação do esquema adiciona as colunas em bancos
  já existentes.
- `municipality_accounts` liga cada cidade a uma carteira técnica, prefeito
  atual e início de mandato; `municipal_candidates` e `municipal_votes` guardam
  eleições por cidade e mandato. Ao iniciar, a migração cria contas para
  cidades existentes, designa o Master como prefeito e transfere o saldo
  histórico da tesouraria para a carteira municipal, sem apagar o registro de
  arrecadação.
- `city_zones` guarda os retângulos municipais, com cascata ao excluir a cidade.
- `road_tiles` guarda uma linha por tile, referência à cidade e autoria.
  `road_city_revisions` e `road_tile_changes` preservam uma revisão por cidade
  e o histórico transacional de inclusões/remoções para sincronizar clientes
  que retornam a uma cidade sem reenviar o snapshot inteiro.
- `player_wallets` guarda o saldo (`balance`, NUMERIC(14,2), pode ficar negativo) por `user_id` (`sub`
  do Better Auth). A carteira é criada com `STARTING_BALANCE` (`src/types/wallet.ts`)
  na primeira chamada a `GET /api/wallet`; o saldo aparece na barra superior
  como `C$ …` e é reconsultado a cada 30 s. Débitos e créditos são aplicados no
  servidor e na mesma transação do processamento diário.
- `annual_tax_settlements` guarda uma cobrança por jogador e ano, com bases,
  alíquotas e valores dos impostos; `city_annual_tax_payments` registra quanto
  de cada tributo foi rateado para cada cidade. O endpoint `GET /api/accounting`
  inclui o patrimônio atual por cidade (empresa, estoque, carteira e tiles) e
  a cobrança anual mais recente.
- `municipal_law_finance_history` guarda por cidade e dia os ganhos do imposto
  sobre salários, os custos dos incentivos, da Restrição Alimentar, da
  Complementação de Renda e do Incentivo ao Estudo, além da apresentação de
  propostas. No Contábil municipal, `GET /api/accounting` agrega
  esses movimentos e as tarifas de exportação/importação registradas em
  `export_import_trades` para a semana selecionada. As tarifas são atribuídas
  às cidades do vendedor e do comprador e ao dia do jogo gravados na negociação.
  O histórico tarifário anterior à adição desses campos não é reconstruído,
  pois não é possível inferir com segurança cidade e dia do jogo pelo horário
  real da transação. O resumo também lista os últimos pagamentos anuais
  recebidos por contribuinte e projeta o rateio do próximo ano com os
  patrimônios, carteiras e lucros atuais.
- O reset do mundo preserva as contas e os perfis de login Better Auth, mas
  limpa cidades, estradas, construções, contadores, históricos, cobranças
  tributárias e dados de classificação do jogo; redefine todas as carteiras para `RESET_BALANCE`
  (C$ 75.000) e o relógio para 1100-01-01 06:00 UTC, escala 1:15. O reset
  individual de jogador remove suas construções, estradas e históricos e
  redefine apenas sua carteira, sem apagar a conta de autenticação. Ambos usam
  uma transação PostgreSQL sob o advisory lock global de estado do mundo; após
  o commit, publicam as alterações por Redis/WebSocket. Não há atributo de
  etapa de jogador no modelo atual; o progresso de jogo é o estado removido.
- Valores monetários usam precisão de centavos (`NUMERIC(...,2)` no PostgreSQL);
  preços, salários, aluguéis, pagamentos, históricos e carteiras aceitam no
  máximo duas casas decimais. O parser do driver converte esses campos em
  números para a API, e `formatMoney` os exibe em pt-BR. O esquema converte as
  antigas colunas inteiras/`BIGINT`/`DOUBLE PRECISION` para `NUMERIC` preservando
  os valores já existentes.
- Ao concluir um comércio, o servidor define o preço inicial pela média dos
  preços atuais de comércios concluídos do mesmo tipo pertencentes ao jogador.
  Se ele ainda não tiver um comércio desse tipo, usa a média do mesmo tipo na
  cidade, considerando todos os jogadores. Sem referência na cidade, o preço
  inicial é C$ 10. A decisão ocorre dentro da transação de conclusão.
- `calculateShopCompetition` reutiliza os cálculos de cestas e benefício
  associado da economia comercial para comparar lojas concluídas do mesmo
  produto. A elegibilidade e o raio de clientes seguem as regras da economia:
  residências e lojas precisam pertencer à mesma cidade e os centros dos
  footprints ficam a até 60 tiles. A oferta estimada não reserva estoque nem
  capacidade; é uma leitura atual do estoque e da capacidade diária baseada nos
  funcionários e Work Points. O benefício médio é ponderado pelos empregados.
  A resposta também inclui a soma dos quadrados das diferenças entre o benefício
  associado de cada residência no raio e esse benefício médio, além da soma em
  torno do centro 1; cada residência entra uma vez, inclusive sem empregados.
  Para a demanda potencial, a participação dos consumidores em cada residência
  usa a mesma ponderação benefício × oferta do planejador de vendas; a demanda
  base por pessoa e o benefício associado geram quantidades fracionadas que não
  são truncadas pela oferta final da loja.
- `all_buildings` guarda tipo, footprint, cidade, status, autoria, estado de
  atividade e resultado da checagem anual (`road_connected`), além de
  horários de início/conclusão, `wage`, `work_hours_per_day`, `desired_workers`,
  `rent`, `occupants`, `price`, `dynamic_price_enabled` e
  `dynamic_availability_enabled` (ambos padrão `false`, migrados com
  `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` e protegidos por uma constraint de
  exclusividade), o bem-estar e seu
  detalhamento JSONB (incluídos com
  `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` em bancos existentes), o estado do
  ciclo agrícola e as preferências de automação das
  fazendas (`farm_auto_planting_enabled`, meses e trabalhadores por fase,
  `farm_harvest_workers_by_end_date` e `farm_harvest_deadline_months`) (colunas
  adicionadas com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, assim como
  `world_state.last_immigration_day`); excluir a cidade
  remove suas residências por cascata.
- O Centro de Exportação e Importação (`export_import_center`) limita-se a um
  por jogador e cidade. `export_import_offers` mantém ofertas globais de venda
  e aceita compras parciais; `export_import_offer_reservations` reserva estoque
  por depósito e preserva o estoque mínimo configurado. `export_import_buy_offers`
  mantém ordens globais de compra, sem reserva antecipada de dinheiro ou produto,
  limita cada Centro a quatro ordens abertas e aceita atendimento por ordens
  automáticas parciais. `export_import_automatic_orders` registra a quantidade e
  o preço aceitos, os dois Centros, o dia da última tentativa e um prazo de até
  120 dias do jogo. A ordem tenta liquidar imediatamente e depois uma vez no
  início de cada dia. Cada Centro divide seu Work Points disponível igualmente
  entre as ordens automáticas que ainda aguardam tentativa naquele dia; ordens
  que não conseguem usar sua parcela liberam o saldo para as próximas. Cada
  parcela recalcula Work Points, estoque, espaço,
  tarifas e saldo, sem reservar previamente o restante da quantidade anunciada.
  A tentativa diária é processada depois da rotina de emprego, que executa o
  processamento econômico e o transporte de cargas do dia.
  Ordens pendentes são canceladas quando a oferta se esgota ou vence, quando o
  jogador as cancela ou quando atingem 120 dias. O preço máximo da ordem de
  compra é por unidade e inclui a tarifa de importação; o limite de Work Points
  por unidade aplica-se ao transporte do Centro comprador. Tanto ofertas de
  venda quanto ofertas de compra do mercado expiram dez anos depois da publicação
  segundo `world_state.world_time`, não o relógio real; ofertas de venda antigas,
  sem a data histórica de publicação no tempo do jogo, recebem prazo de dez anos
  a partir da migração. Produtos perecíveis ainda
  deterioram: perde-se primeiro o estoque não reservado; se necessário, a
  reserva e a quantidade restante da oferta diminuem, e uma oferta esgotada é
  cancelada com liberação das demais reservas. A API impede mover ou demolir
  depósitos com reservas e mover ou demolir Centros com ofertas ou ordens
  automáticas abertas. `export_import_trades`
  guarda a referência opcional à oferta de venda ou de compra, valores, tarifas
  e custos de Work Points por trecho, além do dia de jogo e das cidades do
  vendedor e comprador no momento da negociação, preservando o
  histórico mesmo quando construções relacionadas são removidas. O transporte
  do vendedor é depósito→Centro vendedor; o do comprador é Centro vendedor→
  Centro comprador e Centro comprador→depósito. Cada trecho custa a demanda
  normal da carga multiplicada por `teto(distância em tiles / 60)`. Cada parcela
  é entregue no depósito elegível mais próximo que comporte aquela parcela.
  A consulta do mercado também retorna, ao vendedor, a quantidade disponível por
  depósito e o custo unitário estimado do produto, permitindo exibir antes da
  publicação uma estimativa de transporte baseada no plano de reserva por
  proximidade; essa estimativa não é debitada até ocorrer a venda.
  A rota de orçamento de compra reaproveita as validações de destino e Work
  Points, mas reverte a transação sem efetuar débitos ou movimentar estoque. Um
  jogador só pode comprar a própria oferta por um Centro de outra cidade.
  Nessa autocompra, o débito líquido da carteira é apenas a soma das tarifas
  de exportação e importação; o preço da mercadoria não é debitado e creditado
  de volta à mesma conta.
  Tarifas só incidem entre cidades: exportação é descontada do vendedor,
  importação é acrescida ao pagamento do comprador, e ambas são creditadas às
  tesourarias municipais. O Work Point diário de cada Centro deriva dos
  funcionários alocados, jornada e técnica média; as compras debitam os custos
  do vendedor e do comprador atomicamente com cada parcela da ordem.
- `resident_population_groups` guarda os totais por residência, status e
  escolaridade, enquanto `extraordinary_residents` persiste pessoas
  individualizadas, seus locais de moradia/trabalho e o marcador do fundador.
  A migração inicial é idempotente por cidade e ano de jogo, respectivamente;
  demolições e reset de conta realocam moradores a casas concluídas com vagas.
  A demolição é recusada se não houver espaço suficiente; o reset de conta
  também é recusado nesse caso para não apagar habitantes.
- `school_student_progress` persiste coortes de alunos, escola e turma atuais,
  QA dos alunos/professor e compatibilidade com progresso legado;
  `school_cycle_teachers` registra QA por turma;
  `school_cycle_class_progress` persiste o início do ciclo, meses/dias
  decorridos, alunos-dia, QA pessoa-dia e a última data processada por turma;
  `school_daily_history` guarda matrícula, professores e receita por escola e
  dia. Na migração, os alunos das turmas existentes são preservados e o novo
  progresso começa quando houver professor e alunos na primeira alocação. As
  configurações, o estado do ciclo e os limites de QA ficam em colunas migradas
  com `ADD COLUMN IF NOT EXISTS` em
  `all_buildings`.
- `residence_rent_history` registra, por residência e dia, moradores, aluguel
  por pessoa e receita gerada. `building_payroll_history` guarda despesas
  salariais diárias para todas as construções; o esquema migra salários
  históricos disponíveis de lojas e armazéns. Novos históricos de aluguel e de
  salários de outras construções começam com esta atualização.
- `production_history` guarda a produção diária por construção. A aba
  **Produção** combina essa tabela com `building_payroll_history`; **Residências**
  combina população/capacidade atuais com a receita de
  `residence_rent_history`. O endpoint contábil restringe os relatórios ao dono
  autenticado e filtra os relatórios detalhados pelo período selecionado (1, 7
  ou 30 dias, incluindo o dia corrente). O resumo usa semanas de sete dias
  ancoradas no dia atual do jogo e mantém até 365 dias de históricos financeiros,
  quando os dados históricos estão disponíveis.
  Valor empresarial e estoque usam os custos unitários estimados atuais do
  jogador em `player_product_costs`, com fallback para preços médios anunciados
  nos armazéns quando não houver uma estimativa. Essa valoração integra o
  patrimônio por cidade, usado no rateio dos impostos entre cidades, e as
  participações patrimoniais usadas para elegibilidade eleitoral; não compõe a
  base do imposto sobre capital, calculado apenas sobre o saldo monetário da
  carteira do jogador.
- `production_input_history` registra os produtos efetivamente consumidos por
  construções produtivas e alimenta o consumo industrial da aba **Produto**.
  `inventory_spoilage_history` registra por dia as perdas por validade nos
  estoques de armazéns, insumos e demais construções; o estoque principal das
  lojas continua registrado em `commerce_history.units_lost`. A aba **Produto**
  combina essas fontes e detalha no tooltip as perdas de lojas, armazéns e
  demais locais, além de somar as vendas das lojas. Perdas fora das lojas
  anteriores à criação do histórico não podem ser reconstruídas. A busca de
  produtos é filtrada no cliente pelo nome.
  `product_cost_history` conserva estimativas unitárias por jogador/produto/dia,
  e `player_product_costs` guarda o valor mais recente. O custo combina Work
  Points e salário do dia, insumos avaliados pelo custo do dia anterior e
  compras externas pelo preço efetivamente pago; produção própria e importações
  são ponderadas pela quantidade. O uso do dia anterior impede ciclos de
  dependência no mesmo dia. O histórico começa com esta atualização; períodos
  anteriores não podem ser reconstruídos. Insumos sem estimativa anterior
  contribuem como custo zero até que seu próprio custo seja estimado.
- `building_footprint_catalog` mapeia o tipo de construção à sua área em tiles;
  `player_rank_metrics` mantém o total por jogador. Na inicialização, o servidor
  preenche o catálogo, recalcula os totais sob lock de `all_buildings` e só então
  instala o trigger de inserção/remoção que mantém esses totais atualizados.
  `player_investment_history` registra valores assinados de construções e
  upgrades de estoque; demolições e downgrades reduzem o total. A migração remove
  a antiga constraint de valor não negativo. `leaderboard_history_metadata`
  marca quando começou o rastreamento de investimentos. Os registros financeiros
  são retidos por até 365 dias; períodos anteriores ao início dos históricos não
  são reconstruíveis.
- O schema Better Auth (`"user"`, `"session"`, `"account"`, `"verification"` e
  `"jwks"`) reside no PostgreSQL do jogo e é atualizado por `getMigrations` na
  inicialização. A tabela antiga `neon_auth."user"` só é lida pelo comando de
  importação; não participa do runtime.

### Faixas dos impostos anuais

As faixas são progressivas: capital e tiles dentro de cada intervalo são
tributados pelo valor da própria faixa. A alíquota sobre lucro incide sobre
todo o lucro líquido positivo do ano completo anterior.

| Capital tributável | Alíquota marginal |
| --- | ---: |
| Até C$ 1.000.000 | Isento |
| C$ 1.000.000–5.000.000 | 0,5% |
| C$ 5.000.000–40.000.000 | 0,8% |
| C$ 40.000.000–100.000.000 | 1,2% |
| C$ 100.000.000–400.000.000 | 2% |
| C$ 400.000.000–1.000.000.000 | 3% |
| Acima de C$ 1.000.000.000 | 5% |

| Tiles totais do jogador | Custo marginal por tile | Imposto sobre lucro |
| --- | ---: | ---: |
| 0–300 | Isento | 0% |
| 300–600 | C$ 100 | 0% |
| 600–1.200 | C$ 200 | 0% |
| 1.200–2.000 | C$ 400 | 0% |
| 2.000–4.000 | C$ 1.000 | 0% |
| 4.000–8.000 | C$ 2.000 | 0% |
| 8.000–12.000 | C$ 4.000 | 0% |
| 12.000–16.000 | C$ 8.000 | 0% |
| 16.000–32.000 | C$ 16.000 | 1% |
| 32.000–64.000 | C$ 32.000 | 3% |
| 64.000–90.000 | C$ 50.000 | 7% |
| 90.000–120.000 | C$ 100.000 | 15% |
| 120.000–160.000 | C$ 150.000 | 25% |
| 160.000–250.000 | C$ 200.000 | 35% |
| 250.000–350.000 | C$ 300.000 | 55% |
| 350.000–500.000 | C$ 400.000 | 65% |
| 500.000–700.000 | C$ 500.000 | 75% |
| 700.000–850.000 | C$ 600.000 | 90% |

As transações que alteram geometria usam o advisory lock do mundo
(`583921303`) para serializar validações que dependem do estado atual. O lock
deve ser mantido para novas operações conflitantes no mesmo mapa. `ON DELETE
CASCADE` liga a vida das estradas à da cidade.

Redis exerce três funções:

1. Um sorted set com expiração registra conexões WebSocket e a contagem de
   jogadores online.
2. Uma chave curta com `SET NX` e expiração elege a instância que avança o
   relógio, evitando que cada processo de servidor o incremente em duplicidade.
3. Canais Pub/Sub distribuem snapshots, atualizações de cidades/construções e
   mudanças de estradas entre processos; cada processo retransmite as mensagens
   a seus próprios sockets. Os deltas de estrada são publicados somente aos
   sockets inscritos na cidade corrente do viewpoint.
4. A lista `valdora:world:performance-logs` mantém até 100 medições globais,
   com expiração de sete dias, acessível ao botão **Log** por usuários
   autenticados. Os registros incluem duração, tempo acumulado das consultas
   PostgreSQL, espera por lock, quantidade de consultas, contagens de entidades
   e sucesso/falha; não incluem SQL nem dados pessoais.
5. Hashes Redis por hora registram mensagens WebSocket entregues por categoria
   (snapshot, atualização do mundo, sincronização de estradas por cidade e
   diagnósticos comerciais), bytes UTF-8 do payload, conexões aceitas,
   reconexões concluídas, tempo acumulado de socket e pico simultâneo amostrado
   a cada dez segundos. Expiram após oito dias; o endpoint
   autenticado `/api/performance-logs` retorna as últimas 24 horas junto dos
   logs existentes. As métricas contam payloads de aplicação, não overhead de
   WebSocket/TLS ou bytes medidos pelo provedor.

O servidor mede as etapas de alocação de empregos, folha e aluguel, vendas,
produção, fazendas, transporte, imigração e publicação. O tempo de consulta é
medido como duração observada no cliente PostgreSQL; o tempo restante é uma
diferença aproximada e pode incluir cálculo e outras esperas, não somente CPU.

O WebSocket `/ws` exige JWT. Ao conectar, o servidor envia o snapshot e as
cidades; construções são sincronizadas depois que o cliente envia `road_view`
com o tile central da câmera e a cidade municipal que o contém. O servidor
consulta somente as construções dessa cidade para a resposta ao jogador:
outros proprietários recebem resumos públicos (tipo, número, posição,
proprietário e situação), enquanto cada jogador recebe os dados completos
somente das próprias construções. Os nomes de proprietários vêm do perfil de
usuário ou, para uma conta municipal, do nome da prefeitura e da cidade.
Ao conectar pelo modo municipal, o WebSocket valida a cidade com o mandato do
usuário autenticado e usa o ID da conta municipal para decidir propriedade e
acesso aos detalhes, sem alterar a identidade pessoal usada para presença.
Assim, as construções da prefeitura aparecem como próprias nesse modo,
incluindo a etiqueta com o nome da prefeitura. Alterações posteriores são
enviadas como deltas da cidade visível; ao mudar de cidade, o cliente descarta
a lista anterior.
Para detectar mudanças em dados privados sem transferi-los ao servidor de
aplicação, a consulta global de sincronização retorna os campos públicos e um
hash calculado no PostgreSQL; os campos completos são consultados separadamente
apenas para o dono, na cidade atual ou para IDs alterados.

Na primeira visita,
o servidor consulta e envia somente as estradas dessa cidade. `road_city_revisions`
e `road_tile_changes` guardam cada alteração na mesma transação que modifica
`road_tiles`; ao revisitar ou reconectar na mesma sessão, o servidor envia as
mudanças desde a revisão conhecida. Novas alterações são distribuídas por
Pub/Sub apenas aos sockets que estão vendo aquela cidade. O cliente mantém as
estradas de cidades visitadas em memória, aplica inclusões e remoções por tile
e solicita nova sincronização se detectar uma lacuna de revisão. Uma recarga
da página começa sem cache local e recebe um snapshot da cidade inicial.

Para cidades e construções, clientes compatíveis recebem deltas
`{ type: "world_delta", revision, cities?, buildings? }` com entidades
inseridas/alteradas e chaves removidas; clientes antigos continuam recebendo
atualizações completas `{ type: "cities", cities, roads?, buildings }`. A
revisão global é sequencial e compartilhada via Redis entre instâncias. O
servidor usa um lock Redis para serializar publicações e cargas iniciais, e não
publica deltas quando o estado persistido não mudou. Clientes antigos que ainda
não anunciam `roadSync=city-v1` recebem snapshots globais de estradas até
recarregarem a versão atualizada.

Snapshots contêm hora do jogo, hora do servidor, velocidade, mapa e jogadores
online. `src/game/worldClient.ts` valida mensagens e reconecta com atraso
exponencial limitado; `src/GameApp.tsx` aplica os deltas ao estado local. A URL
marca conexões aceitas após a primeira como reconexões para a telemetria, sem
registrar tokens ou IDs de jogadores. O painel **Log** mostra contagens e bytes
estimados por tipo, conexões simultâneas e horas-socket por hora UTC. Também
agrupa consultas PostgreSQL por identificador derivado do SQL parametrizado,
mostra frequência e estima o tamanho JSON das linhas retornadas em uma janela
de 24 horas. A estimativa exclui o protocolo PostgreSQL; valores de parâmetros
não são armazenados. Cada aba é uma conexão; reconexões registradas são as que
completaram a autenticação e o handshake. Conexões e tráfego são agregados no
Redis entre instâncias.
Depois das 00:30 UTC do relógio do jogo, o líder publica uma sincronização
completa de cidades e construções para todos os jogadores conectados,
permitindo reparar o estado local sem reiniciar a sequência de revisões.
As estradas usam revisões por cidade e não fazem parte dessa publicação.
`last_full_world_sync_day`
em `world_state` registra a publicação por dia; o lock transacional da linha
evita duplicatas entre instâncias e a marcação só é gravada após o Pub/Sub ter
aceitado a mensagem.
O nome do criador é obtido da tabela Better Auth `"user"` e aparece no painel de detalhes.
Cada construção recebe um número sequencial por dono e tipo, mantido em
`player_building_counters` e persistido em `all_buildings.building_number`.
Na inicialização, instalações existentes recebem números por data de criação;
demolições não reutilizam números. O cliente formata esses números em algarismos
romanos (`getResidentialBuildingName`) no painel descritivo. O nome do criador é
obtido da tabela Better Auth `"user"` e aparece no painel de detalhes. A etiqueta de uma
obra do próprio jogador mostra a ETA calculada com os Work Points diários da
equipe e o tempo restante até os próximos checkpoints de seis horas, convertidos
pela velocidade atual do relógio global; a contagem é atualizada localmente a
cada segundo. Sem
estrada válida, a etiqueta verde mostra **Sem estrada** com a mesma formatação
de **Sem mão de obra!**; esse estado tem prioridade sobre as outras etiquetas.
Sem trabalhadores, a etiqueta informa **Sem mão de obra!**. Lojas sem funcionários
mostram a mesma etiqueta e formatação. Construções produtivas sem estoque local
suficiente para os insumos obrigatórios de um lote e lojas sem produtos em
estoque mostram **ALERTA**; nas lojas, essa etiqueta é usada quando há mão de
obra. Construções produtivas (fazendas, recursos, construções artesanais,
indústrias e residências rurais produtivas) também mostram **ALERTA** quando
a penalidade por falta de ferramentas passa de 70% ou o estoque do produto de
saída atinge sua capacidade, calculada para o produto selecionado e o nível
atual do estoque. Construções inativas exibem **Desativada**; quando coexistem
com falta de estrada ou alerta, as etiquetas são empilhadas para preservar
todas as condições. Nos demais casos, a etiqueta mostra o nome do jogador. A
partir do zoom 3 (de 6), uma segunda etiqueta abaixo identifica o tipo de
construção. O servidor envia a cada socket apenas um
booleano de propriedade para controlar as etiquetas; o ID interno do
proprietário é removido antes da transmissão ao navegador. **Visualizar** no
painel contábil centraliza a câmera e seleciona a construção pelo ID recebido.

## Variáveis de ambiente

Configure valores localmente em `.env.local` e no painel do serviço de produção.
Não documente valores, tokens ou URLs privadas aqui.

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão do servidor com PostgreSQL/Neon. |
| `AUTH_DATABASE_URL` | Origem temporária do comando `auth:import-neon-users`; não é usada pelo servidor em runtime. |
| `REDIS_URL` | Conexão com Redis/Render Key Value. |
| `BETTER_AUTH_URL` | Origem canônica pública do servidor e issuer dos JWTs (sem caminho). |
| `BETTER_AUTH_SECRET` | Segredo estável do Better Auth, com pelo menos 32 caracteres. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Origens adicionais permitidas, separadas por vírgula; inclui a origem Vite no desenvolvimento. |
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth Google. |
| `GOOGLE_CLIENT_SECRET` | Segredo do cliente OAuth Google. |
| `MASTER_EMAIL` | E-mail da conta Google importada que pode criar Assembleias e usar ferramentas administrativas. |
| `PORT` | Porta HTTP/WebSocket fornecida pelo host; padrão local 3001. |

O cliente OAuth deve permitir a origem de `BETTER_AUTH_URL` e o callback
`<BETTER_AUTH_URL>/api/auth/callback/google`. `.env.local` e `.env.*` são
ignorados pelo Git; preserve essa proteção.

## Verificação após mudanças

Na pasta do aplicativo:

```powershell
npm.cmd run lint
npm.cmd run build
```

`lint` executa o TypeScript do cliente e do servidor. `npm test` executa os testes focados das regras geométricas de zonas, estradas
e residências. Para operações de banco/sincronização, verifique também que a
API retorna erros apropriados e que os clientes recebem o estado persistido
atualizado.

## Limites e próximos passos já conhecidos

- A população cresce e decresce mensalmente por residência; bem-estar municipal,
  emprego e economia são agregados a partir dos dados persistidos.
- O catálogo habilita casas, armazéns, fazendas agrícolas e leite, lojas de
  arroz, peixe e leite, pesqueiro, recursos e ferramentaria para todos os
  jogadores autenticados. Custos de materiais de construção ainda não são
  debitados; obras progridem por Work Points e a conta master pode concluí-las
  instantaneamente.
- O estado de cada cidade/estrada é consultado e enviado integralmente na
  sincronização atual; crescimento grande do mundo pode exigir paginação ou
  atualizações incrementais.
- O editor de mapa procedural continua no código, mas não está ligado ao fluxo
  de entrada atual.

- Obras e economia diária: o relógio avança as obras em quatro períodos por dia com `advanceConstructionPeriod` (employment.ts); a folha das obras também é liquidada em quatro parcelas de 25% às 00:00, 06:00, 12:00 e 18:00, com o último intervalo absorvendo diferenças de arredondamento. Impostos salariais e incentivos municipais das obras acompanham cada parcela; construções concluídas mantêm a folha diária à meia-noite. Vendas, produção, fazendas e transporte rodam às 00:00, cada etapa sob seu próprio SAVEPOINT (`runStage`). Os silos precedem os armazéns em cada fase de transporte; Galpões mantêm suas fases atuais, e as ordens automáticas dos Centros são tentadas após a rotina econômica diária. Se uma etapa econômica falhar, as demais e a folha são preservadas, com o erro registrado pelo nome da etapa. O transporte continua isolando falhas por armazém.
- Em residências com trabalhadores fixos, a obra usa os funcionários alocados enquanto está em construção; moradores ativos só são considerados trabalhadores fixos após a conclusão.
- Métricas do processamento diário: as etapas de economia, alocação, imigração, mudanças de residência, crescimento populacional e publicação registram duração, consultas PostgreSQL, espera pelo lock, contagens globais de residências/locais de trabalho/lojas/armazéns e status; a lista Redis tem limite de 100 registros e expira após sete dias.
- Sincronização diária: a partir de 00:30 UTC do relógio do jogo, uma mensagem completa de cidades e construções é publicada pelo Redis para os jogadores conectados, no máximo uma vez por dia. As estradas não fazem parte dessa mensagem; usam revisões e deltas por cidade. A atualização não recarrega a página; `worldClient.ts` aplica o estado recebido.
