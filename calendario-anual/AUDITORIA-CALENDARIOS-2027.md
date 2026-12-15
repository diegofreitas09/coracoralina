# Auditoria de calendário 2027 · Gestão e Equipe

## Referência recebida

O PDF Calendario_Janeiro_Cora_2027.pdf contém a grade de janeiro e uma página de aniversariantes. Os demais meses não constam no arquivo. Os títulos abreviados na grade devem ser confirmados pela Coordenação quando houver dúvida.

## Divergências identificadas

A projeção anterior convertia todos os dias entre início e fim em eventos individuais, inclusive fins de semana para atividades gerais. Por exemplo, a adaptação era expandida de 18 a 29 de janeiro, enquanto o PDF marca seu início em 13/01. A base também registrava o início dos livros em 25/01 e a formação com a equipe em 12/01. O PDF indica 27/01 e 14/01, respectivamente.

A grade da Equipe também podia repetir o início ou fim de etapa quando o mesmo marco aparecia como evento e como limite da etapa. A grade passa a exibir o marco uma vez.

## Correção e limites

A correção de janeiro se aplica apenas quando os registros antigos e a publicação ainda correspondem à base conhecida. O sistema conserva os demais meses, avisos, aniversários, projetos e etapas. Antes de gravar, mantém uma cópia da publicação anterior e verifica a versão no servidor. Edições posteriores da Gestão impedem a substituição automática.

A conferência mensal passa a comparar também os campos dos eventos e a sinalizar registros gerenciados publicados sem correspondente local. Para completar a auditoria documental do ano, fornecer as páginas dos demais meses. Conferir a publicação no portal autenticado após a implantação.

## Testes

Executar `node --test calendario-anual/test-auditoria-janeiro-2027.mjs` a partir da raiz do repositório. Os testes cobrem datas de janeiro, preservação dos demais meses, idempotência e proteção de edições e exclusões.
