# Conexão entre celular e computador

Os dois apps ficam com o mesmo caderno pelo Wi-Fi de casa, sem conta e sem servidor na internet.

```mermaid
sequenceDiagram
  participant C as Celular
  participant P as Computador
  Note over P: Mostra QR Code e código, por 2 minutos
  C->>P: Prova de que conhece o código
  P->>C: Prova dele e a chave deste celular
  loop Com o Planner aberto no celular
    C->>P: Resumo do meu caderno
    P->>C: Igual, ou diferente
    C->>P: Se diferente, meu caderno
    P->>C: Os dois cadernos já juntos
  end
```

## Quando sincroniza

| Situação | O que acontece |
| --- | --- |
| O celular abre ou volta para a tela | Confere na hora |
| Algo muda no celular | Envia em 2 segundos |
| Algo muda no computador | O celular percebe em até 15 segundos, se estiver aberto |
| Fora de casa ou com o computador desligado | Tudo funciona, e a troca acontece na volta. O celular tenta uma vez por minuto |
| Celular com o app fechado | Não sincroniza. Um aviso em segundo plano gastaria bateria |

O computador responde mesmo com a janela fechada, enquanto o Planner estiver ao lado do relógio.

## Conectar

1. No computador: **Ajustes › Conectar celular**. O Windows pode perguntar sobre o firewall; permita em redes privadas.
2. No celular: aponte a câmera para o QR Code e confirme. Sem câmera, use **Ajustes › Conectar ao computador** e digite o código.

Quem instala o segundo aparelho pode fazer isso já na abertura, em **Já uso o Planner no computador** ou **no celular**.

## Por dentro

| Parte | Onde |
| --- | --- |
| Regras da conversa, sem bibliotecas | `apps/windows/src-tauri/src/protocolo.rs` |
| Servidor, convite e pareamento | `apps/windows/src-tauri/src/conexao.rs` |
| Chave do computador, no Cofre do Windows | `apps/windows/src-tauri/src/cofre.rs` |
| Procura e pedidos do celular | `Rede.kt` (sem Android, testável fora dele) e `Conexao.kt` |
| Quando trocar e como juntar | `apps/planner/src/interface/conexao.ts` |

O Rust e o Kotlin só transportam. Quem junta é a página, com a mesma função `juntar` das cópias em arquivo.

**Portas.** 47827 em UDP, para a procura, e em TCP, para a conversa. Se a TCP estiver ocupada, o Windows escolhe outra e a informa na procura e no QR Code.

**Procura.** O celular pergunta à rede `TOKIBI-PLANNER?1 <código do computador>`. Com `*`, só responde quem está com um convite aberto. Primeiro ele tenta o último endereço conhecido.

**Pareamento.** `POST /parear`. O código não passa pela rede. Cada lado calcula uma prova com PBKDF2-HMAC-SHA256, 100 mil voltas, a partir do código, da impressão digital do certificado que está vendo e de 16 bytes sorteados. Se alguém estiver no meio, os certificados serão diferentes e a prova não fecha.

**Sincronização.** `POST /sincronizar`, com a chave do celular em `Authorization`. O certificado precisa ser o mesmo do pareamento.

## Limites

- Oito celulares por computador, oito conversas ao mesmo tempo e 20 MB por caderno.
- Dois celulares se encontram pelo computador, não direto.
- Dois computadores não se conectam entre si. Use a cópia em arquivo.
- Redes que isolam os aparelhos, como as de visitantes, impedem a conexão.
- Relógios com mais de 2 minutos de diferença geram um aviso no celular, porque confundem qual mudança é a mais nova.
