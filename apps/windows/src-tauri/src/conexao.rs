//! Conversa com o celular pelo Wi-Fi: convite, pareamento e sincronização.
//!
//! O Rust cuida da rede e de quem pode falar. Juntar os cadernos é da página, que já tem as regras testadas: cada pedido vai
//! para ela, e a resposta dela volta ao celular.

use crate::{cofre, protocolo as p};
use aws_lc_rs::{
    digest::{digest, SHA256},
    pbkdf2,
    rand::{SecureRandom, SystemRandom},
    signature::{EcdsaKeyPair, KeyPair, ECDSA_P256_SHA256_ASN1_SIGNING},
};
use rustls::{
    pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer},
    ServerConfig, ServerConnection, StreamOwned,
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket},
    num::NonZeroU32,
    path::PathBuf,
    sync::{
        atomic::{AtomicU16, AtomicU32, AtomicUsize, Ordering},
        mpsc::{channel, Sender},
        Arc, Mutex, MutexGuard,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};

/// Validade do código do convite.
const VALIDADE: Duration = Duration::from_secs(120);
/// Erros que derrubam um convite.
const TENTATIVAS: u32 = 5;
/// Quanto a página tem para juntar os cadernos.
const ESPERA_DA_PAGINA: Duration = Duration::from_secs(15);
/// Quanto uma conexão pode ficar parada.
const ESPERA_DA_REDE: Duration = Duration::from_secs(15);
/// Conversas ao mesmo tempo.
const MAXIMO_DE_CONVERSAS: usize = 8;
/// Celulares pareados.
const MAXIMO_DE_APARELHOS: usize = 8;

/// Um celular pareado. Da chave dele fica só o resumo SHA-256.
#[derive(Clone)]
struct Aparelho {
    id: String,
    nome: String,
    resumo: String,
}

/// O que fica em `conexao.json`. Nenhum segredo: a chave do certificado mora no cofre.
struct Dados {
    id: String,
    bandeja: bool,
    aparelhos: Vec<Aparelho>,
}

/// Código à mostra na tela.
struct Convite {
    codigo: String,
    ate: Instant,
    erros: u32,
}

/// Certificado pronto para uso e a impressão digital dele.
#[derive(Clone)]
struct Identidade {
    tls: Arc<ServerConfig>,
    impressao: Vec<u8>,
}

/// Pedido à espera da página.
struct Pendente {
    texto: String,
    devolver: Sender<String>,
}

/// Estado da conexão, dividido entre a janela e as conversas.
pub struct Conexao {
    arquivo: PathBuf,
    dados: Mutex<Dados>,
    convite: Mutex<Option<Convite>>,
    pendentes: Mutex<HashMap<u32, Pendente>>,
    proximo: AtomicU32,
    /// Porta TCP em uso; zero com a conexão desligada.
    porta: AtomicU16,
    conversas: AtomicUsize,
}

/// Tranca um dado mesmo que outra conversa tenha falhado com ele na mão.
fn trancar<T>(trava: &Mutex<T>) -> MutexGuard<'_, T> {
    trava.lock().unwrap_or_else(|erro| erro.into_inner())
}

/// Sorteia bytes com o gerador seguro do sistema.
fn sortear<const N: usize>() -> Result<[u8; N], String> {
    let mut bytes = [0u8; N];
    SystemRandom::new().fill(&mut bytes).map_err(|_| "sorteio indisponível".to_string())?;
    Ok(bytes)
}

/// Nome deste computador na rede.
fn nome_do_pc() -> String {
    p::nome_limpo(&std::env::var("COMPUTERNAME").unwrap_or_default())
}

/// Endereço deste computador na rede local. Perguntar a rota não envia nada.
fn endereco() -> Option<Ipv4Addr> {
    let sonda = UdpSocket::bind("0.0.0.0:0").ok()?;
    sonda.connect("192.0.2.1:80").ok()?;
    match sonda.local_addr().ok()? {
        SocketAddr::V4(local) if local.ip().is_private() => Some(*local.ip()),
        _ => None,
    }
}

/// Recupera o certificado do cofre ou cria outro. Trocar de certificado desfaz os pareamentos, por isso ele é guardado.
fn identidade() -> Result<Identidade, String> {
    let guardada = cofre::ler().and_then(|texto| {
        let (certificado, chave) = texto.split_once(':')?;
        Some((p::de_hex(certificado, certificado.len() / 2)?, p::de_hex(chave, chave.len() / 2)?))
    });
    let (certificado, chave) = match guardada {
        Some(par) => par,
        None => {
            let sorteio = SystemRandom::new();
            let chave = EcdsaKeyPair::generate_pkcs8(&ECDSA_P256_SHA256_ASN1_SIGNING, &sorteio).map_err(|_| "não consegui criar a chave".to_string())?;
            let par = EcdsaKeyPair::from_pkcs8(&ECDSA_P256_SHA256_ASN1_SIGNING, chave.as_ref()).map_err(|_| "não consegui abrir a chave".to_string())?;
            let certificado = p::certificado(par.public_key().as_ref(), sortear()?, |corpo| par.sign(&sorteio, corpo).ok().map(|feita| feita.as_ref().to_vec())).ok_or("não consegui assinar o certificado")?;
            cofre::gravar(&format!("{}:{}", p::hex(&certificado), p::hex(chave.as_ref())))?;
            (certificado, chave.as_ref().to_vec())
        }
    };
    let impressao = digest(&SHA256, &certificado).as_ref().to_vec();
    let tls = ServerConfig::builder_with_provider(Arc::new(rustls::crypto::aws_lc_rs::default_provider())).with_safe_default_protocol_versions().map_err(|erro| erro.to_string())?.with_no_client_auth().with_single_cert(vec![CertificateDer::from(certificado)], PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(chave))).map_err(|erro| erro.to_string())?;
    Ok(Identidade { tls: Arc::new(tls), impressao })
}

impl Conexao {
    /// Abre a configuração guardada. Se não houver, cria uma sem gravar.
    ///
    /// # Parâmetros
    /// - `arquivo`: lugar do `conexao.json`.
    pub fn abrir(arquivo: PathBuf) -> Result<Arc<Self>, String> {
        let guardado: Value = fs::read(&arquivo).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or(Value::Null);
        let id = guardado["id"].as_str().filter(|id| p::id_valido(id)).map(str::to_owned);
        let aparelhos = guardado["aparelhos"].as_array().into_iter().flatten().filter_map(|um| {
            let (id, nome, resumo) = (um["id"].as_str()?, um["nome"].as_str()?, um["resumo"].as_str()?);
            (p::id_valido(id) && p::de_hex(resumo, 32).is_some()).then(|| Aparelho { id: id.into(), nome: p::nome_limpo(nome), resumo: resumo.into() })
        });
        let dados = Dados {
            // Sem o identificador antigo, os celulares não reencontrariam este computador: os pareamentos dele não servem mais.
            aparelhos: if id.is_some() { aparelhos.take(MAXIMO_DE_APARELHOS).collect() } else { Vec::new() },
            id: match id {
                Some(id) => id,
                None => p::hex(&sortear::<8>()?),
            },
            bandeja: guardado["bandeja"].as_bool().unwrap_or(true),
        };
        Ok(Arc::new(Self { arquivo, dados: Mutex::new(dados), convite: Mutex::new(None), pendentes: Mutex::new(HashMap::new()), proximo: AtomicU32::new(1), porta: AtomicU16::new(0), conversas: AtomicUsize::new(0) }))
    }

    /// Grava a configuração, com troca no fim para nunca ficar pela metade.
    fn gravar(&self, dados: &Dados) -> Result<(), String> {
        let aparelhos: Vec<Value> = dados.aparelhos.iter().map(|um| json!({ "id": um.id, "nome": um.nome, "resumo": um.resumo })).collect();
        let texto = json!({ "id": dados.id, "bandeja": dados.bandeja, "aparelhos": aparelhos }).to_string();
        let novo = self.arquivo.with_extension("novo");
        fs::write(&novo, texto).and_then(|()| fs::rename(&novo, &self.arquivo)).map_err(|erro| erro.to_string())
    }

    /// Se fechar a janela deve manter o app ao lado do relógio.
    pub fn na_bandeja(&self) -> bool {
        trancar(&self.dados).bandeja
    }

    /// Liga a escuta se já existe celular pareado. Chamado ao abrir o app.
    pub fn retomar(self: &Arc<Self>, app: &AppHandle) {
        let tem = !trancar(&self.dados).aparelhos.is_empty();
        if tem {
            // Sem rede ou com a porta ocupada, o app segue funcionando; a tela mostra que a conexão está desligada.
            let _ = self.ligar(app);
        }
    }

    /// Abre as portas, uma vez. Elas ficam abertas até o app sair.
    fn ligar(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        if self.porta.load(Ordering::Acquire) != 0 {
            return Ok(());
        }
        let identidade = identidade()?;
        let ouvido = TcpListener::bind(("0.0.0.0", p::PORTA)).or_else(|_| TcpListener::bind(("0.0.0.0", 0))).map_err(|erro| erro.to_string())?;
        let porta = ouvido.local_addr().map_err(|erro| erro.to_string())?.port();
        self.porta.store(porta, Ordering::Release);
        let (conexao, app) = (Arc::clone(self), app.clone());
        thread::spawn(move || {
            // Uma conversa por linha de execução, até o limite; as que passam dele são recusadas na hora.
            for fluxo in ouvido.incoming().flatten() {
                if conexao.conversas.fetch_add(1, Ordering::AcqRel) >= MAXIMO_DE_CONVERSAS {
                    conexao.conversas.fetch_sub(1, Ordering::AcqRel);
                    continue;
                }
                let (outra, app, identidade) = (Arc::clone(&conexao), app.clone(), identidade.clone());
                thread::spawn(move || {
                    let _ = outra.atender(&app, fluxo, &identidade);
                    outra.conversas.fetch_sub(1, Ordering::AcqRel);
                });
            }
        });
        // Sem esta porta, o celular ainda acha o computador pelo QR e pelo último endereço.
        if let Ok(procura) = UdpSocket::bind(("0.0.0.0", p::PORTA)) {
            let conexao = Arc::clone(self);
            thread::spawn(move || {
                let mut pacote = [0u8; 128];
                loop {
                    // Um erro aqui costuma ser um celular que saiu da rede; a pausa evita girar em falso.
                    let Ok((tamanho, quem)) = procura.recv_from(&mut pacote) else {
                        thread::sleep(Duration::from_millis(200));
                        continue;
                    };
                    let id = trancar(&conexao.dados).id.clone();
                    if p::deve_responder(&pacote[..tamanho], &id, conexao.convidando()) {
                        let _ = procura.send_to(p::resposta(&id, porta, &nome_do_pc()).as_bytes(), quem);
                    }
                }
            });
        }
        Ok(())
    }

    /// Se há um código que ainda vale.
    fn convidando(&self) -> bool {
        trancar(&self.convite).as_ref().is_some_and(|convite| convite.ate > Instant::now())
    }

    /// Celular dono de uma chave.
    ///
    /// # Parâmetros
    /// - `chave`: texto recebido no cabeçalho `Authorization`.
    fn dono(&self, chave: Option<&str>) -> Option<Aparelho> {
        let resumo = p::hex(digest(&SHA256, chave?.as_bytes()).as_ref());
        trancar(&self.dados).aparelhos.iter().find(|um| p::iguais(um.resumo.as_bytes(), resumo.as_bytes())).cloned()
    }

    /// Atende uma conexão: um pedido, uma resposta.
    ///
    /// # Parâmetros
    /// - `app`: usado para falar com a página.
    /// - `fluxo`: conexão recém-aceita.
    /// - `identidade`: certificado do computador.
    fn atender(&self, app: &AppHandle, fluxo: TcpStream, identidade: &Identidade) -> std::io::Result<()> {
        // Só a rede de casa. Um endereço público aqui seria um roteador mal configurado.
        let local = matches!(fluxo.peer_addr()?, SocketAddr::V4(quem) if quem.ip().is_private() || quem.ip().is_link_local() || quem.ip().is_loopback());
        if !local {
            return Ok(());
        }
        fluxo.set_read_timeout(Some(ESPERA_DA_REDE))?;
        fluxo.set_write_timeout(Some(ESPERA_DA_REDE))?;
        let tls = ServerConnection::new(Arc::clone(&identidade.tls)).map_err(std::io::Error::other)?;
        let mut canal = StreamOwned::new(tls, fluxo);
        let (codigo, corpo) = match p::ler_pedido(&mut canal, |_, chave| if self.dono(chave).is_some() { p::MAXIMO_DO_CORPO } else { 4096 }) {
            Err(codigo) => (codigo, json!({ "erro": "pedido" }).to_string()),
            Ok(pedido) => match (pedido.metodo.as_str(), pedido.caminho.as_str()) {
                ("POST", "/parear") => self.parear(app, &pedido.corpo, &identidade.impressao).map_or_else(|(codigo, erro)| (codigo, json!({ "erro": erro }).to_string()), |feito| (200, feito.to_string())),
                ("POST", "/sincronizar") => match (self.dono(pedido.chave.as_deref()), String::from_utf8(pedido.corpo)) {
                    (None, _) => (401, json!({ "erro": "desconhecido" }).to_string()),
                    (_, Err(_)) => (400, json!({ "erro": "pedido" }).to_string()),
                    (Some(dono), Ok(texto)) => match self.perguntar_a_pagina(app, texto) {
                        Some(resposta) => {
                            let _ = app.emit("conexao", json!({ "visto": dono.id }));
                            (200, resposta)
                        }
                        None => (503, json!({ "erro": "ocupado" }).to_string()),
                    },
                },
                _ => (404, json!({ "erro": "caminho" }).to_string()),
            },
        };
        p::responder(&mut canal, codigo, &corpo)?;
        canal.conn.send_close_notify();
        canal.conn.complete_io(&mut canal.sock).map(|_| ())
    }

    /// Confere a prova do celular e entrega a chave dele.
    ///
    /// O código nunca passa pela rede. Cada lado prova que o conhece junto com o certificado que está vendo: alguém no meio
    /// mostraria outro certificado, e a prova não fecharia.
    ///
    /// # Parâmetros
    /// - `app`: usado para avisar a página.
    /// - `corpo`: JSON com `id`, `nome`, `unico` e `prova`.
    /// - `impressao`: SHA-256 do certificado deste computador.
    fn parear(&self, app: &AppHandle, corpo: &[u8], impressao: &[u8]) -> Result<Value, (u16, &'static str)> {
        let pedido: Value = serde_json::from_slice(corpo).map_err(|_| (400, "pedido"))?;
        let campo = |nome: &str| pedido[nome].as_str().unwrap_or_default();
        let (id, nome) = (campo("id").to_owned(), p::nome_limpo(campo("nome")));
        let (Some(unico), Some(prova)) = (p::de_hex(campo("unico"), 16), p::de_hex(campo("prova"), 32)) else { return Err((400, "pedido")) };
        if !p::id_valido(&id) {
            return Err((400, "pedido"));
        }
        let provar = |papel: &str, codigo: &str| {
            let mut feita = [0u8; 32];
            pbkdf2::derive(pbkdf2::PBKDF2_HMAC_SHA256, NonZeroU32::new(p::VOLTAS).unwrap_or(NonZeroU32::MIN), &p::sal(papel, impressao, &unico), codigo.as_bytes(), &mut feita);
            feita
        };
        // A trava segura as outras tentativas durante a conta, então elas não passam em paralelo.
        let mut convite = trancar(&self.convite);
        let aberto = convite.as_mut().filter(|um| um.ate > Instant::now()).ok_or((403, "sem-convite"))?;
        if !p::iguais(&provar("celular", &aberto.codigo), &prova) {
            aberto.erros += 1;
            if aberto.erros >= TENTATIVAS {
                *convite = None;
            }
            return Err((403, "codigo"));
        }
        let minha_prova = p::hex(&provar("computador", &aberto.codigo));
        let chave = p::hex(&sortear::<32>().map_err(|_| (503, "ocupado"))?);
        *convite = None;
        drop(convite);
        let mut dados = trancar(&self.dados);
        dados.aparelhos.retain(|um| um.id != id);
        if dados.aparelhos.len() >= MAXIMO_DE_APARELHOS {
            return Err((403, "cheio"));
        }
        dados.aparelhos.push(Aparelho { id, nome: nome.clone(), resumo: p::hex(digest(&SHA256, chave.as_bytes()).as_ref()) });
        self.gravar(&dados).map_err(|_| (503, "ocupado"))?;
        let resposta = json!({ "id": dados.id, "nome": nome_do_pc(), "prova": minha_prova, "chave": chave });
        drop(dados);
        let _ = app.emit("conexao", json!({ "pareado": nome }));
        Ok(resposta)
    }

    /// Passa um pedido à página e espera a resposta. `None` se ela não respondeu a tempo.
    ///
    /// # Parâmetros
    /// - `app`: usado para avisar a página.
    /// - `texto`: corpo recebido, repassado como veio.
    fn perguntar_a_pagina(&self, app: &AppHandle, texto: String) -> Option<String> {
        let numero = self.proximo.fetch_add(1, Ordering::Relaxed);
        let (devolver, receber) = channel();
        trancar(&self.pendentes).insert(numero, Pendente { texto, devolver });
        let resposta = app.emit("sincronizar", numero).ok().and_then(|()| receber.recv_timeout(ESPERA_DA_PAGINA).ok());
        trancar(&self.pendentes).remove(&numero);
        resposta
    }
}

/// Situação da conexão para a tela.
#[tauri::command]
pub fn conexao_estado(conexao: State<'_, Arc<Conexao>>) -> Value {
    let dados = trancar(&conexao.dados);
    let aparelhos: Vec<Value> = dados.aparelhos.iter().map(|um| json!({ "id": um.id, "nome": um.nome })).collect();
    json!({ "ligada": conexao.porta.load(Ordering::Acquire) != 0, "nome": nome_do_pc(), "bandeja": dados.bandeja, "aparelhos": aparelhos })
}

/// Abre um convite novo, que substitui o anterior, e devolve o código e o endereço do QR.
#[tauri::command]
pub fn conexao_convidar(app: AppHandle, conexao: State<'_, Arc<Conexao>>) -> Result<Value, String> {
    conexao.ligar(&app)?;
    let codigo = p::codigo(&sortear::<64>()?).ok_or("sorteio indisponível")?;
    let rede = endereco().map(|ip| p::link(&ip.to_string(), conexao.porta.load(Ordering::Acquire), &trancar(&conexao.dados).id, &codigo));
    *trancar(&conexao.convite) = Some(Convite { codigo: codigo.clone(), ate: Instant::now() + VALIDADE, erros: 0 });
    Ok(json!({ "codigo": codigo, "link": rede, "segundos": VALIDADE.as_secs() }))
}

/// Fecha o convite aberto.
#[tauri::command]
pub fn conexao_cancelar(conexao: State<'_, Arc<Conexao>>) {
    *trancar(&conexao.convite) = None;
}

/// Desfaz um pareamento. O celular descobre na próxima tentativa.
///
/// # Parâmetros
/// - `id`: identificador do celular.
#[tauri::command]
pub fn conexao_esquecer(conexao: State<'_, Arc<Conexao>>, id: String) -> Result<(), String> {
    let mut dados = trancar(&conexao.dados);
    dados.aparelhos.retain(|um| um.id != id);
    conexao.gravar(&dados)
}

/// Entrega à página o texto de um pedido.
///
/// # Parâmetros
/// - `numero`: número recebido no aviso `sincronizar`.
#[tauri::command]
pub fn conexao_pedido(conexao: State<'_, Arc<Conexao>>, numero: u32) -> Option<String> {
    trancar(&conexao.pendentes).get(&numero).map(|um| um.texto.clone())
}

/// Recebe da página a resposta de um pedido.
///
/// # Parâmetros
/// - `numero`: número do pedido.
/// - `texto`: JSON que vai para o celular.
#[tauri::command]
pub fn conexao_responder(conexao: State<'_, Arc<Conexao>>, numero: u32, texto: String) {
    if let Some(pendente) = trancar(&conexao.pendentes).remove(&numero) {
        // Se o celular desistiu, não há para quem mandar.
        let _ = pendente.devolver.send(texto);
    }
}

/// Liga ou desliga o "continuar ao lado do relógio".
///
/// # Parâmetros
/// - `ligada`: nova escolha.
#[tauri::command]
pub fn ajustar_bandeja(conexao: State<'_, Arc<Conexao>>, ligada: bool) -> Result<(), String> {
    let mut dados = trancar(&conexao.dados);
    dados.bandeja = ligada;
    conexao.gravar(&dados)
}

/// Prepara a conexão na abertura do app.
///
/// # Parâmetros
/// - `app`: aplicativo que está abrindo.
pub fn preparar(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let pasta = app.path().app_data_dir()?;
    fs::create_dir_all(&pasta)?;
    let conexao = Conexao::abrir(pasta.join("conexao.json"))?;
    app.manage(Arc::clone(&conexao));
    conexao.retomar(app);
    Ok(())
}
