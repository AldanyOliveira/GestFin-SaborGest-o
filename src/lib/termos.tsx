// Texto dos Termos de Uso e da Política de Privacidade (v2.0). Dados da empresa vêm das variáveis VITE_* (opcionais).
// Texto-base: peça a um advogado para revisar antes de usar com clientes.
export const TERMOS_VERSAO = "2.0";
export const TERMOS_VIGENCIA = "14/11/2026";
const env = import.meta.env as Record<string, string | undefined>;
const empresa = {
  nome: env.VITE_COMPANY_NAME || "SaborGestão",
  cnpj: env.VITE_COMPANY_CNPJ || "",
  cidade: env.VITE_COMPANY_CITY || "",
  email: env.VITE_CONTACT_EMAIL || "aldany@saborgestao.com.br",
  fone: env.VITE_COMPANY_PHONE || "(47) 99281-7412",
};
const H = ({ children }: { children: React.ReactNode }) => <h3 className="font-semibold text-foreground mt-4 first:mt-0">{children}</h3>;

export const TermosTexto = () => (
  <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
    <p><strong className="text-foreground">Termos de Uso e Política de Privacidade do GestFin</strong><br />Versão {TERMOS_VERSAO} · em vigor desde {TERMOS_VIGENCIA}</p>
    <H>1. Quem somos e o que você está aceitando</H>
    <p>O GestFin é um sistema de gestão financeira por conversa, oferecido por {empresa.nome}{empresa.cnpj ? `, inscrita no CNPJ ${empresa.cnpj}` : ""} (“Provedor”). Ao criar um login e marcar as confirmações desta tela, você (“Titular”) declara que leu e aceita estes Termos e a Política de Privacidade. Sem esse aceite o sistema não é liberado.</p>
    <H>2. Definições</H>
    <ul className="list-disc pl-5 space-y-1"><li><strong>Sistema:</strong> o aplicativo GestFin e seus recursos.</li><li><strong>Login:</strong> o conjunto de e-mail e senha criado para o Titular.</li><li><strong>Crédito:</strong> o prazo, em dias, durante o qual o acesso está liberado.</li></ul>
    <H>3. Acesso pessoal e intransferível</H>
    <p>O login e a senha são de <strong>uso exclusivo do Titular</strong>. É proibido compartilhar, emprestar, vender, divulgar ou permitir que terceiros usem o acesso. Somente o Titular pode acessar o Sistema com o seu login. Se outras pessoas (sócios, funcionários) precisarem de acesso, o Titular deve solicitar logins próprios ao Provedor.</p>
    <H>4. Responsabilidades do Titular</H>
    <ul className="list-disc pl-5 space-y-1"><li>Manter a senha em sigilo e usar uma senha forte, que não seja usada em outros serviços.</li><li>Responder por todas as ações realizadas com o seu login.</li><li>Avisar o Provedor imediatamente em caso de perda, roubo ou suspeita de uso indevido, para que a senha seja redefinida.</li><li>Usar o Sistema apenas para fins lícitos, no controle financeiro pessoal ou da sua empresa, e informar dados verdadeiros.</li><li>Não tentar burlar a segurança, acessar dados de outros usuários ou sobrecarregar o Sistema.</li></ul>
    <H>5. Crédito de uso, avisos, bloqueio e inadimplência</H>
    <p>O acesso funciona por Crédito, exibido em dias na tela. O Titular recebe um aviso por e-mail quando restarem <strong>5 dias</strong> e outro quando o Crédito terminar. Ao término do Crédito, ou em caso de inadimplência, o acesso poderá ser suspenso ou bloqueado até a regularização. Os dados são preservados por um período razoável para permitir a reativação, podendo ser excluídos após longa inatividade, mediante aviso prévio.</p>
    <H>6. Privacidade e proteção de dados pessoais (LGPD)</H>
    <p>O Provedor é o controlador dos dados e os trata conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).</p>
    <ul className="list-disc pl-5 space-y-1">
      <li><strong>Dados tratados:</strong> e-mail e senha (armazenada de forma criptografada e irreversível); lançamentos, categorias e demais informações que você registra; datas de cadastro e de acesso; e, no momento do aceite, data, hora, endereço IP e navegador, como comprovação do consentimento.</li>
      <li><strong>Finalidades e bases legais:</strong> fornecer o Sistema e manter sua conta (execução de contrato); garantir a segurança e prevenir fraudes (legítimo interesse); avisar sobre o Crédito e responder a solicitações (execução de contrato); cumprir obrigações legais.</li>
      <li><strong>Acesso do administrador:</strong> o administrador gerencia contas, créditos e bloqueios. Os dados financeiros são acessados somente quando necessário para suporte solicitado por você ou por obrigação legal.</li>
      <li><strong>Compartilhamento:</strong> não vendemos seus dados. Usamos fornecedores de infraestrutura para hospedagem, banco de dados e envio de e-mails (como Vercel, Supabase e Resend), que podem armazenar dados fora do Brasil, com garantias adequadas conforme a LGPD.</li>
      <li><strong>Segurança:</strong> conexão criptografada (HTTPS), senhas com hash, controle de acesso por papel e separação dos dados de cada empresa e usuário no banco de dados.</li>
      <li><strong>Retenção:</strong> os dados são mantidos enquanto a conta existir. Ao excluir a conta, os dados pessoais são apagados, salvo guarda necessária para cumprir obrigação legal ou exercer direitos em processos.</li>
      <li><strong>Seus direitos:</strong> confirmar o tratamento, acessar, corrigir, anonimizar, portar, eliminar dados, obter informações sobre compartilhamento e revogar o consentimento (art. 18 da LGPD). Para exercê-los, escreva para {empresa.email}{empresa.fone ? ` ou fale pelo telefone ${empresa.fone}` : ""}.</li>
      <li><strong>Cookies:</strong> usamos apenas o armazenamento necessário para manter você conectado. Não usamos cookies de publicidade.</li>
    </ul>
    <H>7. Disponibilidade, fase de testes e cópias</H>
    <p>O Sistema pode estar em fase de testes e sofrer interrupções, atualizações ou mudanças de funcionalidades. Recomendamos exportar cópias dos seus relatórios periodicamente.</p>
    <H>8. Limitação de responsabilidade</H>
    <p>O GestFin é uma ferramenta de organização. Não substitui contabilidade, consultoria financeira, jurídica ou tributária. O Titular é responsável pelas decisões tomadas com base nas informações do Sistema e pela exatidão dos dados lançados. O Provedor não responde por uso indevido decorrente de compartilhamento de senha pelo Titular.</p>
    <H>9. Propriedade intelectual</H>
    <p>O Sistema, sua marca, layout e código pertencem ao Provedor. O Titular recebe uma licença pessoal, limitada e revogável de uso, durante o Crédito. Os dados lançados continuam pertencendo ao Titular.</p>
    <H>10. Alterações destes Termos</H>
    <p>Os Termos podem ser atualizados. Em caso de mudança relevante, será exigido novo aceite antes de continuar usando o Sistema. O histórico de aceites é registrado com data e versão.</p>
    <H>11. Contato e foro</H>
    <p>Dúvidas, solicitações de privacidade e suporte: {empresa.email}{empresa.fone ? ` · ${empresa.fone}` : ""}. {empresa.cidade ? `Fica eleito o foro da comarca de ${empresa.cidade}, ressalvado o foro do domicílio do titular quando a lei assim determinar.` : "Será competente o foro do domicílio do titular, quando a lei assim determinar, ou o da comarca da sede do Provedor nos demais casos."}</p>
  </div>
);
