package com.tokibi.planner

import android.content.Context
import android.os.Build
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.security.GeneralSecurityException

/**
 * Lembra com qual computador este celular conversa e faz os pedidos da página. Tudo aqui pode demorar: chame fora da tela.
 *
 * A chave fica nas preferências do app, que outros apps não leem e que não entram na cópia de segurança.
 */
class Conexao(contexto: Context) {
    private val guardado = contexto.getSharedPreferences("conexao", Context.MODE_PRIVATE)

    /** Identificador deste celular, sorteado na primeira vez. */
    private val meuId: String
        get() = guardado.getString("meuId", null) ?: Rede.hex(Rede.sortear(8)).also { guardado.edit().putString("meuId", it).apply() }

    /** Computador pareado, com o último endereço conhecido. */
    private fun pareado(): Computador? {
        val id = guardado.getString("id", null) ?: return null
        return Computador(id, guardado.getString("nome", "").orEmpty(), guardado.getString("endereco", "").orEmpty(), guardado.getInt("porta", Rede.PORTA))
    }

    /** Situação para a tela: `{"computador":{"id","nome"}}` ou `{}`. */
    fun estado(): JSONObject = JSONObject().apply { pareado()?.let { put("computador", JSONObject().put("id", it.id).put("nome", it.nome)) } }

    /** Esquece o computador. Ele ainda mostra este celular na lista até ser removido lá. */
    fun esquecer() = guardado.edit().remove("id").remove("nome").remove("endereco").remove("porta").remove("impressao").remove("chave").apply()

    /**
     * Atende um pedido da página.
     *
     * @param tipo `procurar`, `parear` ou `sincronizar`.
     * @param dados JSON do pedido.
     * @return JSON com o resultado, ou `{"erro": motivo}`.
     */
    fun pedir(tipo: String, dados: String): String = try {
        when (tipo) {
            "procurar" -> JSONObject().put("computadores", JSONArray(Rede.procurar("*", 2_500).map(::emJson))).toString()
            "parear" -> parear(JSONObject(dados)).toString()
            "sincronizar" -> sincronizar(dados)
            else -> erro("pedido")
        }
    } catch (_: IOException) {
        erro("rede")
    } catch (_: GeneralSecurityException) {
        erro("seguranca")
    } catch (_: JSONException) {
        erro("resposta")
    }

    private fun erro(motivo: String): String = JSONObject().put("erro", motivo).toString()

    /** @param pc Computador achado na rede. */
    private fun emJson(pc: Computador): JSONObject = JSONObject().put("id", pc.id).put("nome", pc.nome).put("endereco", pc.endereco).put("porta", pc.porta)

    /** Prova que conhece o código, confere a prova do computador e só então guarda a chave. @param dados `endereco`, `porta`, `id` e `codigo`. */
    private fun parear(dados: JSONObject): JSONObject {
        val pc = Computador(dados.getString("id"), "", dados.getString("endereco"), dados.getInt("porta"))
        val codigo = dados.getString("codigo")
        val unico = Rede.sortear(16)
        var impressao = ByteArray(0)
        val resposta = Rede.enviar(pc, "/parear", null, null) { vista ->
            impressao = vista
            JSONObject().put("id", meuId).put("nome", Build.MODEL).put("unico", Rede.hex(unico)).put("prova", Rede.provar("celular", codigo, vista, unico)).toString()
        }
        val feito = JSONObject(resposta.texto)
        if (resposta.codigo != 200) return feito
        // Quem não conhece o código não consegue fazer esta prova, mesmo que tenha respondido no lugar do computador.
        if (!Rede.iguais(feito.getString("prova"), Rede.provar("computador", codigo, impressao, unico))) return JSONObject().put("erro", "seguranca")
        guardado.edit().putString("id", feito.getString("id")).putString("nome", feito.getString("nome")).putString("endereco", pc.endereco).putInt("porta", pc.porta)
            .putString("impressao", Rede.hex(impressao)).putString("chave", feito.getString("chave")).apply()
        return estado()
    }

    /** Envia o pedido ao computador. Se ele mudou de endereço, procura uma vez e tenta de novo. @param dados Texto da página, repassado como veio. */
    private fun sincronizar(dados: String): String {
        val pc = pareado() ?: return erro("sem-computador")
        val impressao = guardado.getString("impressao", null)
        val chave = guardado.getString("chave", null)
        if (impressao == null || chave == null) return erro("sem-computador")
        val resposta = try {
            Rede.enviar(pc, "/sincronizar", impressao, chave) { dados }
        } catch (falha: IOException) {
            val achado = Rede.procurar(pc.id, 2_500).firstOrNull() ?: throw falha
            guardado.edit().putString("endereco", achado.endereco).putInt("porta", achado.porta).apply()
            Rede.enviar(achado, "/sincronizar", impressao, chave) { dados }
        }
        // O computador desfez o pareamento: não adianta insistir.
        if (resposta.codigo == 401) {
            esquecer()
            return erro("desconhecido")
        }
        return resposta.texto
    }
}
