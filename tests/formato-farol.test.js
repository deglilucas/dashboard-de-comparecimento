// Exportação do Farol com a coluna "Procedimentos" mesclada ("1: data - tipo - situação | 2: ...") e uma linha por consulta.
// O painel tem que dar o MESMO resultado dessa exportação e da antiga (uma linha por procedimento). Rodar: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar.js");
const { ctx, avaliar } = carregar();

const base = {"Tipo de agendamento":"NOVO","Data da consulta":"07/12/2026","Hora da consulta":"13:30","Segundo olho":"Não sei","Motivo falta":"","Total de procedimentos":0,
  "Médico":"Dra. X","Clínica":"SP - CAMPINAS - CCO","Especialidade":"CATARATA","Campanha":"GOOGLE SEARCH","Unsubscribed":1};
const L = (o) => Object.assign({}, base, o);
const novo = [
  L({"Id paciente":1,"Status da consulta":"COMPARECEU","Procedimentos":"1: 26/01/2026 - CIRURGIA - AGENDOU | 2: 19/01/2027 - CIRURGIA - AGENDOU","Total de procedimentos":2}),
  L({"Id paciente":2,"Status da consulta":"NÃO COMPARECEU","Tipo de agendamento":"REAGENDAMENTO","Procedimentos":"","Hora da consulta":"10:30"}),
  L({"Id paciente":3,"Status da consulta":"COMPARECEU","Especialidade":"CONSULTA REFRATIVA","Campanha":"INDICAÇÃO","Procedimentos":"1: 07/12/2026 - ENCERROU - SEM INDICAÇÃO CIRÚRGICA","Total de procedimentos":1,"Hora da consulta":"14:15"}),
  L({"Id paciente":4,"Status da consulta":"AGUARDANDO RETORNO","Campanha":"","Hora da consulta":"13:00"}),
];
// formato antigo: a consulta do paciente 1 aparece uma vez por procedimento
const antigo = [novo[0], Object.assign({}, novo[0]), novo[1], novo[2], novo[3]];

function resumo(rows){
  ctx.__rows = rows;
  return JSON.parse(avaliar(`(function(){
    const lk = buildLookup(HEADER_ALIASES_COMPARECIMENTO);
    const d = dedupConsultas(__rows.map(r => canonicalizeRow(r, lk)));
    const a = aggregateClinicaEspecialidade(d.rows), t = aggregateTipoAgendamento(d.rows), c = aggregateCampanha(d.rows);
    return JSON.stringify({removidas:d.removidas, fmt:a.format, a:a.records.reduce((s,r)=>s+r.a,0), f:a.records.reduce((s,r)=>s+r.f,0), ag:a.records.reduce((s,r)=>s+r.ag,0),
      esp:a.records.map(r => r.e).sort(), tipos:[...t.byTipo.keys()].sort(), camp:[...c.map.entries()].sort(), outro:t.outro});
  })()`));
}

test("exportação nova (procedimentos mesclados): colunas reconhecidas e totais certos", () => {
  const r = resumo(novo);
  assert.equal(r.fmt, "raw");
  assert.equal(r.removidas, 0);
  assert.deepEqual([r.a, r.f, r.ag], [3, 1, 1]);                              // 2 compareceram + 1 faltou = 3 com desfecho; 1 aguardando
  assert.deepEqual(r.esp, ["CATARATA", "REFRATIVA"]);               // "Consulta refrativa" conta como Refrativa
  assert.deepEqual(r.tipos, ["NOVO", "REAGENDAMENTO"]);
  assert.deepEqual(r.camp, [["INDICAÇÃO", 1], ["GOOGLE SEARCH", 1]].sort());   // só quem compareceu entra em campanha
  assert.equal(r.outro, 0);
});

test("exportação antiga (uma linha por procedimento) dá o mesmo resultado, ignorando a repetição", () => {
  const n = resumo(novo), a = resumo(antigo);
  assert.equal(a.removidas, 1);
  assert.deepEqual(Object.assign({}, a, {removidas:0}), n);
});

test("dedup: consultas diferentes do mesmo paciente e linhas sem Id não são removidas", () => {
  const outraHora = L({"Id paciente":1,"Status da consulta":"COMPARECEU","Hora da consulta":"15:00"});
  assert.equal(resumo(novo.concat([outraHora])).removidas, 0);
  const semId = novo.map(r => { const c = Object.assign({}, r); delete c["Id paciente"]; return c; });
  assert.equal(resumo(semId.concat([semId[0]])).removidas, 0);
});
