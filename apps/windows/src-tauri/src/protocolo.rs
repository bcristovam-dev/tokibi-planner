//! O que o Planner do Windows e o do celular dizem um ao outro. Só regras e bytes: nada aqui abre rede, disco ou janela.
//!
//! O desenho completo está em `docs/arquitetura/conexao.md`.

use std::io::{Read, Write};

/// Porta de procura (UDP) e a preferida para conversar (TCP).
pub const PORTA: u16 = 47_827;
/// Voltas do PBKDF2 que transformam o código em prova. O celular usa o mesmo número.
pub const VOLTAS: u32 = 100_000;
/// Letras do código. Ficam de fora as que se confundem: 0 e O, 1, I e L.
const LETRAS: &[u8; 31] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/// Tamanho do código. São quase 40 bits, e ele vale dois minutos.
pub const LETRAS_DO_CODIGO: usize = 8;
/// Limites de um pedido.
const MAXIMO_DO_CABECALHO: usize = 8 * 1024;
pub const MAXIMO_DO_CORPO: usize = 20 * 1024 * 1024;

/// Início da pergunta que o celular espalha pela rede e da resposta do computador.
const PERGUNTA: &str = "TOKIBI-PLANNER?1 ";
const RESPOSTA: &str = "TOKIBI-PLANNER!1 ";

/// Texto hexadecimal de uma sequência. `bytes`: conteúdo.
pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Lê hexadecimal com tamanho certo. `None` se houver outro caractere ou outro tamanho.
///
/// # Parâmetros
/// - `texto`: hexadecimal, sem prefixo.
/// - `tamanho`: quantos bytes se espera.
pub fn de_hex(texto: &str, tamanho: usize) -> Option<Vec<u8>> {
    if texto.len() != tamanho * 2 || !texto.bytes().all(|letra| letra.is_ascii_hexdigit()) {
        return None;
    }
    (0..tamanho).map(|indice| u8::from_str_radix(&texto[indice * 2..indice * 2 + 2], 16).ok()).collect()
}

/// Compara sem revelar, pelo tempo gasto, em que ponto dois segredos diferem.
pub fn iguais(a: &[u8], b: &[u8]) -> bool {
    // Passa por todos os bytes mesmo depois da primeira diferença.
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |soma, (x, y)| soma | (x ^ y)) == 0
}

/// Transforma sorteio em código. Valores que deixariam algumas letras mais prováveis são descartados.
///
/// # Parâmetros
/// - `sorteio`: bytes aleatórios; 64 bastam com folga.
///
/// # Retorno
/// `None` se o sorteio acabou antes de completar o código.
pub fn codigo(sorteio: &[u8]) -> Option<String> {
    let justos = 256 - 256 % LETRAS.len();
    let texto: String = sorteio.iter().filter(|byte| usize::from(**byte) < justos).take(LETRAS_DO_CODIGO).map(|byte| LETRAS[usize::from(*byte) % LETRAS.len()] as char).collect();
    (texto.len() == LETRAS_DO_CODIGO).then_some(texto)
}

/// Sal da prova. Junta quem fala, o certificado visto e um número que só vale uma vez: uma prova copiada não serve em outra conversa.
///
/// # Parâmetros
/// - `papel`: `celular` ou `computador`.
/// - `certificado`: SHA-256 do certificado usado na conexão.
/// - `unico`: 16 bytes sorteados pelo celular.
pub fn sal(papel: &str, certificado: &[u8], unico: &[u8]) -> Vec<u8> {
    [papel.as_bytes(), certificado, unico].concat()
}

/// Nome que aparece na tela: sem caracteres de controle e com até 40 letras.
pub fn nome_limpo(nome: &str) -> String {
    let limpo: String = nome.chars().filter(|letra| !letra.is_control()).take(40).collect();
    let limpo = limpo.trim();
    if limpo.is_empty() {
        "Aparelho".into()
    } else {
        limpo.into()
    }
}

/// Identificador de aparelho: 16 dígitos hexadecimais.
pub fn id_valido(id: &str) -> bool {
    de_hex(id, 8).is_some()
}

/// Decide se o computador responde a uma pergunta da rede.
///
/// Sempre responde a quem já sabe o identificador dele. A quem pergunta por qualquer um (`*`), só com um convite aberto.
///
/// # Parâmetros
/// - `pacote`: bytes recebidos.
/// - `id`: identificador deste computador.
/// - `convidando`: se há um código à mostra.
pub fn deve_responder(pacote: &[u8], id: &str, convidando: bool) -> bool {
    let alvo = std::str::from_utf8(pacote).ok().and_then(|texto| texto.strip_prefix(PERGUNTA)).map(str::trim);
    alvo == Some(id) || (alvo == Some("*") && convidando)
}

/// Resposta à procura: identificador, porta e nome.
pub fn resposta(id: &str, porta: u16, nome: &str) -> String {
    format!("{RESPOSTA}{id} {porta} {}", nome_limpo(nome))
}

/// Endereço do QR. O celular abre o Planner com ele.
///
/// # Parâmetros
/// - `endereco`: IP do computador na rede.
/// - `porta`: porta TCP em uso.
/// - `id`: identificador do computador.
/// - `codigo`: código do convite.
pub fn link(endereco: &str, porta: u16, id: &str, codigo: &str) -> String {
    format!("tokibiplanner://parear?h={endereco}&p={porta}&i={id}&c={codigo}")
}

/// Um pedido HTTP já lido.
#[derive(Debug)]
pub struct Pedido {
    pub metodo: String,
    pub caminho: String,
    pub chave: Option<String>,
    pub corpo: Vec<u8>,
}

/// Lê um pedido HTTP/1.1 com limites de tamanho. O erro é o código HTTP a devolver.
///
/// # Parâmetros
/// - `leitor`: conexão, já decifrada.
/// - `limite`: maior corpo aceito. Quem ainda não provou quem é recebe um limite pequeno.
pub fn ler_pedido<R: Read>(leitor: &mut R, limite: impl Fn(&str, Option<&str>) -> usize) -> Result<Pedido, u16> {
    let (mut dados, mut bloco) = (Vec::with_capacity(1024), [0u8; 16 * 1024]);
    // Acumula até a linha vazia que encerra o cabeçalho, ou desiste no limite.
    let fim = loop {
        if let Some(fim) = dados.windows(4).position(|quatro| quatro == b"\r\n\r\n") {
            break fim;
        }
        if dados.len() > MAXIMO_DO_CABECALHO {
            return Err(431);
        }
        match leitor.read(&mut bloco) {
            Ok(0) | Err(_) => return Err(400),
            Ok(lidos) => dados.extend_from_slice(&bloco[..lidos]),
        }
    };
    let cabecalho = std::str::from_utf8(&dados[..fim]).map_err(|_| 400u16)?.to_owned();
    let mut linhas = cabecalho.split("\r\n");
    let mut primeira = linhas.next().unwrap_or_default().split(' ');
    let (metodo, caminho) = (primeira.next().unwrap_or_default().to_owned(), primeira.next().unwrap_or_default().to_owned());
    if metodo.is_empty() || !caminho.starts_with('/') {
        return Err(400);
    }
    let (mut tamanho, mut chave) = (0usize, None);
    // Só dois campos interessam; os outros são ignorados.
    for (nome, valor) in linhas.filter_map(|linha| linha.split_once(':')) {
        if nome.eq_ignore_ascii_case("content-length") {
            tamanho = valor.trim().parse().map_err(|_| 400u16)?;
        } else if nome.eq_ignore_ascii_case("authorization") {
            chave = valor.trim().strip_prefix("Bearer ").map(str::to_owned);
        } else if nome.eq_ignore_ascii_case("transfer-encoding") {
            return Err(501);
        }
    }
    if tamanho > limite(&caminho, chave.as_deref()) {
        return Err(413);
    }
    let mut corpo = dados.split_off(fim + 4);
    // Completa o corpo com o que ainda não chegou.
    while corpo.len() < tamanho {
        match leitor.read(&mut bloco) {
            Ok(0) | Err(_) => return Err(400),
            Ok(lidos) => corpo.extend_from_slice(&bloco[..lidos]),
        }
    }
    corpo.truncate(tamanho);
    Ok(Pedido { metodo, caminho, chave, corpo })
}

/// Escreve uma resposta JSON e pede o fim da conexão.
///
/// # Parâmetros
/// - `escritor`: conexão, já cifrada.
/// - `codigo`: código HTTP.
/// - `json`: corpo.
pub fn responder<W: Write>(escritor: &mut W, codigo: u16, json: &str) -> std::io::Result<()> {
    let motivo = match codigo {
        200 => "OK",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        413 => "Payload Too Large",
        429 => "Too Many Requests",
        503 => "Service Unavailable",
        _ => "Bad Request",
    };
    write!(escritor, "HTTP/1.1 {codigo} {motivo}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", json.len())?;
    escritor.write_all(json.as_bytes())?;
    escritor.flush()
}

/// Um item do formato DER: tipo, tamanho e conteúdo.
fn der(tipo: u8, conteudo: &[u8]) -> Vec<u8> {
    let tamanho = conteudo.len();
    let mut saida = vec![tipo];
    match tamanho {
        0..=0x7f => saida.push(tamanho as u8),
        0x80..=0xff => saida.extend([0x81, tamanho as u8]),
        _ => saida.extend([0x82, (tamanho >> 8) as u8, tamanho as u8]),
    }
    saida.extend_from_slice(conteudo);
    saida
}

/// Monta um certificado assinado por ele mesmo. O celular não confia no nome nem na data, só na impressão digital.
/// O formato veio do Tokibi Desktop.
///
/// # Parâmetros
/// - `publica`: chave pública P-256, sem compressão, com 65 bytes.
/// - `serie`: 16 bytes sorteados.
/// - `assinar`: assina com ECDSA P-256 e SHA-256, em ASN.1.
pub fn certificado(publica: &[u8], mut serie: [u8; 16], assinar: impl FnOnce(&[u8]) -> Option<Vec<u8>>) -> Option<Vec<u8>> {
    const ASSINATURA: &[u8] = &[0x2A, 0x86, 0x48, 0xCE, 0x3D, 0x04, 0x03, 0x02];
    const CHAVE_EC: &[u8] = &[0x2A, 0x86, 0x48, 0xCE, 0x3D, 0x02, 0x01];
    const P256: &[u8] = &[0x2A, 0x86, 0x48, 0xCE, 0x3D, 0x03, 0x01, 0x07];
    const NOME: &[u8] = &[0x55, 0x04, 0x03];
    // Número positivo e sem zero à esquerda, como o formato exige.
    serie[0] = (serie[0] & 0x7F) | 0x40;
    let algoritmo = der(0x30, &der(0x06, ASSINATURA));
    let nome = der(0x30, &der(0x31, &der(0x30, &[der(0x06, NOME), der(0x0C, b"Tokibi Planner")].concat())));
    let validade = der(0x30, &[der(0x17, b"260101000000Z"), der(0x17, b"491231235959Z")].concat());
    let tipo_da_chave = der(0x30, &[der(0x06, CHAVE_EC), der(0x06, P256)].concat());
    let chave = der(0x30, &[tipo_da_chave, der(0x03, &[&[0u8], publica].concat())].concat());
    // Extensões: não assina outros certificados, só identifica um servidor, e atende por `localhost`.
    let extensao = |oid: &[u8], obrigatoria: bool, valor: Vec<u8>| der(0x30, &[der(0x06, oid), if obrigatoria { der(0x01, &[0xFF]) } else { Vec::new() }, der(0x04, &valor)].concat());
    let extensoes = [extensao(&[0x55, 0x1D, 0x13], true, der(0x30, &[])), extensao(&[0x55, 0x1D, 0x0F], true, der(0x03, &[0x07, 0x80])), extensao(&[0x55, 0x1D, 0x25], false, der(0x30, &der(0x06, &[0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x01]))), extensao(&[0x55, 0x1D, 0x11], false, der(0x30, &der(0x82, b"localhost")))];
    let extensoes = der(0xA3, &der(0x30, &extensoes.concat()));
    let versao = der(0xA0, &der(0x02, &[2]));
    let corpo = der(0x30, &[versao, der(0x02, &serie), algoritmo.clone(), nome.clone(), validade, nome, chave, extensoes].concat());
    let assinatura = der(0x03, &[&[0u8], assinar(&corpo)?.as_slice()].concat());
    Some(der(0x30, &[corpo, algoritmo, assinatura].concat()))
}

#[cfg(test)]
mod testes {
    use super::*;

    const ID: &str = "00112233aabbccdd";

    /// Leitor que entrega um byte por vez, como uma rede lenta.
    struct Gotas<'a>(&'a [u8]);
    impl Read for Gotas<'_> {
        fn read(&mut self, destino: &mut [u8]) -> std::io::Result<usize> {
            let Some((primeiro, resto)) = self.0.split_first() else { return Ok(0) };
            destino[0] = *primeiro;
            self.0 = resto;
            Ok(1)
        }
    }

    #[test]
    fn hexadecimal_vai_e_volta() {
        assert_eq!(hex(&[0, 15, 255]), "000fff");
        assert_eq!(de_hex("000fff", 3), Some(vec![0, 15, 255]));
        assert_eq!(de_hex("000ff", 3), None);
        assert_eq!(de_hex("+00fff", 3), None);
        assert_eq!(de_hex("çç", 2), None);
    }

    #[test]
    fn codigo_so_usa_letras_claras() {
        let sorteio: Vec<u8> = (0..=255).collect();
        let feito = codigo(&sorteio).unwrap();
        assert_eq!(feito.len(), LETRAS_DO_CODIGO);
        assert!(codigo(&[255; 64]).is_none(), "valores injustos são descartados");
        assert!(!LETRAS.iter().any(|letra| b"01ILO".contains(letra)));
    }

    #[test]
    fn comparacao_de_segredos() {
        assert!(iguais(b"abc", b"abc") && !iguais(b"abc", b"abd") && !iguais(b"abc", b"ab"));
    }

    #[test]
    fn so_responde_a_quem_conhece_ou_com_convite() {
        let pergunta = |alvo: &str| format!("TOKIBI-PLANNER?1 {alvo}").into_bytes();
        assert!(deve_responder(&pergunta(ID), ID, false));
        assert!(!deve_responder(&pergunta("*"), ID, false));
        assert!(deve_responder(&pergunta("*"), ID, true));
        assert!(!deve_responder(&pergunta("ffffffffffffffff"), ID, true));
        assert!(!deve_responder(b"\xff\xfe", ID, true));
        assert_eq!(resposta(ID, 5, "Sala\n do Bryan"), "TOKIBI-PLANNER!1 00112233aabbccdd 5 Sala do Bryan");
    }

    #[test]
    fn le_pedido_em_pedacos() {
        let texto = b"POST /sincronizar HTTP/1.1\r\nHost: a\r\nauthorization: Bearer k1\r\nContent-Length: 4\r\n\r\nabcdSOBRA";
        for pedido in [ler_pedido(&mut Gotas(texto), |_, _| 10), ler_pedido(&mut &texto[..], |_, _| 10)] {
            let pedido = pedido.unwrap();
            assert_eq!((pedido.metodo.as_str(), pedido.caminho.as_str(), pedido.chave.as_deref(), pedido.corpo.as_slice()), ("POST", "/sincronizar", Some("k1"), &b"abcd"[..]));
        }
    }

    #[test]
    fn recusa_pedido_ruim() {
        let ler = |texto: &[u8]| ler_pedido(&mut &texto[..], |_, chave| if chave.is_some() { 100 } else { 3 }).unwrap_err();
        assert_eq!(ler(b"POST /a HTTP/1.1\r\nContent-Length: 4\r\n\r\nabcd"), 413);
        assert_eq!(ler(b"POST /a HTTP/1.1\r\nContent-Length: x\r\n\r\n"), 400);
        assert_eq!(ler(b"POST /a HTTP/1.1\r\nContent-Length: 3\r\n\r\nab"), 400);
        assert_eq!(ler(b"POST /a HTTP/1.1\r\nTransfer-Encoding: chunked\r\n\r\n"), 501);
        assert_eq!(ler(b"oi"), 400);
        assert_eq!(ler(&[b'a'; 20_000]), 431);
    }

    #[test]
    fn nome_e_link() {
        assert_eq!(nome_limpo("  \u{7} "), "Aparelho");
        assert_eq!(nome_limpo(&"á".repeat(60)).chars().count(), 40);
        assert_eq!(link("192.168.0.2", PORTA, ID, "K7PM2QXD"), "tokibiplanner://parear?h=192.168.0.2&p=47827&i=00112233aabbccdd&c=K7PM2QXD");
    }

    #[test]
    fn certificado_tem_a_chave_e_a_assinatura() {
        let feito = certificado(&[4; 65], [0; 16], |corpo| Some(vec![corpo.len() as u8; 70])).unwrap();
        // `TOKIBI_CERT` grava o arquivo para o OpenSSL conferir a estrutura.
        if let Ok(destino) = std::env::var("TOKIBI_CERT") {
            std::fs::write(destino, &feito).unwrap();
        }
        assert_eq!(feito[0], 0x30);
        assert!(feito.windows(65).any(|parte| parte == [4; 65]));
        assert!(certificado(&[4; 65], [0; 16], |_| None).is_none());
    }
}
