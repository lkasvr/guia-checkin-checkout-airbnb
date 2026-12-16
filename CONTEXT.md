# Guia de check-in e check-out

Guias digitais que o anfitrião entrega ao hóspede de um apartamento de temporada: como chegar, as regras, a casa e a saída.

## Language

### Mídia do guia

**Capa**:
A foto no topo do guia, a primeira coisa que o hóspede vê. Sempre foto, nunca vídeo.
_Avoid_: hero, banner

**Vídeo do guia**:
Todo vídeo que o guia mostra: um vídeo do YouTube, de qualquer canal, que o painel recebe como link, nunca como arquivo. Só três lugares têm Vídeo do guia (o Tour, o Equipamento e o Cartão de check-in); os outros lugares de mídia do guia são sempre foto.
_Avoid_: vídeo enviado, arquivo de vídeo

**Vídeo de arquivo**:
Um valor de mídia que aponta para um arquivo de vídeo, guardado no armazenamento próprio ou no site, e não para o YouTube. É o que havia antes do Vídeo do guia, não um tipo dele: cada um que resta espera a troca por um link.
_Avoid_: vídeo antigo, vídeo do Blob

**Tour**:
O Vídeo do guia que apresenta o apartamento, primeiro elemento de A Casa. É do apartamento ou, na falta dele, do prédio.
_Avoid_: vídeo de apresentação, home video

**Equipamento**:
Um item de A Casa que explica um aparelho ou recurso do apartamento, com passos e uma foto ou um Vídeo do guia opcional.
_Avoid_: acordeão, item da casa

**Cartão de check-in**:
Uma etapa da chegada do hóspede (portaria, estacionamento, fechadura...), com passos, alertas e um Vídeo do guia opcional.

**Vídeo do cartão de check-in**:
O Vídeo do guia opcional de um cartão de check-in, reaproveitável entre apartamentos do mesmo anfitrião. O texto padrão o apresenta como tutorial de como chegar e estacionar.
_Avoid_: vídeo do estacionamento (é só o uso mais comum)

**Miniatura**:
A imagem parada que o YouTube gera para um Vídeo do guia e que ocupa o lugar dele até o hóspede tocar no play.
_Avoid_: poster, thumbnail, capa

### Apartamento no prédio

**Unidade**:
O que identifica o apartamento dentro do prédio ("2202", "1305C", "A2"), sem o "Ap" na frente: o guia já escreve "Apartamento" ou "Ap" antes dela.
_Avoid_: número do apartamento, apto

**Marcador**:
Um trecho entre chaves duplas no texto que o prédio dá a todos os seus apartamentos, como `{{UNIDADE}}` ou `{{ANDAR}}`, que o guia troca pelo valor de cada apartamento.
_Avoid_: placeholder, token

**Ajuste**:
Uma mudança que um apartamento faz num item do conteúdo herdado do prédio: o item editado, removido ou acrescentado. O que não tem ajuste segue o prédio ao vivo. Num item editado, a mídia principal continua seguindo o prédio até o apartamento trocá-la ou removê-la: o Vídeo do cartão de check-in, com a legenda do botão dele, e a foto ou o Vídeo do guia do Equipamento. Mudar só o texto não a prende. O resto do item editado deixa de seguir o prédio, inclusive a foto de banner do cartão e a foto com itens numerados do Equipamento.
_Avoid_: patch, override

**Modelo de prédio novo**:
O conteúdo com que um prédio nasce quando o cadastro de apartamento recebe um "Edifício" que ainda não existe: as regras de convivência padrão, o check-in com o cartão "Antes de chegar" e as outras seções vazias. A tela "Novo prédio" não o usa, porque tem os próprios valores iniciais. "Modelo" aqui é conteúdo de prédio, não um modo de apartamento: não confundir com o Modo antigo.
_Avoid_: prédio em branco, modelo padrão

**Prédio da prévia**:
O prédio com que a prévia do cadastro de apartamento monta o guia e com que o apartamento é gravado: o prédio cadastrado com o nome digitado em "Edifício", sem diferenciar maiúsculas nem espaços nas pontas; o Modelo de prédio novo, quando esse nome ainda não existe; ou nenhum, com o nome vazio.

**Modo antigo**:
Um apartamento com prédio e sem ajustes: cada seção segue o prédio inteira ou é inteira do apartamento, e o check-in e o check-out ficam guardados como cópia, com os marcadores já preenchidos. Ao ser salvo pela edição, passa ao modo atual e guarda só os ajustes.
_Avoid_: modelo antigo, legado
