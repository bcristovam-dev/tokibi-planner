/** Regras do Planner. Rode com `npm test`. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { agora, apagarTarefa, cadernoNovo, juntar, lembretes, lerCaderno, linhasDoDia, podeCosturar, preencherRepeticoes, proximosDias, resumir, sobras, tarefasDe } from "../src/nucleo/caderno.ts";
import { anoDaTrilha, curta, dataValida, diasNoMes, entre, feriados, pascoa, porExtenso, semanaDe, somar } from "../src/nucleo/datas.ts";
import { interpretar } from "../src/nucleo/entrada.ts";
import { formaEm, NIVEIS, proximaForma } from "../src/nucleo/pets.ts";
import { gradeDoQr, qrEmSvg } from "../src/nucleo/qr.ts";
import type { Caderno, Linha, Tarefa } from "../src/nucleo/tipos.ts";

const HOJE = "2026-12-31"; // quinta-feira
const LINHAS: Linha[] = [{ id: "s", nome: "Saúde", cor: "folha", passos: [], mudouEm: 1 }, { id: "t", nome: "Trabalho", cor: "rio", passos: [], mudouEm: 1 }];
const ler = (texto: string) => interpretar(texto, HOJE, LINHAS);
const tarefa = (id: string, mais: Partial<Tarefa> = {}): Tarefa => ({ id, titulo: id, dia: HOJE, periodo: "manha", mudouEm: 1, ...mais });
const comTarefas = (...lista: Tarefa[]): Caderno => ({ ...cadernoNovo(), tarefas: Object.fromEntries(lista.map((uma) => [uma.id, uma])) });

test("contas de data", () => {
  assert.equal(somar(HOJE, 1), "2027-01-01");
  assert.equal(entre("2027-01-01", "2027-12-31"), 364);
  assert.equal(diasNoMes(2027, 2), 28);
  assert.equal(diasNoMes(2028, 2), 29);
  assert.equal(dataValida("2027-02-29"), false);
  assert.equal(porExtenso("2027-01-01"), "sexta, 1 de janeiro");
  assert.deepEqual([semanaDe(HOJE)[0], semanaDe(HOJE)[6]], ["2026-12-28", "2027-01-03"]);
  assert.equal(anoDaTrilha(HOJE), 2027);
  assert.equal(anoDaTrilha("2027-12-30"), 2027);
  assert.equal(curta("2027-01-01", HOJE), "amanhã");
});

test("feriados de 2027", () => {
  assert.equal(pascoa(2027), "2027-03-28");
  assert.equal(pascoa(2026), "2026-04-05");
  const lista = feriados(2027);
  assert.equal(lista["2027-02-09"], "Carnaval");
  assert.equal(lista["2027-03-26"], "Sexta-feira Santa");
  assert.equal(lista["2027-05-27"], "Corpus Christi");
});

test("entende frases em português", () => {
  assert.deepEqual(ler("dentista amanhã 14h #saúde"), { titulo: "Dentista", dia: "2027-01-01", hora: "14:00", periodo: "tarde", linha: "s" });
  assert.deepEqual(ler("Reunião na segunda às 9h30 #trab"), { titulo: "Reunião", dia: "2027-01-04", hora: "09:30", periodo: "manha", linha: "t" });
  assert.deepEqual(ler("pagar aluguel dia 5"), { titulo: "Pagar aluguel", dia: "2027-01-05" });
  assert.deepEqual(ler("viagem 15 de março"), { titulo: "Viagem", dia: "2027-03-15" });
  assert.deepEqual(ler("Consulta 10/02 às 8"), { titulo: "Consulta", dia: "2027-02-10", hora: "08:00", periodo: "manha" });
  assert.deepEqual(ler("ligar pra mãe à noite"), { titulo: "Ligar pra mãe", periodo: "noite" });
  assert.deepEqual(ler("aprender violão algum dia"), { titulo: "Aprender violão", dia: null });
  assert.deepEqual(ler("cinema sexta"), { titulo: "Cinema", dia: "2027-01-01" });
});

test("não confunde título com data", () => {
  assert.deepEqual(ler("segunda via do boleto"), { titulo: "Segunda via do boleto" });
  assert.deepEqual(ler("comprar 2 pães"), { titulo: "Comprar 2 pães" });
  assert.equal(ler("ver o amanhecer").dia, undefined);
  assert.equal(ler("evento 31/02").dia, undefined);
  assert.equal(ler("plano #outra").titulo, "Plano #outra");
});

test("entende repetição", () => {
  assert.deepEqual(ler("beber água todo dia"), { titulo: "Beber água", repete: "diaria" });
  assert.deepEqual(ler("daily dias úteis 9h"), { titulo: "Daily", repete: "uteis", hora: "09:00", periodo: "manha" });
  assert.deepEqual(ler("feira toda quarta"), { titulo: "Feira", repete: "semanal", dia: "2027-01-06" });
  assert.equal(ler("futebol toda quinta").dia, HOJE);
});

test("repetição não duplica e respeita o que foi apagado", () => {
  const caderno = comTarefas(tarefa("agua", { repete: "uteis" }));
  assert.equal(preencherRepeticoes(caderno, proximosDias(HOJE), HOJE), true);
  assert.equal(preencherRepeticoes(caderno, proximosDias(HOJE), HOJE), false);
  assert.equal(tarefasDe(caderno, HOJE).length, 1, "o molde não aparece");
  assert.equal(tarefasDe(caderno, "2027-01-02").length, 0, "sábado fica livre");
  apagarTarefa(caderno, `agua@${HOJE}`);
  preencherRepeticoes(caderno, [HOJE], HOJE);
  assert.equal(tarefasDe(caderno, HOJE).length, 0);
  caderno.tarefas["agua@2027-01-01"]!.feita = 5;
  apagarTarefa(caderno, "agua@2027-01-04", true);
  assert.equal(tarefasDe(caderno, "2027-01-05").length, 0);
  assert.equal(tarefasDe(caderno, "2027-01-01").length, 1, "a concluída fica");
});

test("sobras deixam de fora feitas, repetidas e sem data", () => {
  const ontem = "2026-12-30";
  assert.deepEqual(sobras(comTarefas(tarefa("a", { dia: ontem }), tarefa("b", { dia: ontem, feita: 1 }), tarefa("c@x", { dia: ontem, serie: "c" }), tarefa("d", { dia: null }), tarefa("e")), HOJE).map((uma) => uma.id), ["a"]);
});

test("juntar dá o mesmo resultado nos dois aparelhos", () => {
  const pc = comTarefas(tarefa("a", { titulo: "velho", mudouEm: 1 }), tarefa("b"), tarefa("c", { mudouEm: 9, apagado: true }));
  const celular = comTarefas(tarefa("a", { titulo: "novo", mudouEm: 2 }), tarefa("c", { mudouEm: 3 }), tarefa("d"));
  const um = juntar(pc, celular), outro = juntar(celular, pc);
  assert.deepEqual(um, outro);
  assert.equal(um.tarefas.a!.titulo, "novo");
  assert.equal(um.tarefas.c!.apagado, true, "a exclusão viaja");
  assert.equal(Object.keys(um.tarefas).length, 4);
  assert.deepEqual(juntar(um, um), um);
});

test("arquivo estranho não entra", () => {
  assert.equal(lerCaderno("oi"), null);
  assert.equal(lerCaderno('{"versao":2}'), null);
  const sujo = { ...comTarefas(tarefa("boa"), tarefa("ruim", { dia: "2027-13-40" }), tarefa("torta", { hora: "25:00" })), dias: { x: 1 } };
  assert.deepEqual(Object.keys(lerCaderno(JSON.stringify(sujo))!.tarefas), ["boa"]);
  const inteiro = comTarefas(tarefa("a", { hora: "09:00" }));
  assert.deepEqual(lerCaderno(JSON.stringify(inteiro)), inteiro);
});

test("linhas do dia, costura e evolução", () => {
  const caderno = comTarefas(tarefa("a", { linha: "s", feita: 1 }), tarefa("b", { linha: "t", feita: 1 }), tarefa("c", { linha: "t", feita: 1 }), tarefa("d", { linha: "s" }));
  assert.deepEqual(linhasDoDia(caderno, HOJE), ["t", "s"]);
  assert.equal(podeCosturar(HOJE, HOJE, 2027), true);
  assert.equal(podeCosturar("2027-01-01", HOJE, 2027), false);
  assert.equal(podeCosturar("2026-12-30", HOJE, 2027), false);
  assert.deepEqual(NIVEIS.map((nivel) => formaEm("arteiro", nivel).nome), ["Ovo pintado", "Rabisco", "Arteiro", "Pinta-o-Sete", "Saci"]);
  assert.equal(proximaForma("mateiro", 12)!.nivel, 25);
  assert.equal(proximaForma("mateiro", 40), undefined);
});

test("lembretes só do que ainda vem, em ordem", () => {
  const caderno = { ...comTarefas(tarefa("tarde", { hora: "18:00" }), tarefa("cedo", { hora: "15:00" }), tarefa("foi", { hora: "08:00" }), tarefa("feita", { hora: "20:00", feita: 1 }), tarefa("solta")), perfil: { id: "perfil", mudouEm: 1, nome: "", pet: "arteiro" as const, cena: "mesa", lembretes: true, vibrar: true } };
  assert.deepEqual(lembretes(caderno, new Date(`${HOJE}T13:00:00`).getTime(), HOJE).map((um) => um.id), ["cedo", "tarde"]);
  assert.deepEqual(lembretes({ ...caderno, perfil: { ...caderno.perfil, lembretes: false } }, 0, HOJE), []);
});

test("instantes nunca empatam", () => { assert.ok(agora() < agora()); });

test("resumo igual só quando as versões são iguais", () => {
  const a = comTarefas(tarefa("um"), tarefa("dois")), b = comTarefas(tarefa("dois"), tarefa("um"));
  assert.equal(resumir(a), resumir(b));
  assert.equal(resumir(cadernoNovo()), resumir(cadernoNovo()));
  assert.notEqual(resumir(a), resumir(comTarefas(tarefa("um"), tarefa("dois", { mudouEm: 2 }))));
  assert.notEqual(resumir(a), resumir(comTarefas(tarefa("um"), tarefa("dois", { apagado: true }))));
  // Depois de trocar os cadernos, os dois lados chegam ao mesmo resumo.
  const c = comTarefas(tarefa("um", { mudouEm: 9 }), tarefa("três"));
  assert.equal(resumir(juntar(a, c)), resumir(juntar(c, a)));
});

test("QR Code do convite", () => {
  const link = "tokibiplanner://parear?h=192.168.100.100&p=47827&i=00112233445566aa&c=ABCD2345", grade = gradeDoQr(link)!;
  assert.equal(grade.length, 33);
  // Um código com este texto, já lido por um leitor de verdade, tem esta soma. Se mudar, leia de novo antes de aceitar.
  assert.equal(grade.flat().reduce((soma, escuro, posicao) => (soma * 31 + (escuro ? posicao + 1 : 0)) % 1_000_003, 7), 479150);
  assert.equal(gradeDoQr("x".repeat(107)), null);
  assert.equal(qrEmSvg("x".repeat(107)), "");
});
