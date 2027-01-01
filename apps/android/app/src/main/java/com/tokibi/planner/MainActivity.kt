package com.tokibi.planner

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.AtomicFile
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Casca do Tokibi Planner no Android: mostra a interface de `apps/planner`, que vai dentro do APK, e guarda o caderno.
 *
 * A página abre em um endereço interno, `https://planner.tokibi.local`, atendido pelos arquivos do próprio app.
 * Nenhum outro endereço abre aqui. A única conversa para fora é com o computador pareado, em [Conexao].
 */
class MainActivity : Activity() {
    companion object {
        private const val ORIGEM = "https://planner.tokibi.local"
        private const val ARQUIVO = "caderno.json"
        private const val LIMITE = 20 * 1024 * 1024
        private const val PEDIDO_AVISOS = 1
        private const val PEDIDO_GUARDAR = 2
        private const val PEDIDO_ABRIR = 3
    }

    private lateinit var tela: WebView

    /** Conversa com o computador, um pedido por vez. */
    private val conexao by lazy { Conexao(applicationContext) }
    private val fila = Executors.newSingleThreadExecutor()

    /** Convite recebido por QR Code, à espera de a página perguntar por ele. */
    @Volatile
    private var convite: String? = null

    /** Cópia à espera de a pessoa escolher onde guardar. */
    private var copia: String? = null

    /** Campo de arquivo da página à espera da escolha. */
    private var escolha: ValueCallback<Array<Uri>>? = null

    /** Monta a tela. O estado mora no caderno, então nada precisa ser restaurado daqui. */
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tela = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#221F2E"))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = Paginas()
            webChromeClient = Arquivos()
            addJavascriptInterface(Ponte(), "TokibiAndroid")
        }
        setContentView(tela)
        receberConvite(intent)
        tela.loadUrl("$ORIGEM/index.html")
    }

    /** O QR Code foi lido com o app já aberto. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        receberConvite(intent)
        tela.evaluateJavascript("window.tokibiConvite && window.tokibiConvite()", null)
    }

    /**
     * Guarda o convite de um endereço `tokibiplanner://parear`. A página mostra o computador e pede confirmação antes de conectar.
     *
     * @param intent Motivo da abertura do app. Pode vir de qualquer app, por isso cada campo é conferido.
     */
    private fun receberConvite(intent: Intent?) {
        val link = intent?.data?.takeIf { it.scheme == "tokibiplanner" && it.host == "parear" } ?: return
        intent.data = null
        val endereco = link.getQueryParameter("h").orEmpty()
        val porta = link.getQueryParameter("p")?.toIntOrNull() ?: return
        val id = link.getQueryParameter("i").orEmpty()
        val codigo = link.getQueryParameter("c").orEmpty()
        val partes = endereco.split('.').map { it.toIntOrNull() ?: -1 }
        val daRede = partes.size == 4 && partes.all { it in 0..255 } && (partes[0] == 10 || (partes[0] == 172 && partes[1] in 16..31) || (partes[0] == 192 && partes[1] == 168))
        if (!daRede || porta !in 1..65_535 || !Regex("[0-9a-f]{16}").matches(id) || !Regex("[0-9A-Z]{8}").matches(codigo)) return
        convite = JSONObject().put("endereco", endereco).put("porta", porta).put("id", id).put("codigo", codigo).toString()
    }

    override fun onResume() {
        super.onResume()
        tela.onResume()
    }

    override fun onPause() {
        tela.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        fila.shutdownNow()
        tela.destroy()
        super.onDestroy()
    }

    /** Primeiro a tela tenta fechar um painel ou voltar para Hoje; só depois o app sai. */
    @Deprecated("O gesto novo exige a biblioteca AndroidX, que o app não usa.")
    override fun onBackPressed() {
        tela.evaluateJavascript("Boolean(window.tokibiVoltar && window.tokibiVoltar())") { fechou -> if (fechou != "true") moveTaskToBack(true) }
    }

    /** Recebe o lugar escolhido para guardar a cópia, ou o arquivo escolhido para juntar. */
    @Deprecated("A versão nova exige a biblioteca AndroidX, que o app não usa.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val lugar = if (resultCode == RESULT_OK) data?.data else null
        if (requestCode == PEDIDO_ABRIR) {
            escolha?.onReceiveValue(if (lugar == null) null else arrayOf(lugar))
            escolha = null
        } else if (requestCode == PEDIDO_GUARDAR) {
            val texto = copia
            copia = null
            if (lugar == null || texto == null) return
            try {
                contentResolver.openOutputStream(lugar)?.use { it.write(texto.toByteArray()) }
            } catch (_: IOException) {
                Toast.makeText(this, "Não consegui guardar a cópia.", Toast.LENGTH_LONG).show()
            }
        }
    }

    /** Pede para mostrar avisos, uma vez, quando já existe algo para avisar. */
    private fun pedirAvisos() {
        if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        val guardados = getPreferences(MODE_PRIVATE)
        if (guardados.getBoolean("pediuAvisos", false)) return
        guardados.edit().putBoolean("pediuAvisos", true).apply()
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PEDIDO_AVISOS)
    }

    /** O que a página pode pedir ao celular. Só a página do próprio app a enxerga, porque nenhuma outra abre aqui. */
    private inner class Ponte {
        /** `AtomicFile` grava ao lado e troca no fim: uma queda no meio mantém a versão anterior. */
        private val arquivo = AtomicFile(File(filesDir, ARQUIVO))

        /** Lê o caderno. Vazio quer dizer primeira vez. */
        @JavascriptInterface
        @Synchronized
        fun ler(): String = try {
            arquivo.readFully().toString(Charsets.UTF_8)
        } catch (_: IOException) {
            ""
        }

        /** Grava o caderno inteiro. @param texto JSON. @return `false` se o aparelho recusou. */
        @JavascriptInterface
        @Synchronized
        fun gravar(texto: String): Boolean {
            if (texto.length > LIMITE) return false
            val saida = try {
                arquivo.startWrite()
            } catch (_: IOException) {
                return false
            }
            return try {
                saida.write(texto.toByteArray())
                arquivo.finishWrite(saida)
                true
            } catch (_: IOException) {
                arquivo.failWrite(saida)
                false
            }
        }

        /** Vibra pelo toque da própria tela, que já segue o ajuste do celular. @param tipo `tick`, `tap` ou `success`. */
        @JavascriptInterface
        fun vibrar(tipo: String) {
            val toque = when {
                tipo == "success" && Build.VERSION.SDK_INT >= 30 -> HapticFeedbackConstants.CONFIRM
                tipo == "success" -> HapticFeedbackConstants.LONG_PRESS
                tipo == "tap" -> HapticFeedbackConstants.VIRTUAL_KEY
                else -> HapticFeedbackConstants.CLOCK_TICK
            }
            runOnUiThread { tela.performHapticFeedback(toque) }
        }

        /** Troca os lembretes marcados. @param lista JSON com `id`, `titulo` e `quando`. */
        @JavascriptInterface
        fun agendar(lista: String) {
            Lembretes.trocar(applicationContext, lista)
            if (lista != "[]") runOnUiThread { pedirAvisos() }
        }

        /** Respostas prontas, à espera de a página buscar. */
        private val respostas = ConcurrentHashMap<Int, String>()

        /** Computador pareado, em JSON. */
        @JavascriptInterface
        fun conexao(): String = conexao.estado().toString()

        /** Desfaz o pareamento deste lado. */
        @JavascriptInterface
        fun esquecer() = conexao.esquecer()

        /** Entrega o convite lido por QR Code, uma vez só. */
        @JavascriptInterface
        fun convite(): String = convite.orEmpty().also { convite = null }

        /** Faz um pedido de rede e avisa a página quando terminar. @param numero Número do pedido. @param tipo O que fazer. @param dados JSON do pedido. */
        @JavascriptInterface
        fun pedir(numero: Int, tipo: String, dados: String) = fila.execute {
            respostas[numero] = conexao.pedir(tipo, dados)
            runOnUiThread { if (!isDestroyed) tela.evaluateJavascript("window.tokibiRede && window.tokibiRede($numero)", null) }
        }

        /** Entrega uma resposta pronta. @param numero Número do pedido. */
        @JavascriptInterface
        fun resposta(numero: Int): String = respostas.remove(numero).orEmpty()

        /** Abre a tela do Android para escolher onde guardar uma cópia. @param nome Nome sugerido. @param texto Conteúdo. */
        @JavascriptInterface
        fun exportar(nome: String, texto: String) = runOnUiThread {
            copia = texto
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, nome), PEDIDO_GUARDAR)
        }
    }

    /** Atende o campo de arquivo da página com o seletor do Android. */
    private inner class Arquivos : WebChromeClient() {
        override fun onShowFileChooser(webView: WebView?, filePathCallback: ValueCallback<Array<Uri>>?, fileChooserParams: FileChooserParams?): Boolean {
            escolha?.onReceiveValue(null)
            escolha = filePathCallback
            // Alguns gerenciadores não reconhecem .json, por isso o filtro aceita qualquer tipo; a página confere o conteúdo.
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PEDIDO_ABRIR)
            return true
        }
    }

    /** Entrega os arquivos do APK e bloqueia qualquer outro endereço. */
    private inner class Paginas : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = request?.url?.toString()?.startsWith("$ORIGEM/") != true

        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse {
            val endereco = request?.url
            val caminho = endereco?.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            if (endereco == null || !endereco.toString().startsWith("$ORIGEM/") || caminho.contains("..")) return vazio(403, "Forbidden")
            val tipo = when (caminho.substringAfterLast('.')) {
                "html" -> "text/html"
                "css" -> "text/css"
                "js" -> "text/javascript"
                "webp" -> "image/webp"
                "ttf" -> "font/ttf"
                "otf" -> "font/otf"
                else -> "application/octet-stream"
            }
            return try {
                WebResourceResponse(tipo, "utf-8", assets.open(caminho))
            } catch (_: IOException) {
                vazio(404, "Not Found")
            }
        }

        /** Resposta sem conteúdo. @param codigo Código HTTP. @param motivo Texto do código. */
        private fun vazio(codigo: Int, motivo: String) = WebResourceResponse("text/plain", "utf-8", codigo, motivo, emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }
}
