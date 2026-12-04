/**
 * ARQUIVO GERADO — não edite à mão.
 * Fonte: api/openapi.json. Regenere com `pnpm gen:api`; `pnpm gen:api:check` acusa divergência.
 */

export interface paths {
    "/api/v1/saude": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Saude */
        get: operations["saude_api_v1_saude_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/metadados/fontes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Fontes */
        get: operations["fontes_api_v1_metadados_fontes_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/metadados/release": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Release */
        get: operations["release__api_v1_metadados_release_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/metadados/camadas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Camadas */
        get: operations["camadas_api_v1_metadados_camadas_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/posicao": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Posicao
         * @description Posição do perfil em todas as camadas registradas; camada sem dados volta disponivel=false.
         */
        post: operations["posicao_api_v1_posicao_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/distribuicoes/{camada}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Distribuicoes
         * @description Séries (percentil, valor) que a camada usa; nunca as linhas-máximo da RFB.
         */
        get: operations["distribuicoes_api_v1_distribuicoes__camada__get"];
        put?: never;
        /**
         * Distribuicoes Do Perfil
         * @description O mesmo que o GET, com os parâmetros no corpo: para o recorte que vem do perfil (UF, sexo, faixa
         *     etária), que não deve ir na query (logs de acesso e proxies a gravam). Sem cache HTTP.
         */
        post: operations["distribuicoes_do_perfil_api_v1_distribuicoes__camada__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/concentracao/{camada}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Concentracao
         * @description Curva de Lorenz, participações do topo e da base e Gini aproximado; só fontes com somas por faixa.
         */
        get: operations["concentracao_api_v1_concentracao__camada__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mapa/{camada}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Mapa
         * @description Valor de uma métrica (pN, ou a média do bin nacional no mundo) em cada UF ou país.
         */
        get: operations["mapa_api_v1_mapa__camada__get"];
        put?: never;
        /**
         * Mapa Usuario
         * @description Posição do perfil em cada UF (ou a faixa entre médias de bin em cada país, no mundo).
         */
        post: operations["mapa_usuario_api_v1_mapa__camada__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/serie/{camada}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Serie
         * @description O limiar de um percentil ano a ano, como publicado e a preços do último ano (IPCA).
         */
        get: operations["serie_api_v1_serie__camada__get"];
        put?: never;
        /**
         * Serie Usuario
         * @description Posição do perfil em cada ano da camada, com o valor deflacionado usado em cada um.
         */
        post: operations["serie_usuario_api_v1_serie__camada__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/referencias/{camada}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Referencias
         * @description Médias e medianas publicadas em todas as faixas etárias (Grandes Números do IRPF, SCF), nunca
         *     percentis. Camadas sem referência por idade respondem disponivel=false com o motivo.
         */
        get: operations["referencias_api_v1_referencias__camada__get"];
        put?: never;
        /**
         * Referencias Do Perfil
         * @description O mesmo que o GET, com os parâmetros no corpo: para a UF e o sexo que vêm do perfil, que não devem
         *     ir na query (logs de acesso e proxies a gravam). Sem cache HTTP.
         */
        post: operations["referencias_do_perfil_api_v1_referencias__camada__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/irpf/faixas-topo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Faixas Topo
         * @description As 8 faixas mais altas de rendimento total do IRPF no Brasil (Grandes Números da Receita Federal),
         *     com declarantes, participação e as lacunas que a fonte deixa: faixa aberta, células suprimidas.
         */
        get: operations["faixas_topo_api_v1_irpf_faixas_topo_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/grandes-fortunas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Grandes Fortunas
         * @description Lista "World's Billionaires 2026" da Forbes: totais do mundo e do Brasil, os 10 maiores do mundo e
         *     todos os brasileiros da lista. Patrimônio estimado pela revista, em US$, na data de corte.
         */
        get: operations["grandes_fortunas_api_v1_grandes_fortunas_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/grandes-fortunas/comparacao": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Comparacao
         * @description Comparações diretas do perfil com a lista da Forbes (sem percentil nem posição na lista); item sem o
         *     dado necessário volta disponivel=false com motivo. Sem cache: o corpo tem dados pessoais.
         */
        post: operations["comparacao_api_v1_grandes_fortunas_comparacao_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/liquidez": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Liquidez
         * @description Régua de patrimônio em investimentos. No Brasil não há distribuição pública de pessoas por saldo
         *     investido: a régua são marcos e referências (ANBIMA, Receita). Nos EUA há percentil de verdade (SCF).
         */
        get: operations["liquidez_api_v1_liquidez_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/liquidez/comparacao": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Comparacao
         * @description Compara os investimentos do perfil com os marcos e referências; item sem o dado necessário volta
         *     disponivel=false com motivo. Sem cache: o corpo tem dados pessoais.
         */
        post: operations["comparacao_api_v1_liquidez_comparacao_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** BensPorTipo */
        BensPorTipo: {
            fonte: components["schemas"]["FonteLiquidez"];
            /** Itens */
            itens: components["schemas"]["TipoDeAplicacao"][];
            /** Avisos */
            avisos: string[];
        };
        /** Bilionario */
        Bilionario: {
            /**
             * Rank
             * @description posição na lista da Forbes; patrimônios iguais compartilham o rank
             */
            rank: number;
            /** Nome */
            nome: string;
            /**
             * Patrimonio Usd
             * @description patrimônio estimado pela Forbes, em US$ (não em milhões)
             */
            patrimonio_usd: number;
            /** Origem Da Fortuna */
            origem_da_fortuna: string;
            /**
             * Pais
             * @description nacionalidade (countryOfCitizenship) segundo a Forbes
             */
            pais: string;
        };
        /** BrasilLiquidez */
        BrasilLiquidez: {
            /** Marcos */
            marcos: components["schemas"]["Marco"][];
            segmentos_varejo: components["schemas"]["SegmentosVarejo"];
            financeiros_por_centil_de_renda: components["schemas"]["FinanceirosPorCentil"];
            bens_por_tipo: components["schemas"]["BensPorTipo"];
        };
        /** Camada */
        Camada: {
            /** Id */
            id: string;
            /** Titulo */
            titulo: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            /**
             * Entradas
             * @description campos do perfil exigidos
             */
            entradas: string[];
            /** Datasets */
            datasets: string[];
            /**
             * Anos
             * @description anos com dados em algum dos datasets da camada
             */
            anos: number[];
            /**
             * Filtros
             * @description campos de filtros que mudam o resultado da camada
             */
            filtros: string[];
            /** @description faixas etárias e sexos com séries na camada; vazios sem recorte */
            recortes: components["schemas"]["Recortes"];
            /**
             * Anos Projecao
             * @description anos que são projeção ou nowcast da fonte, não observação
             */
            anos_projecao: number[];
            /**
             * Ano Padrao
             * @description ano usado quando o pedido não diz o ano: o último observado
             */
            ano_padrao: number | null;
        };
        /** CentilRenda */
        CentilRenda: {
            /** Codigo Centil */
            codigo_centil: number;
            /** Centil Inf */
            centil_inf: number;
            /** Centil Sup */
            centil_sup: number;
            /**
             * Limite Superior Renda Brl
             * @description limite superior da renda RB4 do centil, em R$/ano
             */
            limite_superior_renda_brl: number;
            /** Media Aplicacoes Por Declarante Brl */
            media_aplicacoes_por_declarante_brl: number;
            /** N Declarantes */
            n_declarantes: number;
        };
        /** Complemento */
        Complemento: {
            /** Valor */
            valor: number;
            /** Unidade */
            unidade: string;
        };
        /** Concentracao */
        Concentracao: {
            /** Camada */
            camada: string;
            /**
             * Disponivel
             * @description false quando a fonte da camada não publica somas por faixa
             */
            disponivel: boolean;
            /**
             * Motivo
             * @description por que não está disponível
             */
            motivo: string | null;
            /**
             * Universo
             * @description população da curva (em bens: só declarantes com bens > 0)
             */
            universo: string | null;
            /**
             * Moeda
             * @description moeda do valor somado
             */
            moeda: string | null;
            /**
             * Base Preco
             * @description base de preço do valor somado
             */
            base_preco: string | null;
            /**
             * Unidade Valores
             * @description unidade do valor somado (monetário)
             */
            unidade_valores: string | null;
            /**
             * Unidade Participacoes
             * @description unidade de lorenz e participacoes: % da população e % do total
             * @constant
             */
            unidade_participacoes: "%";
            /**
             * Ano
             * @description ano da fonte
             */
            ano: number | null;
            /**
             * Lorenz
             * @description de (0, 0) a (100, 100), uma faixa publicada por ponto
             */
            lorenz: components["schemas"]["PontoLorenz"][];
            participacoes: components["schemas"]["Participacoes"] | null;
            /**
             * Gini Aproximado
             * @description 1 - 2 * área sob a curva (regra do trapézio), 0 a 1
             */
            gini_aproximado: number | null;
            fonte: components["schemas"]["Fonte"] | null;
        };
        /** Conversao */
        Conversao: {
            /**
             * Taxa
             * @description R$ por US$
             */
            taxa: number;
            /**
             * Data
             * @description período da taxa, ex. 2025 (média anual)
             */
            data: string;
            /** Fonte */
            fonte: string;
        };
        /** ConversaoLiquidez */
        ConversaoLiquidez: {
            /** Modo */
            modo: string;
            /** Ano */
            ano: number;
            /**
             * Taxa
             * @description R$ por US$ (ou por US$ internacional, na PPC)
             */
            taxa: number;
            /** Descricao */
            descricao: string;
        };
        /** ConversaoMoeda */
        ConversaoMoeda: {
            /**
             * Modo
             * @description ppc (PPC de consumo privado, o padrão do /posicao) ou cambio (PTAX média)
             */
            modo: string;
            /** Ano */
            ano: number;
            /**
             * Taxa
             * @description R$ por US$ (ou por US$ internacional, na PPC)
             */
            taxa: number;
            /** Descricao */
            descricao: string;
        };
        /** CriterioAltaRenda */
        CriterioAltaRenda: {
            /** Trecho */
            trecho: string | null;
            /** Pagina */
            pagina: number | null;
            /** Nota */
            nota: string | null;
        };
        /** DetalheErro */
        DetalheErro: {
            /**
             * Erros
             * @description um item por problema encontrado na entrada
             */
            erros: components["schemas"]["ErroDeCampo"][];
        };
        /** DistribuicaoEUA */
        DistribuicaoEUA: {
            /**
             * Codigo
             * @description FIN ou LIQ
             */
            codigo: string;
            /** Rotulo */
            rotulo: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            fonte: components["schemas"]["FonteLiquidez"];
            /** Base Preco */
            base_preco: string;
            /**
             * Fracao De Familias Com Zero
             * @description fração (0 a 1) das famílias com valor zero
             */
            fracao_de_familias_com_zero: number | null;
            /** Percentis */
            percentis: components["schemas"]["PercentilEUA"][];
            /** Avisos */
            avisos: string[];
        };
        /** Distribuicoes */
        Distribuicoes: {
            /** Camada */
            camada: string;
            /** Series */
            series: components["schemas"]["Serie"][];
            /**
             * Indisponiveis
             * @description séries pedidas que não existem nesta combinação, com o motivo
             */
            indisponiveis: components["schemas"]["SerieIndisponivel"][];
        };
        /** Documento */
        Documento: {
            /** Orgao */
            orgao: string;
            /**
             * Documento
             * @description título do documento, quando a fonte o informa
             */
            documento: string | null;
            /** Url */
            url: string;
            /**
             * Baixado Em
             * @description data do download (ISO 8601); null se transcrito de PDF
             */
            baixado_em: string | null;
            /**
             * Sha256
             * @description sha256 do arquivo baixado; null se transcrito de PDF
             */
            sha256: string | null;
        };
        /** EUALiquidez */
        EUALiquidez: {
            fin: components["schemas"]["DistribuicaoEUA"];
            liq: components["schemas"]["DistribuicaoEUA"];
            /** Conversoes */
            conversoes: components["schemas"]["ConversaoMoeda"][];
        };
        /**
         * Erro
         * @description Formato único de erro para todo 4xx e 5xx.
         *
         *     Sem exemplo no OpenAPI: o FastAPI tira os null dos exemplos, e todo exemplo de erro tem detalhe ou
         *     camada null, o que o deixaria fora do próprio schema (os dois campos são obrigatórios).
         */
        Erro: {
            /**
             * Codigo
             * @description identificador estável do erro, ex. entrada_invalida
             */
            codigo: string;
            /**
             * Mensagem
             * @description mensagem em português, sem os valores enviados
             */
            mensagem: string;
            /** @description em entrada_invalida e entrada_incompativel (422): {erros: [{campo, mensagem}]}; null nos demais */
            detalhe: components["schemas"]["DetalheErro"] | null;
            /**
             * Camada
             * @description camada a que o erro se refere, quando houver
             */
            camada: string | null;
        };
        /** ErroDeCampo */
        ErroDeCampo: {
            /**
             * Campo
             * @description caminho do campo, ex. "perfil.idade" ou "query.ano"; o do objeto pai quando a chave é desconhecida (o nome enviado não é repetido)
             */
            campo: string;
            /**
             * Mensagem
             * @description o problema, em português, sem o valor enviado
             */
            mensagem: string;
        };
        /** FaixaTopo */
        FaixaTopo: {
            /**
             * Faixa
             * @description rótulo da faixa, como a fonte o publica, ex. "De 80 a 160"
             */
            faixa: string;
            /**
             * Limite Inf Sm
             * @description limite inferior em salários mínimos
             */
            limite_inf_sm: number;
            /**
             * Limite Sup Sm
             * @description limite superior em salários mínimos; null na faixa aberta
             */
            limite_sup_sm: number | null;
            /**
             * Limite Inf Brl Ano
             * @description limite inferior em R$/ano: salário mínimo mensal x 12 x limite em salários mínimos (conversão inferida; ver lacunas)
             */
            limite_inf_brl_ano: number | null;
            /**
             * Limite Sup Brl Ano
             * @description limite superior em R$/ano; null na faixa aberta
             */
            limite_sup_brl_ano: number | null;
            /**
             * Declarantes
             * @description declarantes na faixa: soma das células publicadas; com suprimido=true é um piso
             */
            declarantes: number;
            /**
             * Participacao
             * @description declarantes da faixa / total de declarantes (0 a 1)
             */
            participacao: number;
            /**
             * Acumulado Desde O Topo
             * @description participação da faixa somada à de todas as faixas acima dela (0 a 1)
             */
            acumulado_desde_o_topo: number;
            /**
             * Aberta
             * @description true quando a faixa não tem teto publicado
             */
            aberta: boolean;
            /**
             * Suprimido
             * @description true quando a Receita suprimiu (x) alguma célula desta faixa
             */
            suprimido: boolean;
            /**
             * N Celulas Suprimidas
             * @description quantas células (UF x formulário) foram suprimidas
             */
            n_celulas_suprimidas: number;
        };
        /** FaixasTopo */
        FaixasTopo: {
            /**
             * Faixas
             * @description as 8 faixas mais altas do Brasil, da mais alta para a mais baixa
             */
            faixas: components["schemas"]["FaixaTopo"][];
            fonte: components["schemas"]["FonteFaixas"];
            /**
             * Total Declarantes
             * @description declarantes do Brasil (Tab11 da mesma planilha)
             */
            total_declarantes: number;
            /** @description salário mínimo usado na conversão para R$/ano */
            salario_minimo: components["schemas"]["SalarioMinimo"] | null;
            /** Lacunas */
            lacunas: components["schemas"]["app__schemas__faixas_irpf__Lacuna"][];
        };
        /** Filtros */
        Filtros: {
            /**
             * Ano
             * @description ano da distribuição; null = mais recente; até o ano corrente do release
             */
            ano?: number | null;
            /**
             * Conceito Ir
             * @default RB4
             * @enum {string}
             */
            conceito_ir: "RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10";
            /**
             * Conversao Eua
             * @default ppc
             * @enum {string}
             */
            conversao_eua: "ppc" | "cambio";
            /**
             * Data Referencia
             * @description [ano, mês] em que os valores do perfil estão; null = mais recente; ano de 1980 até o ano corrente do release
             */
            data_referencia?: [
                number,
                number
            ] | null;
            /** @description faixa etária e sexo pedidos direto; null = os do perfil */
            recorte?: components["schemas"]["Recorte"] | null;
        };
        /** FiltrosSerie */
        FiltrosSerie: {
            /**
             * Ano
             * @description não se aplica: a série percorre todos os anos da camada
             */
            ano?: null;
            /**
             * Conceito Ir
             * @default RB4
             * @enum {string}
             */
            conceito_ir: "RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10";
            /**
             * Conversao Eua
             * @default ppc
             * @enum {string}
             */
            conversao_eua: "ppc" | "cambio";
            /**
             * Data Referencia
             * @description [ano, mês] em que os valores do perfil estão; null = mais recente; ano de 1980 até o ano corrente do release
             */
            data_referencia?: [
                number,
                number
            ] | null;
            /** @description faixa etária e sexo pedidos direto; null = os do perfil */
            recorte?: components["schemas"]["Recorte"] | null;
        };
        /** FinanceirosPorCentil */
        FinanceirosPorCentil: {
            fonte: components["schemas"]["FonteLiquidez"];
            /**
             * Centis
             * @description os 100 centis de renda RB4, do menor para o maior
             */
            centis: components["schemas"]["CentilRenda"][];
            /**
             * Topo
             * @description 0,1% e 0,01% do topo; subdividem o centil 100
             */
            topo: components["schemas"]["CentilRenda"][];
            /** Avisos */
            avisos: string[];
        };
        /** Fonte */
        Fonte: {
            /**
             * Dataset Id
             * @description identificador do dataset no release
             */
            dataset_id: string;
            /**
             * Ano Ref
             * @description ano de referência do dado
             */
            ano_ref: number;
            /**
             * Fonte
             * @description órgão ou publicação de origem
             */
            fonte: string;
            /**
             * Url
             * @description endereço do documento de origem
             */
            url: string;
            /**
             * Localizacao
             * @description onde o número está no documento (aba, célula, tabela)
             */
            localizacao: string;
        };
        /** FonteCatalogo */
        FonteCatalogo: {
            /** Dataset Id */
            dataset_id: string;
            /** Anos */
            anos: number[];
            /** Universo */
            universo: string | null;
            /** Unidade */
            unidade: string | null;
            /** Documentos */
            documentos: components["schemas"]["Documento"][];
        };
        /** FonteFaixas */
        FonteFaixas: {
            /**
             * Id
             * @description dataset_id da tabela de origem no release
             */
            id: string;
            /**
             * Titulo
             * @description título da tabela, como na planilha da fonte
             */
            titulo: string;
            /** Url */
            url: string;
            /**
             * Ano
             * @description ano-calendário
             */
            ano: number;
        };
        /** FonteGrandesFortunas */
        FonteGrandesFortunas: {
            /**
             * Id
             * @description dataset_id da tabela de origem no release
             */
            id: string;
            /** Titulo */
            titulo: string;
            /** Url */
            url: string;
            /**
             * Ano
             * @description ano da lista
             */
            ano: number;
            /**
             * Acesso
             * @description data (AAAA-MM-DD) em que o bruto foi obtido
             */
            acesso: string;
        };
        /** FonteLiquidez */
        FonteLiquidez: {
            /**
             * Id
             * @description dataset_id da tabela de origem no release
             */
            id: string;
            /** Titulo */
            titulo: string;
            /** Url */
            url: string;
            /** Ano Ref */
            ano_ref: number;
            /**
             * Periodo
             * @description período a que o dado se refere (ex. 2026-10, 2024, 31/12/2024)
             */
            periodo: string;
        };
        /** FortunasBrasil */
        FortunasBrasil: {
            /**
             * Total Pessoas
             * @description pessoas da lista com nacionalidade brasileira segundo a Forbes
             */
            total_pessoas: number;
            /** Patrimonio Total Usd */
            patrimonio_total_usd: number;
            /**
             * Menor Usd
             * @description o menor patrimônio entre os brasileiros da lista, em US$
             */
            menor_usd: number;
            /**
             * Top
             * @description todos os brasileiros da lista, do maior para o menor
             */
            top: components["schemas"]["Bilionario"][];
        };
        /** FortunasMundo */
        FortunasMundo: {
            /** Total Pessoas */
            total_pessoas: number;
            /** Patrimonio Total Usd */
            patrimonio_total_usd: number;
            /**
             * Corte Minimo Usd
             * @description o menor patrimônio da lista, em US$
             */
            corte_minimo_usd: number;
            /**
             * Top
             * @description os 10 maiores, do maior para o menor
             */
            top: components["schemas"]["Bilionario"][];
        };
        /** GrandesFortunas */
        GrandesFortunas: {
            mundo: components["schemas"]["FortunasMundo"];
            brasil: components["schemas"]["FortunasBrasil"];
            /**
             * Data Corte
             * @description data de corte da lista (AAAA-MM-DD): o patrimônio é o desse dia
             */
            data_corte: string;
            fonte: components["schemas"]["FonteGrandesFortunas"];
            /** Avisos */
            avisos: string[];
        };
        /** ItemComparacao */
        ItemComparacao: {
            /**
             * Codigo
             * @description patrimonio_vs_menor_brasil, patrimonio_vs_maior_brasil, patrimonio_vs_maior_mundo, anos_de_renda_para_1bi, anos_de_renda_para_maior_brasil ou distancia_para_o_corte
             */
            codigo: string;
            /** Disponivel */
            disponivel: boolean;
            /**
             * Valor
             * @description null quando indisponível
             */
            valor: number | null;
            /**
             * Unidade
             * @description "vezes", "anos" ou "R$"
             */
            unidade: string | null;
            /** @description segundo número do item (distancia_para_o_corte: múltiplos do patrimônio atual) */
            complemento: components["schemas"]["Complemento"] | null;
            /**
             * Explicacao
             * @description frase curta em português com os números formatados
             */
            explicacao: string | null;
            referencia: components["schemas"]["Referencia"] | null;
            /**
             * Motivo
             * @description por que não há resultado, quando indisponível
             */
            motivo: string | null;
            /** Avisos */
            avisos: string[];
        };
        /** ItemComparacaoLiquidez */
        ItemComparacaoLiquidez: {
            /**
             * Codigo
             * @description meses_de_renda, fatia_liquida, vs_media_da_sua_renda, vs_media_top1, limiar_private ou eua_ativos_financeiros
             */
            codigo: string;
            /** Disponivel */
            disponivel: boolean;
            /**
             * Valor
             * @description null quando indisponível (ou em cauda aberta, no percentil)
             */
            valor: number | null;
            /**
             * Unidade
             * @description "meses", "%", "vezes", "R$" ou "percentil"
             */
            unidade: string | null;
            /**
             * Rotulo
             * @description posição em texto (ex. acima de P99,9), no item dos EUA
             */
            rotulo: string | null;
            /**
             * Explicacao
             * @description frase em português com os números formatados
             */
            explicacao: string | null;
            referencia: components["schemas"]["ReferenciaItem"] | null;
            /**
             * Motivo
             * @description por que não há resultado, quando indisponível
             */
            motivo: string | null;
            /** Avisos */
            avisos: string[];
        };
        /** ItemMapa */
        ItemMapa: {
            /**
             * Codigo
             * @description código IBGE da UF ou código do país (ISO_A3 das malhas)
             */
            codigo: string;
            /**
             * Sigla
             * @description sigla da UF; null para país
             */
            sigla: string | null;
            /**
             * Nome
             * @description nome da UF, ou do país na malha do mundo; null para país sem geometria na malha
             */
            nome: string | null;
            /**
             * Tem Geometria
             * @description país: está na malha do mundo (malhas/mundo.geojson) e pode ser desenhado; null para UF
             */
            tem_geometria: boolean | null;
            /**
             * Valor
             * @description valor da métrica; null quando indisponível
             */
            valor: number | null;
            /** Disponivel */
            disponivel: boolean;
            /** Motivo */
            motivo: string | null;
            fonte: components["schemas"]["Fonte"] | null;
        };
        /** ItemMapaUsuario */
        ItemMapaUsuario: {
            /**
             * Rotulo
             * @description recorte do item, ex. "Brasil", "São Paulo"
             */
            rotulo: string;
            /**
             * Valor Usado
             * @description valor do perfil já convertido para a moeda e a base de preço
             */
            valor_usado: number | null;
            resultado: components["schemas"]["Resultado"];
            /** @description origem da distribuição; null quando indisponível */
            fonte: components["schemas"]["Fonte"] | null;
            /**
             * Ano
             * @description ano da distribuição usada
             */
            ano: number | null;
            /**
             * Moeda
             * @description moeda do valor usado
             */
            moeda: string | null;
            /**
             * Base Preco
             * @description base de preço do valor usado
             */
            base_preco: string | null;
            /**
             * Conversoes
             * @description cada conversão aplicada, em português
             */
            conversoes: string[];
            /** @description tamanho do universo e quantos ficam abaixo do perfil; null quando o release não o tem */
            populacao: components["schemas"]["Populacao"] | null;
            /**
             * Codigo
             * @description código IBGE da UF ou código do país (ISO_A3 das malhas)
             */
            codigo: string;
            /**
             * Sigla
             * @description sigla da UF; null para país
             */
            sigla: string | null;
            /**
             * Nome
             * @description nome da UF, ou do país na malha do mundo; null para país sem geometria na malha
             */
            nome: string | null;
            /**
             * Tem Geometria
             * @description país: está na malha do mundo (malhas/mundo.geojson) e pode ser desenhado; null para UF
             */
            tem_geometria: boolean | null;
        };
        /** ItemResultado */
        ItemResultado: {
            /**
             * Rotulo
             * @description recorte do item, ex. "Brasil", "São Paulo"
             */
            rotulo: string;
            /**
             * Valor Usado
             * @description valor do perfil já convertido para a moeda e a base de preço
             */
            valor_usado: number | null;
            resultado: components["schemas"]["Resultado"];
            /** @description origem da distribuição; null quando indisponível */
            fonte: components["schemas"]["Fonte"] | null;
            /**
             * Ano
             * @description ano da distribuição usada
             */
            ano: number | null;
            /**
             * Moeda
             * @description moeda do valor usado
             */
            moeda: string | null;
            /**
             * Base Preco
             * @description base de preço do valor usado
             */
            base_preco: string | null;
            /**
             * Conversoes
             * @description cada conversão aplicada, em português
             */
            conversoes: string[];
            /** @description tamanho do universo e quantos ficam abaixo do perfil; null quando o release não o tem */
            populacao: components["schemas"]["Populacao"] | null;
        };
        /** Limiares */
        Limiares: {
            /** Camada */
            camada: string;
            /** Metrica */
            metrica: string;
            /** Rotulo Metrica */
            rotulo_metrica: string;
            /** Unidade */
            unidade: string;
            /** Moeda */
            moeda: string;
            /** Series */
            series: components["schemas"]["SerieLimiar"][];
            /** Avisos */
            avisos: string[];
            /**
             * Fontes Auxiliares
             * @description fontes das conversões usadas: IPCA (BCB SGS 433), PPC (WDI) ou PTAX (BCB SGS 3694) e, quando há o aviso da conferência, a SIDRA 7526; vazio se a série já é constante
             */
            fontes_auxiliares: components["schemas"]["Fonte"][];
        };
        /** LinhaVarejo */
        LinhaVarejo: {
            /** Segmento */
            segmento: string;
            /** Produto */
            produto: string;
            /**
             * Nivel
             * @description segmento, grupo_de_produto ou subitem_da_tvm
             */
            nivel: string;
            /** Volume Brl */
            volume_brl: number | null;
            /** Contas */
            contas: number | null;
            /**
             * Volume Medio Por Conta Brl
             * @description volume dividido por contas: por conta, não por pessoa
             */
            volume_medio_por_conta_brl: number | null;
            /** Contas Sao Cpfs */
            contas_sao_cpfs: boolean;
            /** Dupla Contagem */
            dupla_contagem: boolean;
        };
        /** Liquidez */
        Liquidez: {
            brasil: components["schemas"]["BrasilLiquidez"];
            eua: components["schemas"]["EUALiquidez"];
            /** Lacunas */
            lacunas: components["schemas"]["app__schemas__liquidez__Lacuna"][];
        };
        /** Mapa */
        Mapa: {
            /** Camada */
            camada: string;
            /**
             * Nivel
             * @enum {string}
             */
            nivel: "uf" | "pais";
            /** Metrica */
            metrica: string;
            /**
             * Rotulo Metrica
             * @description ex. "P50" ou "média do bin nacional que cruza P50"
             */
            rotulo_metrica: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            /** Moeda */
            moeda: string;
            /** Base Preco */
            base_preco: string;
            /** Ano */
            ano: number;
            /**
             * Itens
             * @description UFs em ordem de código IBGE ou países em ordem de código
             */
            itens: components["schemas"]["ItemMapa"][];
            /** @description fonte comum aos itens; a localização vai do primeiro ao último */
            fonte: components["schemas"]["Fonte"];
            /** Avisos */
            avisos: string[];
        };
        /** MapaUsuario */
        MapaUsuario: {
            /** Camada */
            camada: string;
            /**
             * Nivel
             * @enum {string}
             */
            nivel: "uf" | "pais";
            /** Titulo */
            titulo: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            /**
             * Ano
             * @description ano das distribuições usadas; null se nenhuma estava disponível
             */
            ano: number | null;
            /** Itens */
            itens: components["schemas"]["ItemMapaUsuario"][];
            /** Avisos */
            avisos: string[];
        };
        /** Marco */
        Marco: {
            /**
             * Codigo
             * @description investe, so_poupanca ou private
             */
            codigo: string;
            /** Rotulo */
            rotulo: string;
            /**
             * Limiar Brl
             * @description valor de corte em R$, quando o marco tem um; senão null
             */
            limiar_brl: number | null;
            /**
             * Pessoas
             * @description pessoas no marco, como a fonte publica; null se não publica
             */
            pessoas: number | null;
            /**
             * Fracao Da Populacao Adulta
             * @description fração (0 a 1) da população de 16 anos ou mais; null se não há como calcular
             */
            fracao_da_populacao_adulta: number | null;
            /**
             * Aproximado
             * @description algum número do marco é aproximado na fonte ou derivado aqui
             */
            aproximado: boolean;
            /** Universo */
            universo: string;
            fonte: components["schemas"]["FonteLiquidez"];
            /**
             * Pagina
             * @description página do documento de origem, quando há
             */
            pagina: number | null;
            /**
             * Trecho
             * @description trecho literal do documento de origem, quando há
             */
            trecho: string | null;
            /** Avisos */
            avisos: string[];
        };
        /** ParametrosDistribuicao */
        ParametrosDistribuicao: {
            /**
             * Ano
             * @description ano das séries; null = mais recente de cada uma
             */
            ano?: number | null;
            /**
             * Uf
             * @description sigla da UF (séries brasileiras por UF)
             */
            uf?: string | null;
            /**
             * Sexo
             * @description br_condicional
             */
            sexo?: ("masculino" | "feminino" | "total") | null;
            /**
             * Faixa Etaria
             * @description br_condicional (PNADC) ou eua_patrimonio (SCF), ex. 35-44
             */
            faixa_etaria?: string | null;
            /**
             * Conceito
             * @description conceito da RFB em br_irpf (padrão RB4)
             */
            conceito?: ("RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10") | null;
            /**
             * Pais
             * @description mundo_bem_estar: só a curva nacional deste país (padrão: as duas)
             */
            pais?: ("BRA" | "USA") | null;
            /**
             * Moeda
             * @description converte os limiares para R$ ou US$ (camadas em R$ ou US$); null = moeda da fonte
             */
            moeda?: ("brl" | "usd") | null;
            /**
             * Conversao
             * @description fator da conversão de moeda: PPC de consumo privado (padrão) ou PTAX média
             */
            conversao?: ("ppc" | "cambio") | null;
            /**
             * Pontos
             * @description máximo de pontos por série
             * @default 200
             */
            pontos: number;
        };
        /** ParametrosReferencias */
        ParametrosReferencias: {
            /**
             * Ano
             * @description ano da fonte; null = mais recente
             */
            ano?: number | null;
            /**
             * Uf
             * @description benchmarks: acrescenta as séries da UF às do Brasil
             */
            uf?: string | null;
            /**
             * Sexo
             * @description benchmarks: só as séries deste sexo (padrão: as duas; a RFB não publica ambos os sexos por faixa etária)
             */
            sexo?: ("masculino" | "feminino") | null;
        };
        /** Participacoes */
        Participacoes: {
            /**
             * Top 1
             * @description parcela do total com o 1% do topo, em %
             */
            top_1: number;
            /**
             * Top 10
             * @description parcela do total com os 10% do topo, em %
             */
            top_10: number;
            /**
             * Metade Inferior
             * @description parcela do total com os 50% de baixo, em %
             */
            metade_inferior: number;
        };
        /**
         * PedidoComparacao
         * @description O mesmo perfil do POST /posicao; os valores do usuário só trafegam neste corpo.
         */
        PedidoComparacao: {
            perfil: components["schemas"]["Perfil"];
        };
        /**
         * PedidoComparacaoLiquidez
         * @description O mesmo perfil do POST /posicao; os valores do usuário só trafegam neste corpo.
         */
        PedidoComparacaoLiquidez: {
            perfil: components["schemas"]["Perfil"];
        };
        /**
         * PedidoMapa
         * @description Perfil e filtros; o perfil é posicionado em cada UF (perfil.uf é ignorado) ou país.
         * @example {
         *       "filtros": {
         *         "data_referencia": [
         *           2026,
         *           10
         *         ]
         *       },
         *       "perfil": {
         *         "bens": 800000,
         *         "dividas": 100000,
         *         "idade": 35,
         *         "pessoas_na_familia": 3,
         *         "renda_familiar_mensal": 10000,
         *         "renda_pessoal_mensal": 6000,
         *         "sexo": "masculino",
         *         "uf": "SP"
         *       }
         *     }
         */
        PedidoMapa: {
            perfil: components["schemas"]["Perfil"];
            /**
             * @default {
             *       "conceito_ir": "RB4",
             *       "conversao_eua": "ppc"
             *     }
             */
            filtros: components["schemas"]["Filtros"];
        };
        /**
         * PedidoPosicao
         * @example {
         *       "filtros": {
         *         "data_referencia": [
         *           2026,
         *           10
         *         ]
         *       },
         *       "perfil": {
         *         "bens": 800000,
         *         "dividas": 100000,
         *         "idade": 35,
         *         "pessoas_na_familia": 3,
         *         "renda_familiar_mensal": 10000,
         *         "renda_pessoal_mensal": 6000,
         *         "sexo": "masculino",
         *         "uf": "SP"
         *       }
         *     }
         */
        PedidoPosicao: {
            perfil: components["schemas"]["Perfil"];
            /**
             * @default {
             *       "conceito_ir": "RB4",
             *       "conversao_eua": "ppc"
             *     }
             */
            filtros: components["schemas"]["Filtros"];
        };
        /**
         * PedidoSerie
         * @description Perfil e filtros; filtros.ano não se aplica, pois a série percorre todos os anos da camada.
         * @example {
         *       "filtros": {
         *         "data_referencia": [
         *           2026,
         *           10
         *         ]
         *       },
         *       "perfil": {
         *         "bens": 800000,
         *         "dividas": 100000,
         *         "idade": 35,
         *         "pessoas_na_familia": 3,
         *         "renda_familiar_mensal": 10000,
         *         "renda_pessoal_mensal": 6000,
         *         "sexo": "masculino",
         *         "uf": "SP"
         *       }
         *     }
         */
        PedidoSerie: {
            perfil: components["schemas"]["Perfil"];
            /**
             * @default {
             *       "conceito_ir": "RB4",
             *       "conversao_eua": "ppc"
             *     }
             */
            filtros: components["schemas"]["FiltrosSerie"];
        };
        /** PercentilEUA */
        PercentilEUA: {
            /** Percentil */
            percentil: number;
            /**
             * Valor Usd
             * @description limite superior do percentil, em US$ de 2025
             */
            valor_usd: number;
            /**
             * Valor Brl
             * @description o mesmo valor em R$, por modo de conversão (ppc, cambio), sem deflação
             */
            valor_brl: {
                [key: string]: number;
            };
        };
        /**
         * Perfil
         * @description Valores do usuário em R$ correntes da data de referência; campo omitido ou null = não informado.
         */
        Perfil: {
            /** Renda Pessoal Mensal */
            renda_pessoal_mensal?: number | null;
            /** Renda Familiar Mensal */
            renda_familiar_mensal?: number | null;
            /** Pessoas Na Familia */
            pessoas_na_familia?: number | null;
            /** Idade */
            idade?: number | null;
            /** Sexo */
            sexo?: ("masculino" | "feminino") | null;
            /**
             * Uf
             * @description sigla da UF, em qualquer caixa; normalizada para maiúsculas
             */
            uf?: string | null;
            /** Escolaridade */
            escolaridade?: string | null;
            /**
             * Bens
             * @description bens e direitos brutos
             */
            bens?: number | null;
            /** Dividas */
            dividas?: number | null;
            /**
             * Investimentos
             * @description patrimônio em aplicações financeiras e saldo em conta — sem imóveis, veículos nem participação em empresa fechada; só /liquidez/comparacao o usa
             */
            investimentos?: number | null;
        };
        /** Ponto */
        Ponto: {
            /** Percentil */
            percentil: number;
            /** Valor */
            valor: number;
        };
        /** PontoLimiar */
        PontoLimiar: {
            /** Ano */
            ano: number;
            /**
             * Valor
             * @description limiar como publicado; null acima do último limiar do ano
             */
            valor: number | null;
            /**
             * Base Preco
             * @description base de preço do valor publicado
             */
            base_preco: string;
            /**
             * Valor Real
             * @description o limiar na base_preco_real da série
             */
            valor_real: number | null;
            /**
             * Projecao
             * @description ano de projeção ou nowcast (só no mundo)
             */
            projecao: boolean;
            /**
             * Interpolado
             * @description o percentil não é publicado no ano; valor interpolado (em log)
             */
            interpolado: boolean;
            fonte: components["schemas"]["Fonte"];
        };
        /** PontoLorenz */
        PontoLorenz: {
            /**
             * Pop Acum
             * @description população acumulada, em % do universo (0 a 100)
             */
            pop_acum: number;
            /**
             * Renda Acum
             * @description valor acumulado, em % do total (0 a 100)
             */
            renda_acum: number;
        };
        /** PontoReferencia */
        PontoReferencia: {
            /**
             * Faixa Idade
             * @description faixa etária como a fonte a publica, ex. 31-40 ou <35
             */
            faixa_idade: string;
            /**
             * Valor
             * @description valor publicado; null quando a fonte o suprime
             */
            valor: number | null;
            /**
             * Notas
             * @description ressalva da fonte sobre este valor
             */
            notas: string | null;
            fonte: components["schemas"]["Fonte"];
        };
        /** PontoSerieUsuario */
        PontoSerieUsuario: {
            /** Ano */
            ano: number;
            /**
             * Projecao
             * @description ano de projeção ou nowcast (só no mundo)
             */
            projecao: boolean;
            /** Disponivel */
            disponivel: boolean;
            /** Motivo */
            motivo: string | null;
            /**
             * Itens
             * @description os itens da camada neste ano, como em /posicao
             */
            itens: components["schemas"]["ItemResultado"][];
            /** Avisos */
            avisos: string[];
        };
        /** Populacao */
        Populacao: {
            /**
             * Total
             * @description tamanho do universo da distribuição (pessoas, declarantes ou famílias)
             */
            total: number;
            /**
             * Unidade
             * @description "pessoas", "declarantes" ou "famílias"
             */
            unidade: string;
            /** @description de onde vem a contagem */
            fonte: components["schemas"]["Fonte"];
            /**
             * N Amostra
             * @description entrevistas na célula, quando a fonte é uma pesquisa amostral
             */
            n_amostra: number | null;
            /**
             * Nota
             * @description quando a contagem vem de outro dataset da mesma pesquisa
             */
            nota: string | null;
            /**
             * Abaixo
             * @description quantos do universo ficam abaixo do perfil (total vezes percentil, sobre 100); null sem percentil pontual (cauda aberta, faixa ou indisponível)
             */
            abaixo: number | null;
        };
        /**
         * Recorte
         * @description Faixa etária e sexo pedidos direto, no lugar dos derivados do perfil (idade e sexo).
         */
        Recorte: {
            /**
             * Faixa Etaria
             * @description faixa como a fonte a nomeia (ex. 35-44 na PNADC e no SCF, <35 no SCF); vale em br_condicional e eua_patrimonio, no lugar da faixa da idade; faixa que a fonte não tem deixa o item indisponível
             */
            faixa_etaria?: string | null;
            /**
             * Sexo
             * @description br_condicional: no lugar do sexo do perfil; total = célula de ambos os sexos
             */
            sexo?: ("masculino" | "feminino" | "total") | null;
        };
        /** Recortes */
        Recortes: {
            /**
             * Faixas Etarias
             * @description faixas etárias com séries publicadas, pela idade inicial
             */
            faixas_etarias: string[];
            /**
             * Sexos
             * @description sexos com séries publicadas (sem o total)
             */
            sexos: string[];
        };
        /** Referencia */
        Referencia: {
            /**
             * Nome
             * @description pessoa da lista usada na comparação; null no piso de US$ 1 bilhão
             */
            nome: string | null;
            /**
             * Patrimonio Usd
             * @description patrimônio estimado dessa referência, em US$
             */
            patrimonio_usd: number;
            /**
             * Rank
             * @description rank na lista da Forbes; null onde não há pessoa
             */
            rank: number | null;
            /** Descricao */
            descricao: string;
        };
        /** ReferenciaItem */
        ReferenciaItem: {
            /** Descricao */
            descricao: string;
            /** Valor */
            valor: number | null;
            /** Unidade */
            unidade: string | null;
            fonte: components["schemas"]["FonteLiquidez"] | null;
        };
        /** Referencias */
        Referencias: {
            /** Camada */
            camada: string;
            /** Disponivel */
            disponivel: boolean;
            /**
             * Motivo
             * @description por que a camada não tem referências por faixa etária
             */
            motivo: string | null;
            /** Series */
            series: components["schemas"]["SerieReferencia"][];
            /**
             * Avisos
             * @description ressalvas: referência não é percentil, moeda e base de preço
             */
            avisos: string[];
        };
        /** Release */
        Release: {
            /** Versao */
            versao: string;
            /**
             * Gerado Em
             * @description data de geração do release (ISO 8601)
             */
            gerado_em: string;
            /**
             * Tabelas
             * @description por arquivo do release
             */
            tabelas: {
                [key: string]: components["schemas"]["Tabela"];
            };
            /** Linhas Por Dataset Id */
            linhas_por_dataset_id: {
                [key: string]: number;
            };
        };
        /** RespostaComparacao */
        RespostaComparacao: {
            /** Release */
            release: string;
            /**
             * Data Corte
             * @description data de corte da lista da Forbes
             */
            data_corte: string;
            /** @description null se o release não tem câmbio */
            conversao: components["schemas"]["Conversao"] | null;
            /** Itens */
            itens: components["schemas"]["ItemComparacao"][];
            /** Avisos */
            avisos: string[];
        };
        /** RespostaComparacaoLiquidez */
        RespostaComparacaoLiquidez: {
            /** Release */
            release: string;
            /** @description conversão R$ para US$ usada no item dos EUA; null quando ele está indisponível */
            conversao: components["schemas"]["ConversaoLiquidez"] | null;
            /** Itens */
            itens: components["schemas"]["ItemComparacaoLiquidez"][];
            /** Avisos */
            avisos: string[];
        };
        /** RespostaPosicao */
        RespostaPosicao: {
            /**
             * Release
             * @description versão do release usado
             */
            release: string;
            /**
             * Camadas
             * @description todas as camadas registradas, em ordem de id
             */
            camadas: components["schemas"]["ResultadoCamada"][];
        };
        /** Resultado */
        Resultado: {
            /**
             * Disponivel
             * @description false quando não há como calcular; ver motivo
             */
            disponivel: boolean;
            /**
             * Percentil
             * @description percentil (0 a 100); null em cauda aberta ou indisponível
             */
            percentil: number | null;
            /**
             * Faixa
             * @description (mínimo, máximo) de percentis compatíveis
             */
            faixa: [
                number,
                number
            ] | null;
            /**
             * Cauda Aberta
             * @description valor acima do último limiar publicado
             */
            cauda_aberta: boolean;
            /**
             * Cauda Inferior
             * @description valor abaixo do primeiro limiar, sem âncora em zero
             */
            cauda_inferior: boolean;
            /**
             * Rotulo
             * @description texto da posição, ex. "acima de P99,99"
             */
            rotulo: string | null;
            /**
             * Motivo
             * @description por que não está disponível
             */
            motivo: string | null;
            /**
             * Avisos
             * @description ressalvas sobre o resultado
             */
            avisos: string[];
        };
        /** ResultadoCamada */
        ResultadoCamada: {
            /**
             * Camada
             * @description id da camada
             */
            camada: string;
            /** Titulo */
            titulo: string;
            /**
             * Universo
             * @description população com que o perfil é comparado
             */
            universo: string;
            /**
             * Unidade
             * @description unidade dos valores
             */
            unidade: string;
            /** Resultados */
            resultados: components["schemas"]["ItemResultado"][];
            /** Disponivel */
            disponivel: boolean;
            /**
             * Motivo
             * @description por que a camada não está disponível
             */
            motivo: string | null;
            /** Avisos */
            avisos: string[];
        };
        /** SalarioMinimo */
        SalarioMinimo: {
            /**
             * Valor
             * @description R$ por mês
             */
            valor: number;
            /** Fonte */
            fonte: string;
            /** Ano */
            ano: number;
        };
        /** Saude */
        Saude: {
            /**
             * Status
             * @constant
             */
            status: "ok";
            /**
             * Release
             * @description versão do release carregado
             */
            release: string;
            /**
             * Camadas
             * @description ids das camadas registradas
             */
            camadas: string[];
            /**
             * Carregado Em
             * Format: date-time
             * @description quando o release foi carregado (UTC)
             */
            carregado_em: string;
        };
        /** SegmentosVarejo */
        SegmentosVarejo: {
            fonte: components["schemas"]["FonteLiquidez"];
            /** Linhas */
            linhas: components["schemas"]["LinhaVarejo"][];
            /** @description a fonte diz que cada instituição define o critério: não há piso uniforme */
            criterio_de_alta_renda: components["schemas"]["CriterioAltaRenda"] | null;
            /** Avisos */
            avisos: string[];
        };
        /** Serie */
        Serie: {
            /** Rotulo */
            rotulo: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            /** Moeda */
            moeda: string;
            /** Base Preco */
            base_preco: string;
            /** Ano */
            ano: number;
            fonte: components["schemas"]["Fonte"];
            /**
             * Pontos
             * @description subamostra que mantém o primeiro e o último ponto e os mais próximos de P50, P90 e P99
             */
            pontos: components["schemas"]["Ponto"][];
            /**
             * Ultimo Percentil
             * @description último limiar publicado; acima dele a cauda é aberta
             */
            ultimo_percentil: number;
            /** Anos Disponiveis */
            anos_disponiveis: number[];
            /**
             * Avisos
             * @description ressalvas sobre a série
             */
            avisos: string[];
            /**
             * Conversao
             * @description como os valores foram levados a outra moeda (fator e ano); null = moeda da fonte
             */
            conversao?: string | null;
            /** @description tabela do fator de conversão (PPC ou PTAX) */
            fonte_conversao?: components["schemas"]["Fonte"] | null;
        };
        /** SerieIndisponivel */
        SerieIndisponivel: {
            /** Rotulo */
            rotulo: string;
            /** Motivo */
            motivo: string;
        };
        /** SerieLimiar */
        SerieLimiar: {
            /** Rotulo */
            rotulo: string;
            /** Universo */
            universo: string;
            /**
             * Base Preco Real
             * @description preços do último ano pelo IPCA (média anual; dezembro para estoques), ou a base constante já publicada pela fonte
             */
            base_preco_real: string;
            /** Pontos */
            pontos: components["schemas"]["PontoLimiar"][];
        };
        /** SerieReferencia */
        SerieReferencia: {
            /**
             * Rotulo
             * @description ex. "média de rendimento total, Brasil, masculino"
             */
            rotulo: string;
            /** Universo */
            universo: string;
            /** Recorte Geo */
            recorte_geo: string;
            /**
             * Variavel
             * @description ex. rendimento_total, bens_e_direitos, net_worth
             */
            variavel: string;
            /**
             * Estatistica
             * @enum {string}
             */
            estatistica: "media" | "mediana";
            /**
             * Sexo
             * @description "masculino" ou "feminino"; "total" no SCF (famílias)
             */
            sexo: string;
            /** Unidade */
            unidade: string;
            /** Moeda */
            moeda: string;
            /** Base Preco */
            base_preco: string;
            /** Ano */
            ano: number;
            /**
             * Pontos
             * @description uma faixa etária por ponto, da mais nova à mais velha
             */
            pontos: components["schemas"]["PontoReferencia"][];
        };
        /** SerieUsuario */
        SerieUsuario: {
            /** Camada */
            camada: string;
            /** Titulo */
            titulo: string;
            /** Universo */
            universo: string;
            /** Unidade */
            unidade: string;
            /** Pontos */
            pontos: components["schemas"]["PontoSerieUsuario"][];
            /**
             * Avisos
             * @description ressalvas da série, ex. a conferência com a SIDRA 7526
             */
            avisos: string[];
            /**
             * Fontes Auxiliares
             * @description fontes das conversões usadas: IPCA (BCB SGS 433), PPC (WDI) ou PTAX (BCB SGS 3694) e, quando há o aviso da conferência, a SIDRA 7526
             */
            fontes_auxiliares: components["schemas"]["Fonte"][];
        };
        /** Tabela */
        Tabela: {
            /** Linhas */
            linhas: number;
            /** Sha256 */
            sha256: string;
        };
        /** TipoDeAplicacao */
        TipoDeAplicacao: {
            /** Grupo Codigo */
            grupo_codigo: string;
            /** Grupo */
            grupo: string;
            /** Tipo Codigo */
            tipo_codigo: string;
            /** Tipo */
            tipo: string;
            /** Valor Brasil Brl */
            valor_brasil_brl: number;
            /** Valor Exterior Brl */
            valor_exterior_brl: number;
            /** Valor Total Brl */
            valor_total_brl: number;
        };
        /** Lacuna */
        app__schemas__faixas_irpf__Lacuna: {
            /**
             * Codigo
             * @description faixa_aberta, celulas_suprimidas, posicao_na_faixa_nao_observada, ...
             */
            codigo: string;
            /**
             * Texto
             * @description o que os dados não dizem, em português
             */
            texto: string;
        };
        /** Lacuna */
        app__schemas__liquidez__Lacuna: {
            /** Codigo */
            codigo: string;
            /** Texto */
            texto: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    saude_api_v1_saude_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Saude"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    fontes_api_v1_metadados_fontes_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FonteCatalogo"][];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    release__api_v1_metadados_release_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Release"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    camadas_api_v1_metadados_camadas_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Camada"][];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    posicao_api_v1_posicao_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PedidoPosicao"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RespostaPosicao"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    distribuicoes_api_v1_distribuicoes__camada__get: {
        parameters: {
            query?: {
                /** @description ano das séries; null = mais recente de cada uma */
                ano?: number | null;
                /** @description sigla da UF (séries brasileiras por UF) */
                uf?: string | null;
                /** @description br_condicional */
                sexo?: ("masculino" | "feminino" | "total") | null;
                /** @description br_condicional (PNADC) ou eua_patrimonio (SCF), ex. 35-44 */
                faixa_etaria?: string | null;
                /** @description conceito da RFB em br_irpf (padrão RB4) */
                conceito?: ("RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10") | null;
                /** @description mundo_bem_estar: só a curva nacional deste país (padrão: as duas) */
                pais?: ("BRA" | "USA") | null;
                /** @description converte os limiares para R$ ou US$ (camadas em R$ ou US$); null = moeda da fonte */
                moeda?: ("brl" | "usd") | null;
                /** @description fator da conversão de moeda: PPC de consumo privado (padrão) ou PTAX média */
                conversao?: ("ppc" | "cambio") | null;
                /** @description máximo de pontos por série */
                pontos?: number;
            };
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Distribuicoes"];
                };
            };
            /** @description camada inexistente ou combinação sem dados */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    distribuicoes_do_perfil_api_v1_distribuicoes__camada__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ParametrosDistribuicao"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Distribuicoes"];
                };
            };
            /** @description camada inexistente ou combinação sem dados */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    concentracao_api_v1_concentracao__camada__get: {
        parameters: {
            query?: {
                /** @description ano da fonte; null = mais recente; até o ano corrente */
                ano?: number | null;
                /** @description conceito de renda da RFB; só em br_irpf (padrão RB4) */
                conceito?: ("RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10") | null;
            };
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Concentracao"];
                };
            };
            /** @description camada inexistente ou sem dados no ano */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    mapa_api_v1_mapa__camada__get: {
        parameters: {
            query?: {
                /** @description camadas brasileiras: pN com N entre os percentis publicados (padrão p50); mundo_bem_estar: media ou media_bin_p10, _p25, _p50, _p75, _p90, _p99 (padrão media_bin_p50) */
                metrica?: string | null;
                /** @description null = mais recente (no mundo, o mais recente observado, não projeção) */
                ano?: number | null;
                /** @description br_irpf: a RFB só publica UFs no conceito RB4 (o padrão) */
                conceito?: ("RTB" | "RB1" | "RB2" | "RB3" | "RB4" | "RB5" | "RB6" | "RB7" | "RB8" | "RB9" | "RB10") | null;
            };
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Mapa"];
                };
            };
            /** @description camada inexistente, sem mapa ou sem dados no ano */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    mapa_usuario_api_v1_mapa__camada__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PedidoMapa"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MapaUsuario"];
                };
            };
            /** @description camada inexistente, sem mapa ou sem dados no ano */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    serie_api_v1_serie__camada__get: {
        parameters: {
            query?: {
                /** @description pN com 0 ≤ N ≤ 100 (padrão p50); interpolado se não publicado; acima do último percentil publicado na camada, 422 entrada_incompativel */
                metrica?: string | null;
                /** @description br_populacao_pc: inclui a série da UF além da do Brasil */
                uf?: string | null;
            };
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Limiares"];
                };
            };
            /** @description camada inexistente ou sem série histórica */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    serie_usuario_api_v1_serie__camada__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PedidoSerie"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SerieUsuario"];
                };
            };
            /** @description camada inexistente ou sem série histórica */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    referencias_api_v1_referencias__camada__get: {
        parameters: {
            query?: {
                /** @description ano da fonte; null = mais recente */
                ano?: number | null;
                /** @description benchmarks: acrescenta as séries da UF às do Brasil */
                uf?: string | null;
                /** @description benchmarks: só as séries deste sexo (padrão: as duas; a RFB não publica ambos os sexos por faixa etária) */
                sexo?: ("masculino" | "feminino") | null;
            };
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Referencias"];
                };
            };
            /** @description camada inexistente ou sem referências no ano */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    referencias_do_perfil_api_v1_referencias__camada__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camada: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ParametrosReferencias"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Referencias"];
                };
            };
            /** @description camada inexistente ou sem referências no ano */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    faixas_topo_api_v1_irpf_faixas_topo_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FaixasTopo"];
                };
            };
            /** @description release sem as faixas de rendimento do IRPF */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    grandes_fortunas_api_v1_grandes_fortunas_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GrandesFortunas"];
                };
            };
            /** @description release sem a lista de grandes fortunas */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    comparacao_api_v1_grandes_fortunas_comparacao_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PedidoComparacao"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RespostaComparacao"];
                };
            };
            /** @description release sem a lista de grandes fortunas */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    liquidez_api_v1_liquidez_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Liquidez"];
                };
            };
            /** @description release sem as tabelas de liquidez */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
    comparacao_api_v1_liquidez_comparacao_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PedidoComparacaoLiquidez"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RespostaComparacaoLiquidez"];
                };
            };
            /** @description release sem as tabelas de liquidez */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description corpo da requisição acima de 16 KiB */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description entrada inválida */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description limite de requisições por minuto excedido; ver Retry-After */
            429: {
                headers: {
                    /** @description segundos até a próxima requisição caber */
                    "Retry-After"?: number;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description erro interno */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
            /** @description release não carregado */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Erro"];
                };
            };
        };
    };
}
