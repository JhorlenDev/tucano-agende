import type { Metadata } from "next";

import { Contact, LegalPage } from "@/components/shared/legal";

export const metadata: Metadata = { title: "Política de privacidade — Tucano Agende" };

export default function Privacy() {
  return (
    <LegalPage title="Política de privacidade" updated="25/12/2026">
      <p>
        Esta política explica como o Tucano Agende, plataforma desenvolvida pela Tucano Dev, trata dados pessoais, em conformidade
        com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
      </p>
      <h2>Papéis</h2>
      <ul>
        <li><strong>Clientes finais</strong> (quem agenda um horário): o estabelecimento escolhido é o controlador dos dados; a Tucano Dev atua como operadora, tratando os dados em nome dele.</li>
        <li><strong>Estabelecimentos e suas equipes</strong> (usuários do painel): a Tucano Dev é controladora dos dados de cadastro e de assinatura.</li>
      </ul>
      <h2>Quais dados tratamos</h2>
      <ul>
        <li>Ao agendar: nome, celular, observações opcionais e os detalhes do agendamento (serviço, profissional, data e horário).</li>
        <li>No painel: nome, e-mail, telefone e senha (armazenada apenas como hash criptográfico) dos usuários; dados do negócio; registros de atendimentos, pagamentos e despesas lançados pelo estabelecimento.</li>
        <li>Registros técnicos: endereço IP e data/hora de ações sensíveis, para segurança e auditoria.</li>
      </ul>
      <h2>Para que usamos</h2>
      <ul>
        <li>Realizar, confirmar, lembrar, remarcar e cancelar agendamentos.</li>
        <li>Permitir que o estabelecimento gerencie sua agenda, seus clientes e seu financeiro.</li>
        <li>Enviar mensagens transacionais (confirmação e lembrete), quando o estabelecimento ativar esse recurso.</li>
        <li>Cobrar a assinatura do estabelecimento, prevenir fraudes e cumprir obrigações legais.</li>
      </ul>
      <p>Não vendemos dados, não exibimos anúncios e não listamos estabelecimentos ou clientes publicamente.</p>
      <h2>Compartilhamento</h2>
      <p>
        Os dados de um agendamento são visíveis apenas para o estabelecimento escolhido. Podemos usar fornecedores de infraestrutura
        (hospedagem) e de mensagens (API oficial do WhatsApp Business), que tratam os dados somente para prestar esses serviços.
      </p>
      <h2>Isolamento e segurança</h2>
      <p>
        Cada estabelecimento acessa exclusivamente os próprios dados. Usamos conexões criptografadas, senhas com hash, controle de
        acesso por perfil e registro de auditoria. Acessos de suporte a dados de um estabelecimento exigem justificativa e ficam registrados.
      </p>
      <h2>Retenção</h2>
      <p>
        Mantemos os dados enquanto a conta do estabelecimento existir ou pelo prazo exigido por lei. Atrasos de pagamento não causam
        exclusão automática de dados.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Você pode solicitar acesso, correção, anonimização, portabilidade ou exclusão dos seus dados. Clientes finais devem procurar
        primeiro o estabelecimento onde agendaram, que pode anonimizar o cadastro pelo painel. Estabelecimentos podem exportar todos os
        seus dados pelo painel. Também é possível falar conosco <Contact />.
      </p>
    </LegalPage>
  );
}
