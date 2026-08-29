export class ErroClaude extends Error {}

export class ClaudeIndisponivelError extends ErroClaude {
  public constructor(causa: unknown) {
    super('não foi possível conectar à API da Claude — verifique sua conexão de rede', { cause: causa });
    this.name = 'ClaudeIndisponivelError';
  }
}

export class ClaudeAutenticacaoError extends ErroClaude {
  public constructor(causa: unknown) {
    super('falha de autenticação na API da Claude — verifique a variável de ambiente ANTHROPIC_API_KEY', {
      cause: causa,
    });
    this.name = 'ClaudeAutenticacaoError';
  }
}

export class ClaudeLimiteDeTaxaError extends ErroClaude {
  public constructor(causa: unknown) {
    super('limite de taxa da API da Claude atingido — tente novamente em instantes', { cause: causa });
    this.name = 'ClaudeLimiteDeTaxaError';
  }
}

export class ClaudeModeloInvalidoError extends ErroClaude {
  public constructor(modelo: string, causa: unknown) {
    super(`modelo "${modelo}" não encontrado na API da Claude — verifique a variável de ambiente CLAUDE_MODEL`, {
      cause: causa,
    });
    this.name = 'ClaudeModeloInvalidoError';
  }
}

export class ClaudeRespostaInvalidaError extends ErroClaude {
  public constructor(motivo: string) {
    super(`resposta da Claude em formato inesperado: ${motivo}`);
    this.name = 'ClaudeRespostaInvalidaError';
  }
}
