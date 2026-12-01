<p align="center"><img src="docs/images/logo.png" width="128" alt="Ícone do Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Português (Brasil)** · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — um editor de vídeo leve para macOS para cortar, refinar e finalizar · by pathcosmos

**Junte vários vídeos, corte o que não precisa, coloque música no lugar do som original, ajuste as cores automaticamente e codifique — tudo em uma só tela, em um editor de vídeo leve para macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=baixar&style=for-the-badge" alt="Baixar a versão mais recente"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Baixar a versão mais recente (.dmg)</a></b><br>Mac com Apple Silicon · macOS 13 ou posterior · assinado com Developer ID e notarizado pela Apple · gratuito (MIT)</p>

Na página da release, baixe `Dadumi_<version>_aarch64.dmg` em **Assets**. O ffmpeg já vem no app, então não há mais nada para instalar. Para a instalação e as permissões pedidas na primeira execução, veja [Instalação e primeira execução](#instalação-e-primeira-execução).

O Dadumi foi feito para o trabalho repetitivo de transformar "muitos arquivos gravados → um vídeo pronto para publicar", como gravações de viagem ou de direção. Os passos que você repetiria toda vez em um editor pesado — criar um clipe composto, cortar, apagar a faixa de voz, juntar músicas e ajustá-las à duração do vídeo, correção de cor automática, adicionar à fila de renderização — se resumem a alguns cliques.

![Janela principal do Dadumi](docs/images/main.jpg)

> Esquerda: modo de saída, lista de clipes (incluindo compostos) e lista de músicas · Centro: pré-visualização com correção de cor e uma única linha do tempo (faixas de vídeo e de música) · Direita: ajustes de saída e fila de codificação
>
> As capturas de tela mostram a interface em coreano. O app pode ser exibido em 16 idiomas — veja [Idioma](#idioma).
>
> Este README foi traduzido das versões em coreano e em inglês e ainda não foi revisado por um falante nativo.

---

## Visão geral

| O que você fazia (em um editor comum) | No Dadumi |
|---|---|
| Colocar os arquivos na linha do tempo e agrupá-los em um clipe composto | Solte os arquivos e eles são unidos em ordem; "Tudo em Composto" os transforma em um só clipe |
| Cortar com a lâmina, apagar e depois fechar o espaço | Corte com `B` e pressione `Delete` — o trecho seguinte avança automaticamente |
| Agrupar em um composto de novo | Use "Criar Composto" de novo e os trechos divididos são unidos |
| Apagar a faixa de voz original | Por padrão, o som original é removido e só a música é usada. Você também pode manter o som original e mixá-lo com a música (com controle de volume) |
| Juntar músicas e cortá-las na duração do vídeo | A música preenche o vídeo na ordem da lista ou em ordem aleatória (repetindo se necessário) e é cortada no fim do vídeo; escolha uma música inicial; fade-in e fade-out |
| Clicar no botão "Auto" de correção de cor | Uma correção fixa por clipe (arquivo ou composto), 6 estilos |
| Exportar cada arquivo separadamente | Modo de saída "Um por clipe" — um vídeo por clipe com a mesma música e os mesmos ajustes |
| Adicionar à fila de renderização e codificar | Adicionar à Fila → codificação por hardware, com a qualidade ajustada automaticamente para cada vídeo |

---

## Recursos

### 1. Edição — uma única linha do tempo

- Os arquivos de vídeo adicionados são unidos em ordem em uma linha do tempo. Mude a ordem dos clipes com ↑ ↓ na lista.
- **Lâmina (`B`)**: divide o trecho no indicador de reprodução.
- **Apagar fechando o espaço (`Delete`)**: ao apagar o trecho selecionado, os trechos seguintes avançam para tocar logo em seguida.
- **Cortar um intervalo (`I` / `O`)**: marque um início e um fim e apague só esse intervalo de uma vez.
- **Aparar trechos**: arraste qualquer uma das pontas de um trecho para mudar sua duração.
- **Tira de miniaturas**: cada trecho na faixa de vídeo mostra pequenas imagens das suas cenas (a faixa fina no topo mantém a cor do arquivo). Passe o mouse sobre a linha do tempo para ver, logo acima, a cena e o tempo daquele ponto; isso também aparece enquanto você arrasta, para você saber onde está antes de o original em 4K acompanhar. As imagens são criadas em segundo plano, em duas etapas, quando você adiciona um arquivo. Primeiro, as **partes usadas pela linha do tempo** (mais 5 segundos ao redor de cada trecho) recebem cerca de 40 imagens por arquivo, saltando direto para esses tempos (15–25 segundos por arquivo, mesmo para um original 4K de 30 minutos em um cartão SD). Quando todos os arquivos terminam essa etapa, o arquivo inteiro é lido em ordem para gerar uma imagem a cada 2 segundos (só os quadros-chave são lidos: cerca de 1 segundo por minuto de 4K no SSD interno, mais de 20 minutos para um original de 30 minutos em cartão SD). As imagens aparecem assim que ficam prontas, e os pontos que ainda não têm imagem mantêm a barra simples na cor do clipe. Se você esticar um trecho para uma parte sem imagens, essa parte volta a ser criada primeiro. As imagens prontas ficam guardadas na pasta de cache do app (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) para aparecerem na hora da próxima vez. As que ficarem 60 dias sem uso, e o que passar de 1 GB, são removidas quando o app abre.
- **Clipe composto**: agrupa os trechos escolhidos (mesmo de vários arquivos) ou a linha do tempo inteira em um só clipe. Ele aparece como uma linha na lista à esquerda e é movido, removido e corrigido em cor como uma unidade. Dividir e apagar dentro dele continuam funcionando, e usar "Criar Composto" de novo une os trechos divididos. É uma junção definitiva para a codificação, por isso **não pode ser desagrupado** (só um composto que você acabou de criar pode ser desfeito); o Dadumi explica o que vai mudar e pede confirmação antes.
- **Modo de saída**: com dois ou mais clipes, escolha acima da lista à esquerda entre **Juntar em um** (a linha do tempo inteira como um vídeo) e **Um por clipe** (um vídeo por clipe com a mesma música e os mesmos ajustes). Ele é salvo no arquivo do projeto, e "Adicionar à Fila" cria as tarefas desse jeito. Cada tarefa da fila mostra de qual projeto veio e como (em Um por clipe, qual clipe é).
- Clique em um trecho para selecioná-lo, `Shift`/`⌘`-clique para selecionar vários e clique com o botão direito para abrir um menu.
- Desfazer / Refazer (`⌘Z` / `⇧⌘Z`).

![Tira de miniaturas na linha do tempo e prévia da posição](docs/images/timeline-preview.jpg)

> Cada trecho na faixa de vídeo mostra uma tira com as cenas daquele ponto (faixa com a cor do arquivo no topo, o composto selecionado contornado em branco), com a faixa de música e sua forma de onda abaixo. A cena e o tempo (0:55.21) sob o ponteiro do mouse aparecem logo acima da linha do tempo

### 2. Música — substitui ou se mistura ao som original, ajustada à duração

![Painel de música e linha do tempo](docs/images/music.jpg)

> Ordem aleatória com uma música inicial (música 1), a ordem real de reprodução (1 → 2), igualação de volume por música (LUFS), o aviso de que a música 2 é cortada em 4:09 e a música 3 não é usada, e a faixa de música com formas de onda na linha do tempo

- Por padrão, o som original do vídeo é removido e só a música é adicionada. Ative **Manter som original do vídeo** para manter o som original e mixá-lo com a música; defina o volume de cada um entre 0–200% (clique duas vezes em um controle deslizante para voltar a 100%). Você também pode manter só o som original, sem música. As partes de arquivos originais sem som são preenchidas com silêncio.
- As músicas são unidas na ordem da lista e, se a música for mais curta que o vídeo, ela **se repete a partir da primeira música para preenchê-lo** (dá para desativar).
- **Aleatória**: com duas ou mais músicas, escolha "Ordem da lista / Aleatória". A ordem aleatória mistura todas as músicas uma vez por rodada, então todas as outras tocam uma vez antes de uma música voltar, e a mesma música nunca toca duas vezes seguidas (com uma só música, ela se repete). A ordem embaralhada é salva no projeto, então a linha do tempo, as informações e o resultado codificado coincidem, e o painel de música mostra a ordem real de reprodução. "Embaralhar de Novo" cria uma nova ordem. Com o modo de saída "Um por clipe", cada vídeo recebe uma ordem diferente. O corte na duração do vídeo funciona do mesmo jeito que na ordem da lista.
- **Música inicial**: o botão "Início" em cada música escolhe a música que toca logo no começo. Seja na ordem da lista ou aleatória, o vídeo começa com essa música e o resto da primeira rodada é preenchido com as outras (a música inicial não volta logo em seguida). A partir da rodada seguinte, a música inicial se repete como qualquer outra.
- A música é cortada onde o vídeo termina. O início recebe um **fade-in** e o fim um **fade-out**, cada um com sua própria duração em segundos (padrão: fade-in 0 s · fade-out 3 s). Os trechos de fade aparecem mais escuros na faixa de música da linha do tempo.
- Ative **Igualar o volume de cada música** para medir o volume de cada música e levar todas a -16 LUFS. A lista mostra quanto cada música é aumentada ou reduzida, e os picos altos nas músicas aumentadas são limitados para não distorcer (até +15 dB).
- Se a música for mais longa que o vídeo, o painel de música informa **qual música é cortada e em que momento** e quais músicas não são usadas (cada música é marcada com "Cortada em …" ou "Não usada"). Se for mais curta, informa quantas rodadas ela se repete ou, com a repetição desativada, quantos segundos de silêncio sobram no fim.
- A faixa de música abaixo da linha do tempo mostra até onde vai cada música e sua **forma de onda (volume)**. Uma música que é cortada tem uma linha laranja na ponta direita. As formas de onda levam alguns segundos para serem criadas na primeira vez e depois ficam salvas.
- Quando você adiciona música, **a reprodução da pré-visualização também a toca**: as músicas colocadas na faixa de música da linha do tempo tocam nos seus lugares, com os mesmos fades, o mesmo volume da música e a mesma igualação de volume por música da codificação. Se o som original for removido, você ouve só a música; se for mantido, ouve os dois mixados. Sem música, você ouve o som original. (Ajustes acima de 100% são reduzidos juntos na pré-visualização para manter o equilíbrio; a limitação de picos só existe no resultado codificado.)
- **Ouvir músicas na lista de músicas**: o botão ▶ em cada música toca só aquela música desde o início. Só uma música toca por vez (clicar em outra interrompe a primeira), e clicar de novo (■) interrompe a reprodução. O botão fica desativado para músicas cujo arquivo está ausente.
  - **Barra de progresso**: abaixo da música em reprodução, você vê a forma de onda inteira, a parte já tocada e o tempo (`0:14 / 2:30`). Clique na barra para pular para aquele ponto.
  - **Ouvir o corte**: a música que é cortada quando o vídeo termina tem um botão "Ouvir o corte em 0:30". Ele toca a partir de 10 segundos antes do corte (ou do início do fade-out, se for mais longo), com o mesmo fade da codificação, e para no corte. A barra marca o corte com uma linha laranja e escurece o que vem depois. Assim você confere na hora se a última música não termina de um jeito estranho.
  - **Volume igualado**: com "Igualar o volume de cada música" ativado, cada música toca no seu nível igualado. Um player não passa de 100%, então, se alguma música precisar ser aumentada, todas são reduzidas na mesma proporção e as diferenças entre as músicas ficam iguais às da codificação.
  - **Separado da pré-visualização**: ouvir na lista pausa a pré-visualização principal, e reproduzir a pré-visualização interrompe a lista, então as duas nunca se sobrepõem.

![Ouvindo uma música na lista de músicas](docs/images/music-listen.jpg)

> Ouvindo onde a música 2 é cortada: o botão Parar e a barra de progresso com forma de onda (linha branca = posição 4:02, linha laranja = 4:09, onde o fim do vídeo a corta, escurecida depois disso)

### 3. Cor — correção automática analisada por clipe

![Comparação de estilos de cor](docs/images/color-compare.jpg)

> Uma cena de direção com céu azul comparada entre o original e os 6 estilos, renderizada com os mesmos filtros da codificação. "Sugerido" escolheu Dia Claro para este arquivo. Como o modo de saída é "Um por clipe", você pode escolher onde aplicar (só este arquivo / tudo)

- Quando você adiciona um arquivo, o Dadumi mede a faixa de brilho, o brilho médio e a saturação em vários pontos e monta uma **correção fixa** (contraste, brilho, saturação) para esse arquivo. Ela não oscila de uma cena para outra e tem limites contra correção excessiva. **Um clipe composto usa uma única correção que pondera as medições dos seus arquivos pelo tempo de uso de cada um.**
- **6 estilos**: Sugerido (automático) · Natural · Padrão · Vívido · Dia Claro · Noite. "Sugerido" escolhe Noite para clipes escuros (não aumenta o brilho, o que reduz o ruído), Dia Claro quando o céu azul aparece claramente na parte de cima do quadro e Padrão para o resto.
- **Dia Claro**: aumenta a saturação dos azuis e azul-celestes e escurece um pouco, deixando o céu profundo e intenso e as outras cores um pouco mais vivas. Processa só os planos de crominância, então é quase tão rápido quanto o Padrão.
- **Janela Comparar Estilos de Cor**: renderiza o quadro atual em cada estilo com os mesmos filtros do codificador e os mostra lado a lado. Com "Um por clipe", você escolhe onde aplicar: só este arquivo (composto) / os clipes dos trechos selecionados / tudo. Com "Juntar em um", aplica a tudo (o ajuste do projeto).
- **Estilos por clipe**: quando o modo de saída é "Um por clipe", você pode definir um estilo para cada clipe (arquivo ou composto) na lista à esquerda ou usar a sugestão. Com "Juntar em um", é usado um só estilo para que a aparência do resultado não fique misturada, e por clipe só dá para escolher "Sem correção" (estilos definidos por clipe anteriormente aparecem na lista e podem ser removidos).
- Também há suporte a intensidade (0–100%), "Pré-visualizar correção" no player e LUTs 3D externas (`.cube`).

### 4. Codificação — aceleração por hardware e qualidade automática

![Fila de codificação](docs/images/queue.jpg)

> Três tarefas adicionadas com "Um por clipe": cada tarefa mostra de onde veio (projeto · Um por clipe n/3 · clipe), o progresso, o tempo restante, o tamanho estimado, se está dividida para codificação em paralelo e o resultado da qualidade automática (VMAF 93.9, meta atingida)

- **Por padrão, a saída tem a mesma resolução e a mesma taxa de quadros do original** (taxas fracionárias como 60000/1001 são mantidas como estão). Você pode mudar para 4K, 1080p, 720p ou outra taxa de quadros se precisar.
- **Qualidade automática (padrão)**: usa o codificador HEVC (10-bit) por hardware do Apple Silicon. Quando uma tarefa começa, o Dadumi faz codificações de teste de algumas partes do vídeo e encontra ajustes que atingem a qualidade desejada usando a **pontuação de qualidade VMAF**. Níveis de qualidade: Equilibrada (VMAF 93, limite médio de 60 Mbps) / Alta qualidade (VMAF 96, limite de 90 Mbps).
- Outros modos: **Taxa de bits fixa** (H.265/H.264, hardware/software) e **Software em 2 passagens (x265)**.
- **Fila de codificação**: empilhe várias tarefas e elas são processadas uma após a outra **quando você pressiona "Iniciar Codificação"** (adicionar uma tarefa não a inicia, e a fila para de novo quando tudo termina). Quando há tarefas esperando para começar, a aba mostra "N aguardando". Progresso, tempo restante, tamanho estimado do arquivo, pausa, cancelamento, notificação ao terminar, Mostrar no Finder. A fila é restaurada quando você reabre o app.
- **Aceleração por hardware**: a decodificação do original também roda em hardware (VideoToolbox), e o codificador por hardware roda no modo que prioriza a velocidade (medido em M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Pular o redimensionamento desnecessário**: quando um arquivo é adicionado, são lidos sua faixa de cores (limitada/completa), a proporção de pixel e a rotação. Se um clipe já tem o tamanho da saída e está confirmado como faixa limitada, pixels quadrados e sem rotação, ele é codificado sem scale/pad. Se algum valor for desconhecido (inclusive em arquivos de projeto antigos), a cadeia completa roda como antes. A imagem é a mesma (todos os 300 quadros idênticos em uma saída 10-bit de faixa limitada); originais de câmera são de faixa completa, então isso não se aplica a eles.
- **Continua codificando enquanto você está fora**: o Mac não entra em repouso durante a codificação (a tela pode se desligar), e a fila passa para a próxima tarefa mesmo com a tela desligada.
- **Escolha automática de velocidade**: durante a verificação do sistema, o Dadumi mede a vazão do decodificador e do codificador por hardware deste Mac (cerca de 20 s) e a salva como perfil do dispositivo. Quando você adiciona uma tarefa, o perfil e uma rápida análise do original (cerca de 2 s) decidem em quantas partes (1–3) a linha do tempo é dividida para codificação em paralelo, e a velocidade real das tarefas concluídas é lembrada para a próxima vez. Em tarefas de 5 minutos ou mais, o Dadumi mede a velocidade da codificação dividida no próprio original em vez de estimá-la (cerca de 8 s). Métodos com a mesma qualidade são usados automaticamente quando são pelo menos 15% mais rápidos; métodos que mudam o resultado (qualidade automática → taxa de bits fixa) são oferecidos em uma janela de escolha quando são bem mais rápidos.
- **Regra de nome de arquivo**: `{name}`, `{project}`, `{file}`, `{date}` (data de gravação tirada de um nome de arquivo como `VID_20261004_…`), `{today}`. Se o nome já existir, é acrescentado `_2`, `_3`….
- O Dadumi analisa o chip, os núcleos, a memória e os codificadores disponíveis deste Mac e aplica **ajustes recomendados** automaticamente.

![Janela de escolha de velocidade](docs/images/speed-plan.jpg)

> Ao adicionar à fila, o tempo estimado de cada método é mostrado com base em medições feitas neste Mac. O método mais rápido com a mesma qualidade é o padrão, e os métodos que mudam o resultado são sinalizados

### 5. Projetos e proteções

- **Arquivos de projeto (`.dadumi`)**: salve o estado da edição, a música e os ajustes de saída e abra-os de novo depois. Lista de projetos recentes. Arquivos `.minicut` do nome anterior (MiniCut) continuam abrindo.
- **Salvamento automático**: mesmo sem salvar, o último estado da edição é mantido, para você continuar quando reabrir o app.
- **Originais ausentes**: se um arquivo original sumiu porque uma unidade externa foi desconectada ou o arquivo foi movido, ele é marcado e "Revincular…" permite indicar o novo local. Um arquivo bloqueado pelo macOS não aparece como ausente; ao abri-lo, o app diz onde permitir o acesso.
- **Verificação dos arquivos de projeto**: ao abrir um arquivo de projeto, os caminhos dos originais (só caminhos absolutos), as taxas de quadros e os ajustes de saída são verificados, para que um arquivo de projeto recebido de outra pessoa não consiga inserir outros comandos no processamento de vídeo (ffmpeg).
- **Predefinições**: salve os ajustes de saída e a lista de músicas com um nome.
- **Proteção do arquivo de saída**: durante a codificação, o Dadumi grava em um arquivo temporário (`.part`) e só o renomeia para o nome final se tudo der certo. Mesmo que o app seja forçado a encerrar, os processos do ffmpeg e os arquivos temporários que sobraram são limpos. Sair durante a codificação pede confirmação.

### 6. Verificação do sistema

![Verificação do sistema](docs/images/self-check.jpg)

> O build de release (v0.1.1, LGPL ffmpeg 9.0.2). Os codificadores por software (x265 · x264) não estão incluídos, então só esse método fica oculto, e as notificações de conclusão aparecem como dependentes dos ajustes do macOS

Na primeira execução (e a qualquer momento em Ajuda > Verificação do Sistema…), o app testa de fato os componentes que usa: execução do ffmpeg e do ffprobe, codificações de teste H.265/H.264 por hardware, análise de qualidade (VMAF), gravação na pasta de saída e espaço livre, e desempenho de codificação (vazão do decodificador e do codificador por hardware). Os métodos de codificação que não podem ser usados neste Mac ficam bloqueados nas opções, e os ajustes recomendados são adaptados de acordo.

- **Pasta de saída**: se a pasta de saída estiver em uma unidade externa ou NAS, ou nas pastas Documentos, Mesa ou Downloads, a verificação automática ao abrir o app não mexe nela, para que nenhum pedido de permissão apareça logo ao abrir. Essas pastas são verificadas quando você roda a verificação de novo ou adiciona à fila. Se a unidade não estiver conectada, aparece "A unidade não está conectada".
- **Notificações de conclusão**: são ativadas e desativadas em Ajustes do Sistema do macOS > Notificações > Dadumi. O app não consegue saber se estão ativadas, então indica onde conferir.

### 7. Permissões do macOS

- **A única permissão necessária é o acesso a arquivos e pastas**: as pastas Mesa, Documentos e Downloads, cartões SD e unidades externas (volumes removíveis) e NAS (volumes de rede). O Dadumi não usa Acesso Total ao Disco, Fotos, câmera, microfone, gravação de tela nem permissões de rede local.
- **Pedidos que explicam o motivo**: quando o macOS pede acesso, ele mostra por que o Dadumi precisa dele (para abrir os vídeos e as músicas que você adiciona e salvar os resultados em uma pasta de saída escolhida por você), em 16 idiomas.
- **Resolva na hora**: quando algo falha porque o acesso foi bloqueado, o banner de erro, a fila de codificação e a verificação do sistema mostram onde permitir e um botão **"Abrir Ajustes"**, que abre Ajustes do Sistema > Privacidade e Segurança > Arquivos e Pastas.
- **Mantidas nas atualizações**: todas as versões são assinadas com o mesmo Developer ID, então instalar uma versão nova por cima da antiga mantém as permissões que você concedeu.

---

## Idioma

A interface está disponível em 16 idiomas: 한국어 (padrão) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- No início, o Dadumi segue o **idioma do macOS** (o primeiro idioma em Ajustes do Sistema > Geral > Idioma e Região). Se esse idioma não for suportado, usa inglês.
- Para mudar, escolha um idioma no **menu de idioma da barra superior** ou em **Visualizar > Idioma (Language)** na barra de menus. A mudança é imediata (inclusive nos menus do app) e fica guardada para a próxima vez. Escolha **Automático (Idioma do Sistema)** para voltar a seguir o idioma do macOS.
- As partes desenhadas pelo próprio macOS, como os botões dos painéis Abrir e Salvar, seguem o idioma do macOS. Os motivos mostrados nos pedidos de acesso a pastas e unidades do macOS também estão incluídos nos 16 idiomas, então aparecem no idioma do macOS.
- Notas e mensagens de erro de tarefas que já estavam na fila continuam no idioma em que foram criadas.
- As traduções ficam em `app/src/locales/<language>/*.json`; o coreano (`ko`) é a fonte. As traduções que não são em coreano ainda não foram revisadas por falantes nativos. Ao mudar um texto, todos os idiomas precisam ter as mesmas chaves; o teste de catálogo em `npx vitest run` detecta chaves e placeholders faltando.

---

## Atalhos de teclado

| Tecla | Ação |
|---|---|
| `Space` | Reproduzir / Pausar (também os botões ⏮ ▶ ⏭ abaixo da pré-visualização) |
| Pressionar e arrastar para a esquerda/direita na linha do tempo | Move o indicador de reprodução (em qualquer ponto da régua de tempo ou das faixas de vídeo e música). Encaixa nos limites, no início, no fim e nas marcas I/O |
| Arrastar com `⌥` / com `⌘` | Movimento fino a 1/10 da velocidade / sem encaixe |
| Deslizar dois dedos para a esquerda/direita no trackpad | Move um pouco o indicador de reprodução (com `⌥`: mais fino) |
| Passar o mouse sobre a linha do tempo | Mostra a cena (miniatura) e o tempo daquele ponto |
| `←` / `→` | Move um quadro (no fps do original; com `Shift`: 5 segundos) |
| `Home` / `End` | Ir para o início / fim |
| `B` | Dividir no indicador de reprodução |
| `Delete` | Apagar os trechos selecionados (o que vem depois avança) |
| `I` / `O` | Início / fim do intervalo |
| `Esc` | Desmarcar |
| `⌘Z` / `⇧⌘Z` | Desfazer / Refazer |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Novo Projeto / Abrir / Salvar / Salvar Como |
| `⇧⌘I` / `⇧⌘M` | Adicionar vídeo / Adicionar música |
| `⌘E` | Adicionar à fila (usando o modo de saída) |
| `⌘/` | Atalhos e Como Usar |

Os atalhos também funcionam com outra fonte de entrada ativa (coreano, por exemplo), porque seguem as teclas físicas.

---

## Fluxo de trabalho

1. Clique em **Adicionar Arquivos** ou arraste arquivos de vídeo para a janela → eles são unidos em ordem na linha do tempo
2. Corte as partes indesejadas com `B` e pressione `Delete` (ou marque um intervalo com `I`/`O` e corte o intervalo)
3. Com vários clipes, escolha o **modo de saída** — Juntar em um (um vídeo) / Um por clipe (um vídeo por clipe)
4. **Adicionar Música** → ela preenche automaticamente a duração do vídeo e é cortada no fim (use a ordem aleatória ou escolha uma música inicial, se quiser)
5. Confira o estilo de cor — escolha um em **Comparar Estilos de Cor…** e aplique a tudo (com Um por clipe, também dá para definir por clipe)
6. **Adicionar à Fila** (`⌘E`) → pressione **Iniciar Codificação** na fila de codificação, acompanhe o progresso e receba uma notificação quando terminar

Formatos aceitos: vídeo `mp4 mov m4v mkv avi mts m2ts`, música `mp3 wav m4a aac flac ogg aif aiff`.

---

## Requisitos

- **Mac com Apple Silicon** (arm64)
- **macOS 13 (Ventura) ou posterior** — para os builds que incluem o ffmpeg LGPL para distribuição ([docs/runtime-deps.md](docs/runtime-deps.md)). Um build local de desenvolvimento (que copia o ffmpeg do Homebrew) só roda na versão do macOS do Mac em que foi compilado ou posterior.
- Nada mais para instalar. O ffmpeg e o ffprobe vêm no app.

## Instalação e primeira execução

1. Baixe `Dadumi_<version>_aarch64.dmg` em [Releases](https://github.com/pathcosmos/dadumi/releases), abra-o e arraste o Dadumi para `Aplicativos`. O app é assinado com Developer ID e notarizado pela Apple, então a primeira execução só pede uma vez para confirmar a abertura de um app baixado da internet.
2. Na primeira execução, a verificação do sistema abre e mede a velocidade da codificação por hardware por cerca de 20 segundos (ela grava só na pasta temporária).
3. **Permita o acesso a arquivos e pastas**: o macOS pergunta na primeira vez que o Dadumi abre a pasta Mesa, Documentos ou Downloads, um cartão SD ou unidade externa (volume removível) ou um NAS (volume de rede). Clique em Permitir. As atualizações mantêm essas permissões.
   - Se você clicou em Não Permitir, ative em **Ajustes do Sistema > Privacidade e Segurança > Arquivos e Pastas > Dadumi**. Quando algo falha porque o acesso foi bloqueado, um botão "Abrir Ajustes" aparece ao lado do erro.
   - O Dadumi não usa Acesso Total ao Disco, Fotos, câmera, microfone nem gravação de tela.
   - Comece a primeira tarefa a partir de um cartão SD ou NAS com a tela desbloqueada; ninguém consegue responder ao pedido de permissão com a tela bloqueada.
4. As **notificações de conclusão** são ativadas e desativadas em Ajustes do Sistema do macOS > Notificações > Dadumi.
5. **Atualizações**: quando sai uma versão nova, o Dadumi mostra um aviso no topo, ao centro da janela, ao abrir. As atualizações são instaladas pelo menu: em **Atualização > Procurar Atualizações…** (ou **Atualização > Instalar Dadumi 0.x…** quando uma versão nova já foi encontrada), clique em **Atualizar Agora** e ele baixa a atualização, se substitui e reinicia (o que você está editando e a fila são mantidos). Ele nunca baixa nem instala nada sozinho, e durante uma codificação você pode atualizar quando ela terminar. As versões 0.1.2 e anteriores não têm esse recurso; substitua-as uma vez com o dmg.

## Compilação

Ferramentas de desenvolvimento: Node.js + pnpm, Rust, Python 3. Um build local de desenvolvimento também precisa do `ffmpeg` do Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` copia o ffmpeg do Homebrew e as bibliotecas de que ele precisa para `src-tauri/resources` com `scripts/bundle-ffmpeg.py` e depois compila o app (desenvolvimento local, GPL). Resultado: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Assinatura fixa (recomendado)**: um build sem certificado recebe uma assinatura ad hoc, então o macOS pode tratar cada build como um app diferente.
Se o seu porta-chaves tiver um certificado de assinatura de código, passe o SHA-1 dele (ou o nome) em `APPLE_SIGNING_IDENTITY` ao compilar.
O app (`tauri build`) e o ffmpeg e as bibliotecas incluídos (`bundle-ffmpeg.py`) são assinados com o mesmo certificado, e o requisito designado do app
passa a ser "ID do pacote + nome do certificado", então um app recompilado é reconhecido como o mesmo app.

1. Crie um certificado (uma vez): em Xcode > Settings > Accounts, entre com seu Apple ID → escolha a equipe → Manage Certificates… → + → Apple Development. Um Apple ID gratuito serve.
2. Encontre o SHA-1: é o valor de 40 caracteres na linha `Apple Development: <name> (<ID>)` do comando abaixo. Se dois certificados tiverem o mesmo nome, use o SHA-1 em vez do nome.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Os builds de distribuição funcionam do mesmo jeito (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Um certificado Apple Development serve para desenvolvimento no seu próprio Mac. Para distribuir a outras pessoas, você precisa de um certificado Developer ID e de notarização ([docs/distribution.md](docs/distribution.md)).
Para conferir: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` deve mostrar `Authority=Apple Development: …` e um `TeamIdentifier`.

**Build de distribuição (macOS 13 ou posterior, ffmpeg LGPL)**: compila o app e o dmg para uma release no GitHub com um só comando.

```bash
pnpm build:release
```

O que `scripts/build-release.py` faz:
- Baixa o ffmpeg LGPL da release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), verifica-o com o respectivo `.sha256` e o adiciona. O arquivo vem do workflow "Build ffmpeg" do GitHub Actions (ou de `scripts/build-ffmpeg.sh`). Para usar um arquivo que você já tem, passe `--prebuilt <tar.gz>`.
- Compila o app e o dmg em `app/src-tauri/target/dist/release/bundle/`, separado dos builds de desenvolvimento. Não sobrescreve um build de desenvolvimento em execução e devolve o ffmpeg de desenvolvimento (`src-tauri/resources`) ao terminar.
- Verifica se a assinatura do pacote está intacta, se o ffmpeg é LGPL e usa só bibliotecas do sistema, se o macOS mínimo é 13 e se as licenças estão incluídas. Se alguma verificação falhar, lista os problemas e sai com erro.

Sem certificado, o pacote inteiro recebe uma assinatura ad hoc (`signingIdentity: "-"` em `tauri.conf.json`). Como ele não é notarizado, quem baixar precisa clicar uma vez em **Ajustes do Sistema > Privacidade e Segurança > Abrir Mesmo Assim**.

**Assinatura com Developer ID e notarização (depois de entrar no Apple Developer Program, recomendado)**: gera um dmg que abre sem avisos.

1. Certificado (uma vez): Xcode > Settings > Accounts > selecione a equipe > Manage Certificates… > + > **Developer ID Application**. Só o Account Holder pode criá-lo.
2. Conta de notarização (uma vez): crie uma senha de app em appleid.apple.com > Sign-In and Security > App-Specific Passwords e guarde-a no porta-chaves (o comando pede a senha). Seu Team ID fica em developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Compile passando o SHA-1 do certificado `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

O app e o ffmpeg incluído são assinados com o hardened runtime e um carimbo de data/hora seguro (ambos exigidos para a notarização), e o perfil de notarização é verificado antes de o build começar. Se as verificações passarem, o dmg é assinado, enviado para notarização (normalmente alguns minutos), recebe o staple e é conferido pelo Gatekeeper como "Notarized Developer ID". Se a Apple o rejeitar, o script mostra o log da Apple e sai. Use `--notary-profile` para outro nome de perfil ou `--no-notarize` para testar só a assinatura.
Não distribua um app compilado com `pnpm build:app` (desenvolvimento local, GPL).

**Arquivos de atualização automática**: ao notarizar, o script também cria `Dadumi_<versão>_aarch64.app.tar.gz`, `.sig` e `latest.json` em `release/bundle/updater/` (o app é notarizado e grampeado à parte, depois compactado e assinado). As cópias instaladas leem o `latest.json` da versão mais recente no GitHub, então envie esses três arquivos para a versão junto com o dmg. A chave de assinatura das atualizações é separada dos certificados da Apple: crie-a uma vez (abaixo) e coloque o conteúdo do arquivo `.pub` em `plugins.updater.pubkey` no `tauri.conf.json`. **Se perder a chave, não será mais possível enviar atualizações às cópias instaladas**, então faça backup. Caminho da chave: `--updater-key`; senha: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ou o item de Chaves `dadumi-updater`; para não gerar esses arquivos: `--no-updater` ([docs/distribution.md](docs/distribution.md), seção 10, em coreano).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

O build LGPL não tem x264 nem x265, então o modo "Software em 2 passagens" fica oculto. O modo padrão (qualidade automática com HEVC por hardware) não é afetado.

Para executar no modo de desenvolvimento:

```bash
pnpm tauri dev
```

## Testes

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Os testes que codificam vídeo real (`src/core/e2e*.test.ts`) só rodam quando você informa o caminho de um vídeo de exemplo em uma variável de ambiente.

## Estrutura

```
app/
  src/core/         lógica central: edição, disposição das músicas, correção de cor, montagem de comandos, fila, ajuste de qualidade (com testes)
  src/components/   componentes de interface (editor da linha do tempo, ajustes de saída, fila, comparação de cores, verificação do sistema)
  src/i18n/         configuração do i18next, seleção de idioma e o teste de catálogo
  src/locales/      textos da interface por idioma (ko = fonte; native.json é usado pelo lado Rust)
  src-tauri/        backend em Rust (execução do ffmpeg e progresso, arquivos, menus, tratamento do encerramento)
  scripts/          scripts para incluir o ffmpeg no pacote
docs/               planos de design e de melhorias, verificações de distribuição e publicação, dependências de execução (em coreano)
```

Feito com [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite e [i18next](https://www.i18next.com); processamento de vídeo com [FFmpeg](https://ffmpeg.org).

## Documentos (em coreano)

- [docs/agents.en.md](docs/agents.en.md) (em inglês) — como usar o Dadumi a partir de agentes de IA (Claude, Codex, …): conectar o servidor MCP, entregar arquivos com `open`, o formato do arquivo de projeto (.dadumi) e seu [esquema JSON](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — continuar o desenvolvimento em outro Mac: ferramentas, compilação, testes, modos de medição e de teste
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — medições e resultados de desempenho da codificação, texto de objetivos para o próximo trabalho (seção 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — plano de melhorias e resultados
- [docs/distribution.md](docs/distribution.md) — releases no GitHub e distribuição na App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — componentes necessários em tempo de execução e como o ffmpeg é fornecido
- [docs/publish-check.md](docs/publish-check.md) — verificações antes de tornar o projeto público, pesquisa de nome e marca registrada

## Alterações

Recursos visíveis para o usuário, por data (os mais recentes primeiro). O histórico completo está no [README em coreano](README.md#변경-이력).

### 2026-11-30
- **Orientação de permissões na primeira instalação**: quando o macOS pede acesso a uma pasta ou unidade, agora mostra o motivo, em 16 idiomas (Info.plist e `InfoPlist.strings`). Quando o acesso é bloqueado, os erros, a fila e a verificação do sistema mostram onde permitir e um botão "Abrir Ajustes". A verificação automática ao abrir o app não mexe mais em uma pasta de saída em unidade externa, NAS ou na pasta Documentos, então nenhum pedido aparece logo ao abrir. Originais bloqueados pelo macOS não aparecem mais como "original ausente", uma pasta de saída em uma unidade desconectada agora diz "A unidade não está conectada" em vez de "permissão negada", e a linha de notificações na verificação do sistema, que sempre dizia "Permitidas", agora aponta para os Ajustes do Sistema.
- **Builds de release**: `pnpm build:release` compila com o ffmpeg LGPL, verifica a assinatura, as licenças e o macOS mínimo, e faz a notarização quando recebe um certificado Developer ID. Primeira release: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Verificação dos arquivos de projeto**: a expressão da taxa de quadros, os ajustes e os caminhos dos originais nos arquivos de projeto são verificados, para que um arquivo forjado não consiga acrescentar filtros ao ffmpeg.
- **Ouvir músicas na lista de músicas** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): um botão ▶/■ em cada música toca só aquela música, uma por vez.
  - Abaixo da música em reprodução, uma barra de progresso com forma de onda e o tempo; clique na barra para pular.
  - A música cortada no fim do vídeo ganha "Ouvir o corte", que toca os 10 segundos antes do corte com o mesmo fade-out da codificação e para no corte, marcado por uma linha laranja na barra.
  - Toca no volume igualado quando "Igualar o volume de cada música" está ativado (todas as músicas são reduzidas na mesma proporção se alguma passasse de 100%), e a lista e a pré-visualização principal interrompem uma à outra para nunca tocarem juntas.
  - Novos textos em todos os 16 idiomas.
- **Tira de miniaturas** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): os trechos na faixa de vídeo mostram imagens das cenas, e passar o mouse ou arrastar na linha do tempo mostra a cena e o tempo daquele ponto.
  - Uma única passagem do ffmpeg lê só os quadros-chave (decodificação por hardware, baixa prioridade) e grava uma imagem a cada 2 segundos, em cache por arquivo (caminho, tamanho, data de modificação). Conjuntos sem uso há 60 dias e o que passar de 1 GB são removidos ao iniciar.
  - Enquanto as imagens são criadas, as que já ficaram prontas aparecem a cada 1.5 segundo. Um original de 30 minutos em cartão SD leva mais de 20 minutos para terminar, e antes disso nada aparecia até o fim.
  - **Partes usadas primeiro**: as imagens ainda eram criadas a partir do início do arquivo, então, se a linha do tempo usasse uma parte do final (digamos, o minuto 24), as imagens dela só vinham depois de mais de 20 minutos e o trecho ficava como um espaço escuro até lá. Agora as partes usadas (5 segundos ao redor de cada trecho) recebem primeiro cerca de 40 imagens por arquivo, saltando direto para esses tempos (cerca de 0.6 s cada), e o preenchimento em ordem roda depois que todos os arquivos passaram por essa etapa. Com três originais 4K de 30 minutos em um cartão SD, as partes usadas ficaram prontas em 15–25 segundos por arquivo, as três em menos de um minuto (antes: mais de 25 minutos por arquivo). As duas etapas lendo o mesmo original ao mesmo tempo deixam ambas mais lentas em um cartão SD, por isso elas rodam uma depois da outra.
  - Os pontos ainda sem imagem mantêm a barra na cor do clipe em vez de um espaço escuro.
  - Fechar o app também encerra o ffmpeg que cria as imagens.
- **Pular o redimensionamento desnecessário** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): um clipe que já corresponde à saída (tamanho, faixa limitada, pixels quadrados, sem rotação) é codificado sem scale/pad. Qualquer valor desconhecido mantém a cadeia completa; os valores são salvos nos arquivos de projeto (e lidos de novo quando um arquivo é revinculado). As codificações de teste da verificação de qualidade usam o mesmo filtro.
- **Idioma na primeira execução** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): a primeira tela e a verificação do sistema não aparecem mais em coreano por um instante; sem uma escolha salva, o app começa no idioma do macOS (inglês, se não for suportado).
- **Assinatura fixa para builds de desenvolvimento**: com `APPLE_SIGNING_IDENTITY` definido, o ffmpeg, o ffprobe e as bibliotecas incluídos são assinados com o mesmo certificado do app, então o macOS vê um novo build como o mesmo app (veja [Compilação](#compilação)).
- **Sem restos nas pastas de saída em NAS**: a verificação de gravação da pasta de saída não deixa mais arquivos `._.dadumi-check-…` em volumes SMB.

### 2026-11-29
- **Arrastar o indicador de reprodução**: em movimentos grandes, o quadro-chave mais próximo aparece primeiro para que até originais 4K acompanhem na hora, e ao parar ou soltar ele se ajusta ao quadro exato. Encaixa nos limites, no início, no fim e nas marcas I/O (`⌘`: desativa), `⌥` dá movimento fino a 1/10 da velocidade, e um gesto no trackpad o move um pouco. Cada toque nas setas avança um quadro no fps do original.
- **Música na pré-visualização**: com música adicionada, a reprodução toca a música definida no lugar do som original (ou mixada com ele, quando mantido), nos mesmos lugares, níveis e fades da codificação.
- **Idiomas**: a interface está disponível em 16 idiomas, segue o idioma do macOS por padrão e pode ser trocada na barra superior ou em Visualizar > Idioma (Language).
- **Modo de saída**: cada projeto escolhe "Juntar em um / Um por clipe", e "Adicionar à Fila" segue essa escolha.
- **Estilos de cor**: estilos por clipe só são escolhidos com "Um por clipe". Juntar em um usa um só estilo, com apenas "Sem correção" por clipe.
- **Origem das tarefas da fila**: cada tarefa mostra de qual projeto e modo veio e, em Um por clipe, qual clipe é.
- **Música aleatória**: as músicas são embaralhadas para que a mesma música nunca toque duas vezes seguidas; "Embaralhar de Novo" cria uma nova ordem. Com Um por clipe, cada vídeo recebe uma ordem diferente.
- **Música inicial**: escolha a música que toca logo no começo, na ordem da lista ou aleatória.
- **Escolha de velocidade para tarefas longas**: tarefas de 5 minutos ou mais medem a velocidade da codificação dividida no próprio original (estimativa dentro de ±5% para uma tarefa de 30 minutos em um Mac mini M6).
- **Progresso de Adicionar à Fila**: depois de "Adicionar à Fila" (⌘E), o app mostra cada etapa até a tarefa entrar na fila (testes de velocidade, verificações de decodificação/leitura/gravação, espera pelo benchmark do dispositivo) com o tempo decorrido, o progresso e o tempo restante, e então confirma "✓ Adicionado à fila". O botão fica bloqueado durante a adição, e "Cancelar" interrompe uma medição na hora.
- **Barra inferior da aba Fila de Codificação**: mostra "▶ Iniciar Codificação / ⏸ Pausar" e "Limpar Concluídas" no lugar de "Adicionar à Fila". Cancelar e remover cada tarefa continuam na lista.

## Licença e avisos

- O código do Dadumi está sob a [Licença MIT](LICENSE).
- O FFmpeg incluído no app roda como um programa separado. Os builds de distribuição usam o ffmpeg **LGPL** e incluem o texto da licença e as informações de build (`Contents/Resources/licenses/`). O ffmpeg do Homebrew nos builds locais de desenvolvimento é **GPLv3** com x264 e x265, por isso não é usado para distribuição.
- O Dadumi não tem relação com a Blackmagic Design nem com o DaVinci Resolve.

## Nome

"Dadumi" (다듬이) é uma ferramenta tradicional coreana usada para bater o tecido até deixá-lo liso, e a palavra vem de "다듬다" (aparar, refinar). O app tem o nome do que faz: cortar e juntar vídeos gravados e refiná-los em um só. O nome usado no início do desenvolvimento era MiniCut (trocado porque já existem apps e projetos com esse nome; veja [docs/publish-check.md](docs/publish-check.md), seção 6).
