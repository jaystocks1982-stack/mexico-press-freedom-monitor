/**
 * Relevance classifier test suite — run with `npm test`.
 * Verifies that ONLY articles directly about Mexico pass, including that
 * global CPJ/RSF stories (Nigeria, Colombia, …) are rejected.
 */
import { assessRelevance } from "../src/lib/scraper/relevance";
import { detectState, detectIncidentType } from "../src/lib/scraper/tags";

interface Case {
  title: string;
  summary?: string;
  expect: boolean;
  note?: string;
}

const cases: Case[] = [
  // ── Must REJECT: global stories leaking in from CPJ / RSF ────────────────
  {
    title: "Nigeria remands FIJ founder Fisayo Soyombo as reporter Daniel Ojukwu remains detained",
    summary: "CPJ statement on press freedom in Nigeria.",
    expect: false,
    note: "Nigeria story from CPJ",
  },
  {
    title: "Colombia: Segundo ataque contra medios de comunicación en Cali; Caracol Radio affected",
    summary: "RSF condena ataques a la prensa en Colombia.",
    expect: false,
    note: "Colombia story from RSF",
  },
  {
    title: "Ukraine: journalist killed in drone strike in Kyiv",
    summary: "Reporter for Reuters among dead.",
    expect: false,
    note: "Ukraine story",
  },
  {
    title: "Gaza: five journalists killed in strike on media tent",
    summary: "CPJ calls for protection of journalists in Gaza.",
    expect: false,
    note: "Gaza story",
  },
  {
    title: "Venezuela: UNHCR reports detained journalists in Caracas",
    summary: "ACNUR statement on Venezuela.",
    expect: false,
    note: "Venezuela story from UNHCR feed",
  },
  {
    title: "USA: press freedom debate in Congress over shield law",
    summary: "New York Times coverage of the US Congress.",
    expect: false,
    note: "USA story from NYT feed",
  },
  {
    title: "AP: Nigeria arrests editor over corruption investigation",
    summary: "Associated Press report on Nigeria.",
    expect: false,
    note: "Nigeria story from AP feed",
  },
  {
    title: "The Guardian: Colombia journalist murdered in Cauca",
    summary: "Guardian coverage of Colombia.",
    expect: false,
    note: "Colombia story from Guardian feed",
  },
  {
    title: "RSF world index ranks Mexico among most dangerous for journalists",
    summary: "El informe también menciona a Colombia y Rusia.", // foreign names only in body, Mexico is the subject
    expect: true,
    note: "Mexico is the headline subject; foreign names in summary only",
  },
  {
    title: "IACHR / CIDH exige a México proteger a periodistas desplazados",
    summary: "La Comisión Interamericana se pronunció sobre México.",
    expect: true,
    note: "IACHR story explicitly about Mexico",
  },
  {
    title: "New York Times: Mexican reporters face spyware and surveillance",
    summary: "NYT investigation into Mexico.",
    expect: true,
    note: "NYT story explicitly about Mexico",
  },
  // ── Must REJECT: incidental mentions / noise ─────────────────────────────
  {
    title: "Según informaron periodistas en el lugar de los hechos, hubo un homicidio en Sinaloa",
    summary: "",
    expect: false,
    note: "incidental 'periodistas' mention",
  },
  {
    title: "El equipo de Chivas ganó el partido de la Liga MX en Guadalajara",
    summary: "",
    expect: false,
    note: "sports noise",
  },
  {
    title: "Actriz mexicana estrena película en festival de cine de Cannes",
    summary: "",
    expect: false,
    note: "entertainment noise (mentions Mexico but no press anchor)",
  },
  {
    title: "M-related rumour in the press about a celebrity couple",
    summary: "Entertainment gossip in the Mexican press.",
    expect: false,
    note: "gossip, no incident signal",
  },
  // ── Must ACCEPT: genuine Mexico press-freedom stories ────────────────────
  {
    title: "Asesinan a fotoperiodista en Chilpancingo, Guerrero",
    summary: "El periodista cubría temas de seguridad en Guerrero.",
    expect: true,
  },
  {
    title: "CPJ condena el asesinato de un periodista en México",
    summary: "La organización pidió justicia a las autoridades mexicanas.",
    expect: true,
    note: "CPJ story explicitly about Mexico",
  },
  {
    title: "Mexican journalist attacked while covering protest in Mexico City",
    summary: "Police used tear gas against reporters in CDMX.",
    expect: true,
  },
  {
    title: "Artículo 19 México documenta agresiones contra la prensa durante 2026",
    summary: "Informe anual sobre libertad de expresión.",
    expect: true,
  },
  {
    title: "FGR abre carpeta de investigación por amenazas a periodista en Sinaloa",
    summary: "La FEADLE atrae el caso.",
    expect: true,
    note: "Mexican institutions (FGR/FEADLE) as geo anchor",
  },
  {
    title: "Periodismo en Tamaulipas: aprender a guardar silencio",
    summary: "Autocensura entre reporteros de Ciudad Victoria.",
    expect: true,
  },
  {
    title: "Pegasus espió a periodistas mexicanos, revela investigación",
    summary: "",
    expect: true,
  },
  {
    title: "La libertad de prensa en México está en riesgo, alerta informe anual",
    summary: "",
    expect: true,
  },
  {
    title: "Acoso judicial contra periodista que investigaba corrupción en Sonora",
    summary: "",
    expect: true,
  },
  {
    title: "CPJ alerta sobre periodistas detenidos en Nigeria y México",
    summary: "El organismo reporta casos en ambos países.",
    expect: true,
    note: "mentions Mexico in headline → Mexico-relevant",
  },
  // ── Must ACCEPT: opinion columns & media-policy analysis about Mexico ─────
  {
    title: "Columna: La autocensura que corroe al periodismo mexicano",
    summary: "Editorial sobre la libertad de prensa en México.",
    expect: true,
    note: "opinion column on Mexican press freedom",
  },
  {
    title: "La publicidad oficial como mecanismo de control de los medios en México",
    summary: "Análisis del gasto en publicidad oficial y su impacto en la prensa mexicana.",
    expect: true,
    note: "policy analysis: official advertising",
  },
  {
    title: "Editorial: el acoso judicial contra periodistas en Veracruz no cesa",
    summary: "Columnista denuncia demandas contra reporteros mexicanos.",
    expect: true,
    note: "editorial on judicial harassment in Veracruz",
  },
  {
    title: "Why Mexico's press freedom ranking keeps falling",
    summary: "Analysis of censorship and media regulation in Mexico.",
    expect: true,
    note: "English policy analysis on Mexico",
  },
  // ── Must REJECT: opinion/policy pieces about OTHER countries ─────────────
  {
    title: "Columna: la autocensura en la prensa colombiana",
    summary: "Opinión sobre medios de comunicación en Colombia.",
    expect: false,
    note: "foreign opinion column (Colombia)",
  },
  {
    title: "Editorial: press freedom under threat in the United States",
    summary: "Column on censorship and media policy in the USA.",
    expect: false,
    note: "foreign opinion column (USA)",
  },
  {
    title: "La columna de opinión sobre la libertad de prensa en Venezuela",
    summary: "El columnista analiza la censura en Venezuela.",
    expect: false,
    note: "foreign opinion column (Venezuela)",
  },
  // ── Must REJECT: global CPJ watchdog headlines (DRC / Iraq / Somalia) ────
  {
    title: "DRC: Journalist Stanis Bujakera detained in Kinshasa",
    summary: "CPJ calls for his immediate release.",
    expect: false,
    note: "CPJ DRC/Kinshasa story",
  },
  {
    title: "Iraq: Kurdish journalist beaten in Erbil and Sulaymaniyah",
    summary: "CPJ condemns attacks on the press in Iraq.",
    expect: false,
    note: "CPJ Iraq/Erbil story",
  },
  {
    title: "Somalia: reporter killed in Mogadishu bombing",
    summary: "CPJ demands protection for journalists in Somalia.",
    expect: false,
    note: "CPJ Somalia/Mogadishu story",
  },
  // ── Must ACCEPT: CPJ Mexico stories via state/city anchors ───────────────
  {
    title: "CPJ alarmed by threats against journalist in Acapulco",
    summary: "The press freedom group demands protection measures.",
    expect: true,
    note: "CPJ Mexico — Acapulco",
  },
  {
    title: "Mexican journalist detained in Puebla; CPJ reacts",
    summary: "Committee to Protect Journalists statement.",
    expect: true,
    note: "CPJ Mexico — Puebla + Mexico keyword",
  },
  {
    title: "Asesinan a periodista en Oaxaca, alerta CPJ",
    summary: "El Comité para la Protección de los Periodistas condena el crimen.",
    expect: true,
    note: "CPJ México (ES) — Oaxaca",
  },
  {
    title: "Agresión a fotoperiodista en Culiacán, Sinaloa",
    summary: "Organizaciones de prensa exigen justicia.",
    expect: true,
    note: "Mexico — Sinaloa/Culiacán (no 'México' keyword)",
  },
];

let pass = 0;
let fail = 0;

// ── Must REJECT: cultural / book-fair profiles mentioning press freedom in passing ──
{
  const cultural = [
    {
      title: "FIL Guadalajara: entrevista con la caricaturista que retrata la política mexicana",
      summary: "La autora platica sobre su obra y menciona la libertad de expresión en México.",
      note: "FIL book-fair cartoonist interview — no incident",
    },
    {
      title: "Perfil: el ilustrador que documenta protestas en la Ciudad de México",
      summary: "Su trabajo aborda la libertad de expresión desde el arte.",
      note: "artist profile mentioning libertad de expresión",
    },
  ];
  for (const c of cultural) {
    const v = assessRelevance(c.title, c.summary);
    const ok = !v.relevant;
    if (ok) pass++; else fail++;
    console.log(ok ? "PASS" : "FAIL", "[reject]", c.note,
      ok ? "" : "→ relevant=" + v.relevant + " reasons=" + v.reasons.join(","));
  }
  // …but a book-fair story ABOUT censorship of a cartoonist must pass.
  const real = assessRelevance(
    "Censuran libro del caricaturista en la Feria del Libro de Guadalajara; autor denuncia veto",
    "Organizaciones de periodistas exigieron explicaciones en Jalisco."
  );
  const okReal = real.relevant;
  if (okReal) pass++; else fail++;
  console.log(okReal ? "PASS" : "FAIL", "[accept] book-fair censorship of a cartoonist IS press news",
    okReal ? "" : "→ reasons=" + real.reasons.join(","));
}

// ── Must REJECT: all five reported false positives ────────────────────────
{
  const fps: Array<{ title: string; summary: string; note: string; trusted?: boolean }> = [
    {
      title: "UIF pide a la FGR asegurar 87 inmuebles y 200 cuentas de la red de Taddei",
      summary: "La Secretaría de Hacienda y Crédito Público pidió a la Fiscalía General de la República asegurar los bienes y las cuentas bancarias de los implicados en la presunta red de corrupción de Guadalupe Taddei Zavala, además de promover demandas de extinción de dominio para que esos recursos pasen a ser propiedad del Estado. Por Redacción",
      note: "FP5: UIF/FGR corruption story, no press subject",
      trusted: true,
    },
    {
      title: "UIF pide a la FGR asegurar 87 inmuebles y 200 cuentas de la red de Taddei",
      summary: "La SHCP pidió asegurar los bienes de la red de corrupción; el juez resolvió sin que medie censura sobre los bienes. Redacción El Financiero",
      note: "FP5b: legal 'censura' phrase must NOT count without a press actor",
      trusted: true,
    },
    {
      title: "Instalan C4 en la carretera Durango-Mazatlán-Culiacán; proyecto abarca 250 km de videovigilancia y detectores de matrículas",
      summary: "El sistema de videovigilancia fue presentado por autoridades de Durango y Sinaloa. Por Redacción",
      note: "FP1: highway C4 cameras are not press surveillance",
    },
    {
      title: "Controversia en La Habana por sobrevuelo de avioneta que lanzó misteriosos panfletos",
      summary: "Autoridades cubanas investigan el incidente ocurrido en la capital. Foto: Cortesía",
      note: "FP2: foreign story (Havana)",
    },
    {
      title: "¿Valió la pena el plantón de PRI y PAN en INE? Marcha del domingo será prueba de fuego: Análisis",
      summary: "Opinión sobre la protesta de partidos en el instituto electoral. Redacción El Universal",
      note: "FP3: politics opinion, byline only",
    },
    {
      title: "¿Cómo fue el secuestro de Zudikey Rodríguez cuando competía por Valle de Bravo en 2021?",
      summary: "El caso de la excandidata revive dudas sobre la seguridad en el Estado de México. Con información de la Fiscalía",
      note: "FP4: politician kidnapping story, no press subject",
      trusted: true,
    },
  ];
  for (const c of fps) {
    const v = assessRelevance(c.title, c.summary, { mexicoTrusted: c.trusted });
    const ok = !v.relevant;
    if (ok) pass++; else fail++;
    console.log(ok ? "PASS" : "FAIL", "[reject]", c.note,
      ok ? "" : `→ relevant=${v.relevant} reasons=${v.reasons.join(",")}`);
  }
}

// ── Genuine press-freedom stories across EVERY category (no false negatives) ──
{
  const genuine: Array<{ title: string; summary: string; incident: string; note: string }> = [
    { title: "Asesinan a fotoperiodista en Chilpancingo, Guerrero", summary: "El periodista cubría temas de seguridad.", incident: "killing", note: "KILLING" },
    { title: "Mataron a un periodista en Tijuana; CPJ exige justicia", summary: "El reportero investigaba corrupción.", incident: "killing", note: "KILLING (CPJ)" },
    { title: "Agreden a reportera durante cobertura de protesta en Culiacán", summary: "La comunicadora recibió golpes.", incident: "violence_attack", note: "ATTACK / VIOLENCE" },
    { title: "Secuestran a periodista en Veracruz y exigen rescate", summary: "La familia recibió llamadas de los plagiarios.", incident: "violence_attack", note: "KIDNAPPING → ATTACK / VIOLENCE" },
    { title: "Desaparece fotoperiodista en Tamaulipas desde el martes", summary: "Su familia interpuso la denuncia.", incident: "violence_attack", note: "DISAPPEARANCE → ATTACK / VIOLENCE" },
    { title: "Demandan por daño moral a periodista de El Universal en CDMX", summary: "Artículo 19 calificó la querella como acoso judicial.", incident: "judicial_harassment", note: "JUDICIAL HARASSMENT" },
    { title: "Orden de aprehensión contra reportero que investigó al alcalde de Puebla", summary: "", incident: "judicial_harassment", note: "JUDICIAL HARASSMENT (arrest warrant)" },
    { title: "Pegasus espió a periodistas mexicanos, revela investigación", summary: "", incident: "censorship_surveillance", note: "CENSORSHIP / SURVEILLANCE (Pegasus)" },
    { title: "Censuran programa de radio; periodistas protestan en Guadalajara", summary: "La suspensión fue un bloqueo informativo.", incident: "censorship_surveillance", note: "CENSORSHIP (paired with actor)" },
    { title: "La libertad de prensa en México está en riesgo, alerta informe anual", summary: "", incident: "general", note: "GENERAL press-freedom report" },
  ];
  for (const c of genuine) {
    const v = assessRelevance(c.title, c.summary);
    const inc = detectIncidentType(`${c.title} ${c.summary}`);
    const ok = v.relevant && inc === c.incident;
    if (ok) pass++; else fail++;
    console.log(ok ? "PASS" : "FAIL", `[accept:${c.note}]`,
      ok ? "" : `→ relevant=${v.relevant} reasons=${v.reasons.join(",")} incident=${inc} (want ${c.incident})`);
  }
}

// ── Must REJECT: the four reported false positives (strict two-gate rule) ──
{
  const fps: Array<{ title: string; summary: string; note: string; trusted?: boolean }> = [
    {
      title: "Instalan C4 en la carretera Durango-Mazatlán-Culiacán; proyecto abarca 250 km de videovigilancia y detectores de matrículas",
      summary: "El sistema de videovigilancia fue presentado por autoridades de Durango y Sinaloa. Por Redacción",
      note: "FP1: C4/videovigilancia is surveillance hardware, not press freedom",
    },
    {
      title: "Controversia en La Habana por sobrevuelo de avioneta que lanzó misteriosos panfletos",
      summary: "Autoridades cubanas investigan el incidente ocurrido en la capital. Foto: Cortesía",
      note: "FP2: purely foreign story (Havana, Cuba)",
    },
    {
      title: "¿Valió la pena el plantón de PRI y PAN en INE? Marcha del domingo será prueba de fuego: Análisis",
      summary: "Opinión sobre la protesta de partidos en el instituto electoral. Redacción El Universal",
      note: "FP3: politics opinion; 'Redacción' byline must not satisfy Gate 1",
    },
    {
      title: "¿Cómo fue el secuestro de Zudikey Rodríguez cuando competía por Valle de Bravo en 2021?",
      summary: "El caso de la excandidata revive dudas sobre la seguridad en el Estado de México. Con información de la Fiscalía",
      note: "FP4: crime story about a politician, no press/journalism subject",
      trusted: true, // even a trusted .mx source must not pass Gate 1
    },
  ];
  for (const c of fps) {
    const v = assessRelevance(c.title, c.summary, { mexicoTrusted: c.trusted });
    const ok = !v.relevant;
    if (ok) pass++; else fail++;
    console.log(ok ? "PASS" : "FAIL", "[reject]", c.note,
      ok ? "" : `→ got relevant=${v.relevant} reasons=${v.reasons.join(",")}`);
  }
}

// ── Must ACCEPT: genuine press-freedom stories under the strict gate ──────
{
  const accept: Array<{ title: string; summary: string; note: string }> = [
    {
      title: "Demandan por daño moral a periodista de El Universal tras publicar investigación en CDMX",
      summary: "La querella contra el reportero fue calificada como acoso judicial por Artículo 19.",
      note: "judicial harassment of a journalist in CDMX",
    },
    {
      title: "Censuran programa de radio de Aristegui Noticias; periodistas y conductores protestan en Guadalajara",
      summary: "La suspensión de transmisiones fue denunciada como un ataque a la libertad de prensa.",
      note: "broadcast censorship in Jalisco",
    },
    {
      title: "Reporteros Sin Fronteras exige a México investigar el espionaje con Pegasus a la prensa",
      summary: "RSF documentó nuevos casos de vigilancia contra periodistas mexicanos.",
      note: "RSF/Pegasus against Mexican press",
    },
  ];
  for (const c of accept) {
    const v = assessRelevance(c.title, c.summary);
    const ok = v.relevant;
    if (ok) pass++; else fail++;
    console.log(ok ? "PASS" : "FAIL", "[accept]", c.note,
      ok ? "" : `→ got relevant=${v.relevant} reasons=${v.reasons.join(",")}`);
  }
}

// ── Byline boilerplate must never satisfy Gate 1 ───────────────────────────
{
  const v = assessRelevance(
    "Balacera en restaurante de Polanco deja tres heridos",
    "México, a 12 de marzo. Por Redacción | Foto: Cuartoscuro"
  );
  const ok = !v.relevant;
  if (ok) pass++; else fail++;
  console.log(ok ? "PASS" : "FAIL", "[reject] crime story whose only 'redacción' is the byline",
    ok ? "" : `→ relevant=${v.relevant} reasons=${v.reasons.join(",")}`);
}

for (const c of cases) {
  const v = assessRelevance(c.title, c.summary ?? "");
  const ok = v.relevant === c.expect;
  if (ok) pass++;
  else fail++;
  console.log(
    ok ? "PASS" : "FAIL",
    `[${c.expect ? "accept" : "reject"}]`,
    c.note ?? c.title.slice(0, 60),
    ok ? "" : `→ got relevant=${v.relevant} reasons=${v.reasons.join(",")}`
  );
}



// ── mexicoTrusted option (Mexican .mx source / GDELT sourcecountry:MX) ─────
{
  // Local story with no geographic term at all — only a trusted Mexican
  // source can satisfy the Mexico anchor.
  const local = assessRelevance(
    "Agreden a reportera que cubría una protesta",
    "La comunicadora resultó con lesiones leves.",
    { mexicoTrusted: true }
  );
  console.log(local.relevant ? "PASS" : "FAIL", "[accept] trusted .mx local story (no geo term)");
  if (local.relevant) pass++;
  else fail++;
  // Same headline from an untrusted source must still be rejected (no Mexico anchor).
  const untrusted = assessRelevance("Agreden a reportera que cubría una protesta", "La comunicadora resultó con lesiones leves.");
  console.log(!untrusted.relevant ? "PASS" : "FAIL", "[reject] same headline without trusted source");
  if (!untrusted.relevant) pass++;
  else fail++;
  // Foreign-anchored headline is rejected even from a trusted Mexican source.
  const foreign = assessRelevance(
    "Asesinan a periodista en Lagos, Nigeria",
    "CPJ condena el ataque.",
    { mexicoTrusted: true }
  );
  console.log(!foreign.relevant ? "PASS" : "FAIL", "[reject] foreign headline even when mexicoTrusted");
  if (!foreign.relevant) pass++;
  else fail++;
}

// tag sanity on a known Mexico story
const t = "Asesinan a fotoperiodista en Chilpancingo, Guerrero";
console.log("state:", detectState(t), "incident:", detectIncidentType(t));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
