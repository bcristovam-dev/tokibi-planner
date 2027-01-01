package com.tokibi.planner

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONArray

/**
 * Lembretes das tarefas com horário.
 *
 * A tela manda a lista inteira a cada mudança. Aqui os alarmes antigos saem e os novos entram. Os alarmes não são exatos:
 * o Android pode atrasar alguns minutos para poupar bateria, e assim o app não precisa da permissão especial de alarme.
 */
class Lembretes : BroadcastReceiver() {
    companion object {
        private const val PREFERENCIAS = "lembretes"
        private const val CHAVE_LISTA = "lista"
        private const val CANAL = "tarefas"
        private const val ACAO_AVISAR = "com.tokibi.planner.AVISAR"
        private const val JANELA_MS = 5 * 60_000L

        /** Alarme de uma tarefa. O endereço diferente em cada um impede que um substitua o outro. @param id Tarefa. @param titulo Texto do aviso. */
        private fun alarme(contexto: Context, id: String, titulo: String): PendingIntent {
            val intencao = Intent(contexto, Lembretes::class.java).setAction(ACAO_AVISAR).setData(Uri.fromParts("tarefa", id, null)).putExtra("titulo", titulo)
            return PendingIntent.getBroadcast(contexto, 0, intencao, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        /** Troca todos os alarmes pelos da lista. @param lista JSON com `id`, `titulo` e `quando`, em ms. */
        fun trocar(contexto: Context, lista: String) {
            val guardados = contexto.getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE)
            val antiga = guardados.getString(CHAVE_LISTA, "[]").orEmpty()
            if (antiga == lista) return
            val relogio = contexto.getSystemService(AlarmManager::class.java)
            val velhos = JSONArray(antiga)
            // Cancela cada alarme da lista anterior; os que continuam valendo voltam logo abaixo.
            for (posicao in 0 until velhos.length()) relogio.cancel(alarme(contexto, velhos.getJSONObject(posicao).getString("id"), ""))
            marcar(contexto, lista)
            guardados.edit().putString(CHAVE_LISTA, lista).apply()
        }

        /** Marca os alarmes que ainda não passaram. @param lista JSON dos lembretes. */
        private fun marcar(contexto: Context, lista: String) {
            val relogio = contexto.getSystemService(AlarmManager::class.java)
            val novos = JSONArray(lista)
            // Percorre a lista, que a tela já limita a 60 itens.
            for (posicao in 0 until novos.length()) {
                val item = novos.getJSONObject(posicao)
                val quando = item.getLong("quando")
                if (quando > System.currentTimeMillis()) relogio.setWindow(AlarmManager.RTC_WAKEUP, quando, JANELA_MS, alarme(contexto, item.getString("id"), item.getString("titulo")))
            }
        }

        /** Remarca o que estava guardado, porque o Android apaga os alarmes ao reiniciar. */
        private fun remarcar(contexto: Context) = marcar(contexto, contexto.getSharedPreferences(PREFERENCIAS, Context.MODE_PRIVATE).getString(CHAVE_LISTA, "[]").orEmpty())
    }

    /** Recebe a hora de uma tarefa ou o aviso de que o celular reiniciou. */
    override fun onReceive(contexto: Context, intencao: Intent) {
        if (intencao.action != ACAO_AVISAR) {
            remarcar(contexto)
            return
        }
        val avisos = contexto.getSystemService(NotificationManager::class.java)
        avisos.createNotificationChannel(NotificationChannel(CANAL, "Tarefas com horário", NotificationManager.IMPORTANCE_DEFAULT))
        val abrir = PendingIntent.getActivity(contexto, 0, Intent(contexto, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val aviso = Notification.Builder(contexto, CANAL)
            .setSmallIcon(R.drawable.ic_aviso)
            .setColor(0xFFFFB940.toInt())
            .setContentTitle(intencao.getStringExtra("titulo").orEmpty())
            .setContentText("Está na hora.")
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .build()
        // Sem a permissão de notificações, o Android ignora o aviso sem erro.
        avisos.notify(intencao.data?.schemeSpecificPart.hashCode(), aviso)
    }
}
