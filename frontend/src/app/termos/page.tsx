import type { Metadata } from "next";

import { Contact, LegalPage } from "@/components/shared/legal";

export const metadata: Metadata = { title: "Termos de uso — Tucano Agende" };

export default function Terms() {
  return (
    <LegalPage title="Termos de uso" updated="25/12/2026">
      <p>Estes termos regulam o uso do Tucano Agende, software de agendamento e gestão oferecido pela Tucano Dev a estabelecimentos.</p>
      <h2>O serviço</h2>
      <p>
        O Tucano Agende oferece página de agendamento exclusiva por estabelecimento, agenda, cadastro de clientes, controle financeiro e
        relatórios, conforme o plano contratado. A plataforma não é um marketplace: não intermedeia pagamentos de clientes finais nem
        divulga estabelecimentos.
      </p>
      <h2>Conta e responsabilidades</h2>
      <ul>
        <li>O estabelecimento é responsável pelas informações publicadas (serviços, preços, horários) e pelo atendimento prestado.</li>
        <li>O estabelecimento deve tratar os dados dos seus clientes conforme a LGPD, usando-os apenas para a relação de atendimento.</li>
        <li>Cada usuário deve manter sua senha em sigilo. Acessos de equipe são criados e removidos pelo proprietário da conta.</li>
      </ul>
      <h2>Assinatura</h2>
      <ul>
        <li>Após o período de teste, o uso depende do pagamento da mensalidade do plano escolhido.</li>
        <li>Em caso de atraso, há um período de tolerância. Depois dele, o painel fica somente leitura e a página deixa de receber novos agendamentos até a regularização.</li>
        <li>Os dados não são excluídos automaticamente por inadimplência. O estabelecimento pode exportá-los a qualquer momento.</li>
        <li>O cancelamento pode ser solicitado a qualquer momento e passa a valer ao fim do período já pago.</li>
      </ul>
      <h2>Uso adequado</h2>
      <p>É proibido usar a plataforma para fins ilícitos, envio de mensagens não solicitadas, tentativas de acesso a dados de terceiros ou que comprometam a segurança do serviço.</p>
      <h2>Disponibilidade</h2>
      <p>Trabalhamos para manter o serviço disponível e seguro, mas podem ocorrer interrupções para manutenção ou por fatores externos.</p>
      <h2>Contato</h2>
      <p>Dúvidas sobre estes termos podem ser enviadas <Contact />.</p>
    </LegalPage>
  );
}
