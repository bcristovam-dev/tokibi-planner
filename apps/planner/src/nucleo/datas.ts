/** Datas em texto AAAA-MM-DD, sempre no calendário local. As contas usam UTC por dentro para o horário de verão não atrapalhar. */

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"] as const;
export const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
const DIA_MS = 86_400_000;

/** Dois dígitos. @param valor Número. */
const dois = (valor: number): string => String(valor).padStart(2, "0");
/** Data local de um instante. @param agora Instante; o padrão é agora. */
export const isoDe = (agora: Date = new Date()): string => `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
/** Monta uma data. @param ano Ano. @param mes Mês, de 1 a 12. @param dia Dia do mês. */
export const montar = (ano: number, mes: number, dia: number): string => `${ano}-${dois(mes)}-${dois(dia)}`;
/** Separa uma data em ano, mês (1 a 12) e dia. @param iso Data. */
export const partes = (iso: string): [ano: number, mes: number, dia: number] => iso.split("-").map(Number) as [number, number, number];
/** Instante UTC de uma data, só para contas. @param iso Data. */
const utc = (iso: string): number => { const [ano, mes, dia] = partes(iso); return Date.UTC(ano, mes - 1, dia); };
/** Soma dias. @param iso Data. @param dias Quantos; aceita negativo. */
export const somar = (iso: string, dias: number): string => new Date(utc(iso) + dias * DIA_MS).toISOString().slice(0, 10);
/** Dias de uma data até outra. @param de Começo. @param ate Fim. */
export const entre = (de: string, ate: string): number => Math.round((utc(ate) - utc(de)) / DIA_MS);
/** Dia da semana, 0 é domingo. @param iso Data. */
export const diaDaSemana = (iso: string): number => new Date(utc(iso)).getUTCDay();
/** Quantos dias um mês tem. @param ano Ano. @param mes Mês, de 1 a 12. */
export const diasNoMes = (ano: number, mes: number): number => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
/** Diz se o texto é uma data que existe. @param valor Texto a conferir. */
export const dataValida = (valor: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(utc(valor)) && new Date(utc(valor)).toISOString().slice(0, 10) === valor;
/** Os sete dias da semana de uma data, de segunda a domingo. @param iso Data. */
export const semanaDe = (iso: string): string[] => { const segunda = somar(iso, -((diaDaSemana(iso) + 6) % 7)); return Array.from({ length: 7 }, (_, indice) => somar(segunda, indice)); };
/** Ano mostrado na trilha: no dia 31 de dezembro, já é o próximo. @param iso Hoje. */
export const anoDaTrilha = (iso: string): number => { const [ano, mes, dia] = partes(iso); return mes === 12 && dia === 31 ? ano + 1 : ano; };
/** "quinta, 31 de dezembro". @param iso Data. */
export const porExtenso = (iso: string): string => { const [, mes, dia] = partes(iso); return `${SEMANA[diaDaSemana(iso)]}, ${dia} de ${MESES[mes - 1]}`; };
/** Primeira letra maiúscula. @param texto Texto. */
export const maiuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
/** "hoje", "amanhã", "ontem" ou "sex, 8 jan". @param iso Data. @param hoje Data de hoje. */
export function curta(iso: string, hoje: string): string {
  const falta = entre(hoje, iso);
  if (falta === 0) return "hoje";
  if (falta === 1) return "amanhã";
  if (falta === -1) return "ontem";
  const [, mes, dia] = partes(iso);
  return `${SEMANA[diaDaSemana(iso)]!.slice(0, 3)}, ${dia} ${MESES[mes - 1]!.slice(0, 3)}`;
}

/** Domingo de Páscoa pelo algoritmo gregoriano anônimo. @param ano Ano. */
export function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const soma = h + l - 7 * m + 114;
  return montar(ano, Math.floor(soma / 31), (soma % 31) + 1);
}

/** Feriados nacionais e datas de festa do Brasil. @param ano Ano. @returns Data para nome. */
export function feriados(ano: number): Record<string, string> {
  const domingo = pascoa(ano);
  return {
    [montar(ano, 1, 1)]: "Ano-Novo", [somar(domingo, -47)]: "Carnaval", [somar(domingo, -2)]: "Sexta-feira Santa", [domingo]: "Páscoa",
    [montar(ano, 4, 21)]: "Tiradentes", [montar(ano, 5, 1)]: "Dia do Trabalho", [somar(domingo, 60)]: "Corpus Christi", [montar(ano, 6, 24)]: "São João",
    [montar(ano, 9, 7)]: "Independência", [montar(ano, 10, 12)]: "Nossa Senhora Aparecida", [montar(ano, 11, 2)]: "Finados",
    [montar(ano, 11, 15)]: "Proclamação da República", [montar(ano, 11, 20)]: "Consciência Negra", [montar(ano, 12, 25)]: "Natal",
  };
}
