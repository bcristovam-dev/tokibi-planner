package com.tokibi.planner

import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

/** Um computador com o Planner. [id] é o que não muda; [endereco] pode mudar a cada dia. */
data class Computador(val id: String, val nome: String, val endereco: String, val porta: Int)

/** Resposta do computador. */
data class Resposta(val codigo: Int, val texto: String)

/**
 * A parte de rede da conversa com o computador, sem nada do Android. As regras são as de `protocolo.rs`.
 *
 * O computador usa um certificado feito por ele mesmo. O celular não confia em nome nem em autoridade: no pareamento, a prova
 * do código cobre a impressão digital do certificado; depois, só aquela impressão é aceita.
 */
object Rede {
    const val PORTA = 47_827
    private const val VOLTAS = 100_000
    private const val PERGUNTA = "TOKIBI-PLANNER?1 "
    private const val RESPOSTA = "TOKIBI-PLANNER!1 "
    private const val ESPERA_CONECTAR = 3_000
    private const val ESPERA_LER = 20_000
    private const val MAXIMO = 20 * 1024 * 1024

    /** Texto hexadecimal. @param bytes Conteúdo. */
    fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }

    /** Bytes sorteados. @param quantos Tamanho. */
    fun sortear(quantos: Int): ByteArray = ByteArray(quantos).also { SecureRandom().nextBytes(it) }

    /** Compara sem revelar, pelo tempo gasto, onde os textos diferem. @param a Um. @param b Outro. */
    fun iguais(a: String, b: String): Boolean = MessageDigest.isEqual(a.toByteArray(), b.toByteArray())

    /**
     * Prova de que este lado conhece o código, presa ao certificado que ele está vendo.
     *
     * @param papel `celular` ou `computador`.
     * @param codigo Código mostrado na tela do computador.
     * @param certificado SHA-256 do certificado da conexão.
     * @param unico 16 bytes que só valem nesta conversa.
     */
    fun provar(papel: String, codigo: String, certificado: ByteArray, unico: ByteArray): String {
        val conta = PBEKeySpec(codigo.toCharArray(), papel.toByteArray() + certificado + unico, VOLTAS, 256)
        return hex(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(conta).encoded)
    }

    /** Lê uma resposta à procura. @param texto Pacote recebido. @param endereco De onde veio. @return `null` se não é do Planner. */
    fun lerResposta(texto: String, endereco: String): Computador? {
        val partes = texto.removePrefix(RESPOSTA).takeIf { it != texto }?.split(' ', limit = 3) ?: return null
        val porta = partes.getOrNull(1)?.toIntOrNull()?.takeIf { it in 1..65_535 } ?: return null
        if (partes.size < 3 || !Regex("[0-9a-f]{16}").matches(partes[0])) return null
        return Computador(partes[0], partes[2].filterNot(Char::isISOControl).take(40), endereco, porta)
    }

    /** Endereços que alcançam a rede inteira: o geral e o de cada rede em que o aparelho está. */
    private fun todos(): List<InetAddress> {
        val redes = try {
            NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && !it.isLoopback }.flatMap { rede -> rede.interfaceAddresses.mapNotNull { it.broadcast } }
        } catch (_: IOException) {
            emptyList()
        }
        return (redes + InetAddress.getByName("255.255.255.255")).distinct()
    }

    /**
     * Procura computadores na rede.
     *
     * @param alvo Identificador de um computador, ou `*` para os que estão com o convite aberto.
     * @param espera Tempo total, em ms. Com um alvo certo, volta assim que ele responde.
     * @param destinos Para onde perguntar.
     * @param porta Porta da pergunta.
     */
    fun procurar(alvo: String, espera: Int, destinos: List<InetAddress> = todos(), porta: Int = PORTA): List<Computador> {
        val achados = LinkedHashMap<String, Computador>()
        DatagramSocket().use { soquete ->
            soquete.broadcast = true
            val pergunta = (PERGUNTA + alvo).toByteArray()
            val fim = System.nanoTime() + espera * 1_000_000L
            var proxima = 0L
            // Pergunta de novo a cada 700 ms, porque pacotes assim se perdem no Wi-Fi, e recolhe respostas até o tempo acabar.
            while (true) {
                val agora = System.nanoTime()
                if (agora >= fim) break
                if (agora >= proxima) {
                    for (destino in destinos) {
                        try {
                            soquete.send(DatagramPacket(pergunta, pergunta.size, destino, porta))
                        } catch (_: IOException) {
                            // Uma das redes pode não aceitar; as outras continuam valendo.
                        }
                    }
                    proxima = agora + 700_000_000L
                }
                soquete.soTimeout = ((minOf(fim, proxima) - agora) / 1_000_000L).toInt().coerceAtLeast(1)
                val pacote = DatagramPacket(ByteArray(256), 256)
                try {
                    soquete.receive(pacote)
                } catch (_: SocketTimeoutException) {
                    continue
                }
                val achado = lerResposta(String(pacote.data, 0, pacote.length, Charsets.UTF_8), pacote.address.hostAddress.orEmpty()) ?: continue
                achados[achado.id] = achado
                if (achado.id == alvo) break
            }
        }
        return achados.values.toList()
    }

    /**
     * Envia um pedido e lê a resposta.
     *
     * @param pc Computador.
     * @param caminho `/parear` ou `/sincronizar`.
     * @param impressao Impressão digital esperada. `null` só no pareamento, quando a prova a confere.
     * @param chave Chave deste celular, ou `null` no pareamento.
     * @param corpo Monta o texto a partir da impressão digital vista na conexão.
     * @throws IOException Sem conexão, tempo esgotado ou outro certificado.
     */
    fun enviar(pc: Computador, caminho: String, impressao: String?, chave: String?, corpo: (ByteArray) -> String): Resposta {
        val porteiro = object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<X509Certificate>?, authType: String?) = throw CertificateException("não usado")
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
            override fun checkServerTrusted(chain: Array<X509Certificate>?, authType: String?) {
                val vista = chain?.firstOrNull()?.let { digital(it.encoded) } ?: throw CertificateException("sem certificado")
                if (impressao != null && !iguais(hex(vista), impressao)) throw CertificateException("outro certificado")
            }
        }
        val contexto = SSLContext.getInstance("TLS").apply { init(null, arrayOf<TrustManager>(porteiro), SecureRandom()) }
        val conexao = URL("https", pc.endereco, pc.porta, caminho).openConnection() as HttpsURLConnection
        try {
            conexao.sslSocketFactory = contexto.socketFactory
            // O endereço muda com a rede. Quem garante que é o computador certo é a impressão digital.
            conexao.hostnameVerifier = HostnameVerifier { nome, _ -> nome == pc.endereco }
            conexao.connectTimeout = ESPERA_CONECTAR
            conexao.readTimeout = ESPERA_LER
            conexao.requestMethod = "POST"
            conexao.doOutput = true
            conexao.useCaches = false
            conexao.instanceFollowRedirects = false
            conexao.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            if (chave != null) conexao.setRequestProperty("Authorization", "Bearer $chave")
            conexao.connect()
            val vista = digital(conexao.serverCertificates.first().encoded)
            conexao.outputStream.use { it.write(corpo(vista).toByteArray()) }
            val codigo = conexao.responseCode
            val entrada = if (codigo < HttpURLConnection.HTTP_BAD_REQUEST) conexao.inputStream else conexao.errorStream
            return Resposta(codigo, entrada?.use { ler(it) }.orEmpty())
        } finally {
            conexao.disconnect()
        }
    }

    /** SHA-256. @param bytes Conteúdo. */
    private fun digital(bytes: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(bytes)

    /** Lê tudo, até o limite. @param entrada Resposta do computador. */
    private fun ler(entrada: java.io.InputStream): String {
        val saida = java.io.ByteArrayOutputStream()
        val bloco = ByteArray(16 * 1024)
        // Lê em blocos até o fim, e desiste se a resposta passar do limite.
        while (true) {
            val lidos = entrada.read(bloco)
            if (lidos < 0) return saida.toString("UTF-8")
            saida.write(bloco, 0, lidos)
            if (saida.size() > MAXIMO) throw IOException("resposta grande demais")
        }
    }
}
