/**
 * Controle global do modo de manutenção do sistema.
 * Quando `true`, somente o Superadministrador acessa o aplicativo e consegue
 * pré-visualizar a página de manutenção; todas as rotas públicas e operacionais
 * exibem a tela de manutenção programada sem exposição de dados internos.
 */
export const SITE_IN_MAINTENANCE = false;
