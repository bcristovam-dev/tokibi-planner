/** Entende uma tarefa escrita como se fala: "Dentista sexta 14h #saúde". O que foi entendido sai do título e aparece na tela antes de salvar. */
import { MESES, SEMANA, diaDaSemana, dataValida, entre, montar, partes, somar } from "./datas.ts";
import type { Linha, Periodo, Repete } from "./tipos.ts";

/** O que foi entendido. `dia` ausente quer dizer que o texto não falou de data; `null` é "algum dia". */
export interface Entendido { titulo: string; dia?: string | null; periodo?: Periodo; hora?: string; linha?: string; repete?: Repete }

/** Texto sem acento e em minúsculas, com o mesmo comprimento do original. @param texto Texto. */
export const simples = (texto: string): string => Array.from(texto, (letra) => letra.normalize("NFD").charAt(0).toLowerCase()).join("");
/** Parte do dia de um horário. @param hora HH:MM. */
export const periodoDaHora = (hora: string): Periodo => (hora < "12:00" ? "manha" : hora < "18:00" ? "tarde" : "noite");

const DIAS = SEMANA.map((nome) => simples(nome));
const NOME_DO_DIA = `(${DIAS.join("|")})`;
const NOME_DO_MES = MESES.map((nome) => simples(nome)).join("|");

/**
 * Lê uma frase e separa título, data, horário, linha e repetição.
 * @param texto Frase digitada. @param hoje Data de hoje. @param linhas Linhas que existem, para reconhecer `#nome`.
 */
export function interpretar(texto: string, hoje: string, linhas: readonly Linha[]): Entendido {
  let resto = texto.replace(/\s+/g, " ").trim();
  const achado: Entendido = { titulo: "" };
  /** Procura um trecho, tira do título e devolve os grupos. A busca ignora acentos. @param padrao O que procurar, já sem acento. */
  const tirar = (padrao: string): RegExpExecArray | null => {
    const encontro = new RegExp(`(?<![\\p{L}\\d])(?:${padrao})(?![\\p{L}\\d])`, "u").exec(simples(resto));
    if (encontro) resto = `${resto.slice(0, encontro.index)} ${resto.slice(encontro.index + encontro[0].length)}`.replace(/\s+/g, " ").trim();
    return encontro;
  };
  /** Próxima data que cai em um dia da semana; hoje não conta. @param alvo 0 é domingo. */
  const proximo = (alvo: number): string => somar(hoje, (alvo - diaDaSemana(hoje) + 6) % 7 + 1);

  // Cada linha é testada pelo nome depois do #; a primeira que combinar vale.
  for (const linha of linhas) {
    const nome = simples(linha.nome).replace(/[^a-z0-9]+/g, "");
    const marca = /#([a-z0-9]+)/.exec(simples(resto));
    if (!marca || !nome.startsWith(marca[1]!)) continue;
    achado.linha = linha.id;
    resto = `${resto.slice(0, marca.index)}${resto.slice(marca.index + marca[0].length)}`.replace(/\s+/g, " ").trim();
    break;
  }

  if (tirar("todos? os dias|todo dia")) achado.repete = "diaria";
  else if (tirar("(?:em |nos )?dias uteis")) achado.repete = "uteis";
  else {
    const toda = tirar(`tod[ao]s?(?: [ao]s)? ${NOME_DO_DIA}s?(?:-feiras?)?`);
    if (toda) {
      const alvo = DIAS.indexOf(toda[1]!);
      achado.repete = "semanal";
      achado.dia = alvo === diaDaSemana(hoje) ? hoje : proximo(alvo);
    }
  }

  const hora = tirar("(?:as |a )?([01]?\\d|2[0-3])(?:h([0-5]\\d)?|:([0-5]\\d))(?: ?horas?)?") ?? tirar("as ([01]?\\d|2[0-3])()()");
  if (hora) achado.hora = `${hora[1]!.padStart(2, "0")}:${hora[2] || hora[3] || "00"}`;
  else if (tirar("(?:ao )?meio-dia")) achado.hora = "12:00";
  if (achado.hora) achado.periodo = periodoDaHora(achado.hora);
  else if (tirar("(?:de|pela) manha")) achado.periodo = "manha";
  else if (tirar("(?:a|de|pela) tarde")) achado.periodo = "tarde";
  else if (tirar("(?:a|de|pela) noite")) achado.periodo = "noite";

  if (achado.dia === undefined) {
    const [ano, mesAtual] = partes(hoje);
    const extenso = tirar(`(?:dia )?(\\d{1,2}) de (${NOME_DO_MES})`), barra = extenso ? null : tirar("(?:dia )?(\\d{1,2})/(\\d{1,2})"), soDia = extenso || barra ? null : tirar("dia (\\d{1,2})");
    const dia = Number((extenso ?? barra ?? soDia)?.[1]);
    if (dia) {
      const mes = extenso ? MESES.findIndex((nome) => simples(nome) === extenso[2]) + 1 : barra ? Number(barra[2]) : mesAtual;
      let data = montar(ano, mes, dia);
      // Data que já passou vai para o ano seguinte ou, quando só o dia foi dito, para o mês seguinte.
      if (entre(hoje, data) < 0) data = soDia ? montar(mes === 12 ? ano + 1 : ano, (mes % 12) + 1, dia) : montar(ano + 1, mes, dia);
      if (dataValida(data)) achado.dia = data;
    } else if (tirar("depois de amanha")) achado.dia = somar(hoje, 2);
    else if (tirar("amanha")) achado.dia = somar(hoje, 1);
    else if (tirar("hoje")) achado.dia = hoje;
    else if (tirar("algum dia")) achado.dia = null;
    else {
      // "Segunda via do boleto" não é data: o dia da semana só vale com "na", "próxima", "-feira" ou no fim da frase.
      const semana = tirar(`(?:n[ao]|(?:n[ao] )?proxim[ao]|ate|est[ae]) ${NOME_DO_DIA}(?:-feira)?`) ?? tirar(`${NOME_DO_DIA}-feira`) ?? tirar(`${NOME_DO_DIA}(?=$)`);
      if (semana) achado.dia = proximo(DIAS.indexOf(semana[1]!));
    }
  }
  achado.titulo = resto.replace(/^[\s,;-]+|[\s,;-]+$/g, "").trim();
  if (achado.titulo) achado.titulo = achado.titulo.charAt(0).toUpperCase() + achado.titulo.slice(1);
  return achado;
}
