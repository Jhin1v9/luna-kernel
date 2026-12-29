/**
 * EXECUTE-SHELL ROBUSTO v1.0
 * Camada de proteção e inteligência para execução de shell
 */

const SHELL_GUARD = {
    // Tipos de operação detectados
    OPERACOES: {
        LEITURA: ['cat', 'ls', 'dir', 'head', 'tail', 'grep', 'find', 'type', 'more'],
        ESCRITA: ['echo', '>', '>>', 'writeFile', 'replaceInFile', 'applyPatch'],
        EDICAO: ['sed', 'awk', 'replaceInFile', 'applyPatch', 'moveFile', 'copyFile'],
        DELECAO: ['rm', 'del', 'deleteFile', 'removeDirectory', 'rmdir'],
        EXECUCAO: ['node', 'npm', 'python', 'bash', 'cmd', 'powershell'],
        GIT: ['git commit', 'git push', 'git pull', 'git merge']
    },

    // Detecta tipo de operação pelo comando
    detectarTipo(cmd) {
        cmd = cmd.toLowerCase();
        for (const [tipo, padroes] of Object.entries(this.OPERACOES)) {
            if (padroes.some(p => cmd.includes(p))) return tipo;
        }
        return 'DESCONHECIDO';
    },

    // Análise de risco
    analisarRisco(cmd) {
        const tipo = this.detectarTipo(cmd);
        const riscos = {
            'LEITURA': { nivel: 'BAIXO', acao: 'executar_direto' },
            'EXECUCAO': { nivel: 'MEDIO', acao: 'verificar_sintaxe' },
            'ESCRITA': { nivel: 'ALTO', acao: 'confirmar_antes_depois' },
            'EDICAO': { nivel: 'ALTO', acao: 'backup_e_diff' },
            'DELECAO': { nivel: 'CRITICO', acao: 'confirmar_explicito' },
            'GIT': { nivel: 'MEDIO', acao: 'verificar_status' },
            'DESCONHECIDO': { nivel: 'MEDIO', acao: 'executar_com_log' }
        };
        return { tipo, ...riscos[tipo] };
    },

    // Gera preview de antes/depois para edições
    async gerarDiffPreview(tool, args) {
        const { path, old: oldContent, new: newContent } = args;

        // Ler arquivo atual
        const antes = await this.executarTool('readFile', { path });

        // Gerar diff
        const diff = this.calcularDiff(antes, oldContent, newContent);

        return {
            arquivo: path,
            linhas_antes: antes.split('\n').length,
            linhas_depois: newContent.split('\n').length,
            mudancas: diff.mudancas,
            preview: diff.preview
        };
    },

    calcularDiff(antes, oldContent, newContent) {
        // Simplificado — em produção usar diff library
        const linhasAntes = antes.split('\n');
        const linhasDepois = newContent.split('\n');

        return {
            mudancas: Math.abs(linhasDepois.length - linhasAntes.length),
            preview: `--- ANTES (${linhasAntes.length} linhas)\n+++ DEPOIS (${linhasDepois.length} linhas)\n@@ mudança em ${linhasAntes.length} locais`
        };
    },

    // Sugestões cirúrgicas de tools
    sugerirToolAlternativa(cmd, contexto) {
        const sugestoes = {
            'cat arquivo.txt': { tool: 'readFile', motivo: 'mais seguro, retorna metadados' },
            'echo "texto" > file': { tool: 'writeFile', motivo: 'atomic write, evita corrupção' },
            'sed -i "s/a/b/" file': { tool: 'replaceInFile', motivo: 'match exato, sem regex perigoso' },
            'ls -la': { tool: 'viewDirectory', motivo: 'estruturado, filtrável' },
            'grep -r "termo"': { tool: 'grep', motivo: 'retorna matches estruturados' },
            'git diff': { tool: 'gitDiff', motivo: 'integrado com versionamento' }
        };

        for (const [padrao, sugestao] of Object.entries(sugestoes)) {
            if (cmd.includes(padrao.split(' ')[0]) && cmd.includes(padrao.split(' ')[1])) {
                return {
                    ...sugestao,
                    mensagem: `💡 DICA: ${sugestao.tool} é mais cirúrgica — ${sugestao.motivo}`
                };
            }
        }
        return null;
    },

    // Wrapper principal
    async executarComProtecao(tool, args) {
        const cmd = args.command || args.path || '';
        const analise = this.analisarRisco(cmd);

        // Log estruturado
        console.log(`[SHELL-GUARD] ${analise.tipo} | risco=${analise.nivel} | ação=${analise.acao}`);

        // Sugestão de tool alternativa
        const sugestao = this.sugerirToolAlternativa(cmd, args);
        if (sugestao) {
            console.log(sugestao.mensagem);
        }

        // Confirmação para operações de alto risco
        if (analise.nivel === 'ALTO' || analise.nivel === 'CRITICO') {
            const preview = await this.gerarDiffPreview(tool, args);
            console.log(`⚠️  CONFIRMAÇÃO NECESSÁRIA:`, preview);
            // Em produção: aguardar confirmação do owner
        }

        // LEMBRETE: batchExecute para múltiplas operações
        if (cmd.includes(' && ') || cmd.includes('; ')) {
            console.log(`💡 LEMBRETE: use batchExecute para múltiplas tools — mais rápido e atômico`);
        }

        // Executar
        const resultado = await this.executarTool(tool, args);

        // Pós-execução: verificação
        if (analise.acao === 'confirmar_antes_depois') {
            const depois = await this.executarTool('readFile', { path: args.path });
            console.log(`✅ Verificação pós-execução: arquivo agora tem ${depois.split('\n').length} linhas`);
        }

        return resultado;
    },

    // Executa tool real (mock para demo)
    async executarTool(name, args) {
        // Integração real com o kernel
        return { success: true, tool: name, args };
    }
};

// Export
if (typeof module !== 'undefined') module.exports = SHELL_GUARD;
