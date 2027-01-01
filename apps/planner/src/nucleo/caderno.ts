/** Regras do caderno: criar, mudar, repetir, costurar e juntar. Nada aqui conhece a tela nem o aparelho. */
import { dataValida, diaDaSemana, entre, montar, somar } from "./datas.ts";
import type { Caderno, Carta, Cor, Dia, Linha, Perfil, Registro, Repete, Tarefa } from "./tipos.ts";

export const PERIODOS = ["manha", "tarde", "noite"] as const;
export const CORES: readonly Cor[] = ["ambar", "coral", "agua", "violeta", "folha", "rio", "creme"];
/** Limites que mantêm a tela legível e o arquivo pequeno. */
export const LIMITES = { titulo: 120, nome: 40, frase: 200, carta: 4000, passos: 40 } as const;

/** Caderno sem nada. */
export const cadernoNovo = (): Caderno => ({ versao: 1, perfil: null, tarefas: {}, linhas: {}, dias: {}, cartas: {} });
let ultimo = 0;
/** Instante atual, sempre maior que o anterior, para duas mudanças seguidas nunca empatarem. */
export const agora = (): number => (ultimo = Math.max(Date.now(), ultimo + 1));
/** Identificador curto e único. */
export const novoId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Registros que não foram apagados. @param grupo Tarefas, linhas, dias ou cartas. */
export const vivos = <T extends Registro>(grupo: Record<string, T>): T[] => Object.values(grupo).filter((um) => !um.apagado);

/** Tarefas de um dia, sem os moldes, na ordem do relógio e depois na de criação. @param caderno Caderno. @param dia Data, ou `null` para "Algum dia". */
export const tarefasDe = (caderno: Caderno, dia: string | null): Tarefa[] =>
  vivos(caderno.tarefas).filter((uma) => !uma.repete && uma.dia === dia).sort((a, b) => (a.hora ?? "99").localeCompare(b.hora ?? "99") || a.id.localeCompare(b.id));

/** Tarefas de dias anteriores que ficaram abertas. As repetidas não entram: a de hoje já substitui a de ontem. @param caderno Caderno. @param hoje Data de hoje. */
export const sobras = (caderno: Caderno, hoje: string): Tarefa[] =>
  vivos(caderno.tarefas).filter((uma) => !uma.repete && !uma.serie && !uma.feita && uma.dia !== null && uma.dia < hoje).sort((a, b) => a.dia!.localeCompare(b.dia!));

/** Diz se uma repetição cai em um dia. @param molde Tarefa com `repete`. @param dia Data. */
function caiEm(molde: Tarefa, dia: string): boolean {
  if (!molde.dia || dia < molde.dia) return false;
  const semana = diaDaSemana(dia), regras: Record<Repete, boolean> = { diaria: true, uteis: semana > 0 && semana < 6, semanal: semana === diaDaSemana(molde.dia) };
  return regras[molde.repete!];
}

/**
 * Cria as tarefas repetidas que faltam em alguns dias.
 * O identificador junta molde e data e o instante é o do molde: dois aparelhos criam o mesmo registro, e uma exclusão nunca volta.
 * @param caderno Caderno, alterado no lugar. @param dias Datas a preencher. @param hoje Data de hoje; dias passados não são criados.
 * @returns `true` se algo foi criado.
 */
export function preencherRepeticoes(caderno: Caderno, dias: readonly string[], hoje: string): boolean {
  let mudou = false;
  // Percorre cada molde ativo em cada dia pedido e cria só o que ainda não existe, nem apagado.
  for (const molde of vivos(caderno.tarefas).filter((uma) => uma.repete)) {
    for (const dia of dias) {
      const id = `${molde.id}@${dia}`;
      if (dia < hoje || caderno.tarefas[id] || !caiEm(molde, dia)) continue;
      const { repete: _, ...base } = molde;
      caderno.tarefas[id] = { ...base, id, dia, serie: molde.id, mudouEm: molde.mudouEm };
      mudou = true;
    }
  }
  return mudou;
}

/** Apaga uma tarefa; com `serie`, para a repetição e tira as próximas que estavam abertas. @param caderno Caderno, alterado no lugar. @param id Tarefa. @param serie Apagar a repetição inteira. */
export function apagarTarefa(caderno: Caderno, id: string, serie = false): void {
  const alvo = caderno.tarefas[id];
  if (!alvo) return;
  const quando = agora();
  caderno.tarefas[id] = { ...alvo, apagado: true, mudouEm: quando };
  if (!serie || !alvo.serie) return;
  const molde = caderno.tarefas[alvo.serie];
  if (molde) caderno.tarefas[molde.id] = { ...molde, apagado: true, mudouEm: quando };
  // As já concluídas ficam: fazem parte da história do dia.
  for (const irma of vivos(caderno.tarefas)) if (irma.serie === alvo.serie && !irma.feita) caderno.tarefas[irma.id] = { ...irma, apagado: true, mudouEm: quando };
}

/** Linhas usadas em um dia, da mais usada para a menos. @param caderno Caderno. @param dia Data. */
export function linhasDoDia(caderno: Caderno, dia: string): string[] {
  const contas = new Map<string, number>();
  // Conta quantas tarefas concluídas cada linha teve.
  for (const { linha, feita } of tarefasDe(caderno, dia)) if (feita && linha) contas.set(linha, (contas.get(linha) ?? 0) + 1);
  return [...contas].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Dá para costurar hoje e qualquer dia que já passou, a partir da véspera do ano da trilha. @param dia Data. @param hoje Data de hoje. @param ano Ano da trilha. */
export const podeCosturar = (dia: string, hoje: string, ano: number): boolean => dia <= hoje && dia >= montar(ano - 1, 12, 31) && dia <= montar(ano, 12, 31);

/** Dias da trilha que já foram costurados. @param caderno Caderno. @param ano Ano. */
export const costurados = (caderno: Caderno, ano: number): Dia[] => vivos(caderno.dias).filter((dia) => dia.id >= montar(ano - 1, 12, 31) && dia.id <= montar(ano, 12, 31));

/**
 * Junta dois cadernos. Em cada registro vale a versão mudada por último; se empatar, a exclusão ganha. A ordem dos dois não importa.
 * @param a Um caderno. @param b O outro. @returns Um caderno novo; os dois ficam como estavam.
 */
export function juntar(a: Caderno, b: Caderno): Caderno {
  /** Escolhe entre duas versões de um registro. @param x Uma. @param y Outra. */
  const vale = <T extends Registro>(x: T | undefined, y: T | undefined): T => {
    if (!x || !y) return (x ?? y)!;
    if (x.mudouEm !== y.mudouEm) return x.mudouEm > y.mudouEm ? x : y;
    if (Boolean(x.apagado) !== Boolean(y.apagado)) return x.apagado ? x : y;
    return JSON.stringify(x) >= JSON.stringify(y) ? x : y;
  };
  /** Junta um grupo inteiro. @param x Um. @param y Outro. */
  const grupo = <T extends Registro>(x: Record<string, T>, y: Record<string, T>): Record<string, T> => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].sort().map((id) => [id, vale(x[id], y[id])]));
  return { versao: 1, perfil: a.perfil || b.perfil ? vale(a.perfil ?? undefined, b.perfil ?? undefined) : null, tarefas: grupo(a.tarefas, b.tarefas), linhas: grupo(a.linhas, b.linhas), dias: grupo(a.dias, b.dias), cartas: grupo(a.cartas, b.cartas) };
}

/**
 * Resumo curto do caderno. Dois aparelhos com o mesmo resumo já têm as mesmas versões e não precisam trocar nada.
 * @param caderno Caderno. @returns Número em base 36.
 */
export function resumir(caderno: Caderno): string {
  const { perfil, tarefas, linhas, dias, cartas } = caderno, grupos = [perfil ? { perfil } : {}, tarefas, linhas, dias, cartas] as readonly Record<string, Registro>[];
  const texto = grupos.map((grupo) => Object.keys(grupo).sort().map((id) => `${id}=${grupo[id]!.mudouEm}${grupo[id]!.apagado ? "x" : ""}`).join()).join("|");
  let um = 0xdeadbeef, outro = 0x41c6ce57;
  // Mistura cada letra em dois números de 32 bits. Não é segredo, só comparação.
  for (let i = 0; i < texto.length; i += 1) { const letra = texto.charCodeAt(i); um = Math.imul(um ^ letra, 2654435761); outro = Math.imul(outro ^ letra, 1597334677); }
  um = Math.imul(um ^ (um >>> 16), 2246822507) ^ Math.imul(outro ^ (outro >>> 13), 3266489909);
  outro = Math.imul(outro ^ (outro >>> 16), 2246822507) ^ Math.imul(um ^ (um >>> 13), 3266489909);
  return `${(um >>> 0).toString(36)}.${(outro >>> 0).toString(36)}`;
}

/**
 * Lê um caderno guardado ou recebido de outro aparelho, descartando registros malformados.
 * @param texto JSON. @returns O caderno, ou `null` se o texto não é um caderno do Planner.
 */
export function lerCaderno(texto: string): Caderno | null {
  let bruto: unknown;
  try { bruto = JSON.parse(texto); } catch { return null; }
  if (!bruto || typeof bruto !== "object" || (bruto as Caderno).versao !== 1) return null;
  const fonte = bruto as Record<string, unknown>;
  /** Confere os campos que todo registro tem. @param um Valor. @param id Chave dele. */
  const registro = (um: unknown, id: string): um is Registro & Record<string, unknown> => Boolean(um) && typeof um === "object" && (um as Registro).id === id && Number.isFinite((um as Registro).mudouEm);
  /** Filtra um grupo. @param nome Campo do arquivo. @param serve Conferência própria do tipo. */
  const grupo = <T extends Registro>(nome: string, serve: (um: Record<string, unknown>) => boolean): Record<string, T> => {
    const itens = fonte[nome];
    if (!itens || typeof itens !== "object") return {};
    return Object.fromEntries(Object.entries(itens).filter(([id, um]) => /^[\w@-]{1,64}$/.test(id) && registro(um, id) && serve(um))) as Record<string, T>;
  };
  /** Texto dentro do limite. @param valor Valor. @param maximo Limite. */
  const texto_ = (valor: unknown, maximo: number): boolean => typeof valor === "string" && valor.length <= maximo;
  const pets = ["arteiro", "canoeiro", "noturno", "lendario", "mateiro"], perfil = fonte.perfil as Perfil | null;
  return {
    versao: 1,
    perfil: perfil && registro(perfil, "perfil") && texto_(perfil.nome, LIMITES.nome) && pets.includes(perfil.pet) ? { ...perfil, cena: /^[a-z]+$/.test(String(perfil.cena)) ? perfil.cena : "mesa", lembretes: perfil.lembretes !== false, vibrar: perfil.vibrar !== false } : null,
    tarefas: grupo<Tarefa>("tarefas", (t) => texto_(t.titulo, LIMITES.titulo) && (t.dia === null || (typeof t.dia === "string" && dataValida(t.dia))) && PERIODOS.includes(t.periodo as "manha") && (t.hora === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t.hora))) && (t.repete === undefined || ["diaria", "uteis", "semanal"].includes(String(t.repete)))),
    linhas: grupo<Linha>("linhas", (l) => texto_(l.nome, LIMITES.nome) && CORES.includes(l.cor as Cor) && Array.isArray(l.passos) && l.passos.length <= LIMITES.passos && l.passos.every((p) => Boolean(p) && /^[\w-]{1,64}$/.test(String(p.id)) && texto_(p.texto, LIMITES.titulo))),
    dias: grupo<Dia>("dias", (d) => dataValida(String(d.id)) && [1, 2, 3, 4, 5].includes(Number(d.humor)) && texto_(d.frase, LIMITES.frase) && Array.isArray(d.linhas) && pets.includes(String(d.pet))),
    cartas: grupo<Carta>("cartas", (c) => /^\d{4}$/.test(String(c.id)) && texto_(c.texto, LIMITES.carta) && dataValida(String(c.abreEm))),
  };
}

/** Um aviso que o aparelho mostra na hora da tarefa. */
export interface Lembrete { id: string; titulo: string; quando: number }
/** Próximos lembretes, no máximo 60 para não encher a agenda do aparelho. @param caderno Caderno. @param instante Agora, em ms. @param hoje Data de hoje. */
export function lembretes(caderno: Caderno, instante: number, hoje: string): Lembrete[] {
  if (!caderno.perfil?.lembretes) return [];
  return vivos(caderno.tarefas)
    .filter((uma) => !uma.repete && !uma.feita && uma.hora && uma.dia && entre(hoje, uma.dia) >= 0 && entre(hoje, uma.dia) <= 14)
    .map((uma) => ({ id: uma.id, titulo: uma.titulo, quando: new Date(`${uma.dia}T${uma.hora}:00`).getTime() }))
    .filter(({ quando }) => quando > instante).sort((a, b) => a.quando - b.quando).slice(0, 60);
}
/** Datas de hoje até daqui a duas semanas, onde as repetições são criadas com antecedência. @param hoje Data de hoje. */
export const proximosDias = (hoje: string): string[] => Array.from({ length: 15 }, (_, indice) => somar(hoje, indice));
