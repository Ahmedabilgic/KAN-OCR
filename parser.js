(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KanOCRParser = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PRODUCT_TERMS = [
    "ERİTROSİT SÜSPANSİYONU", "ERITROSIT SUSPANSIYONU",
    "TROMBOSİT SÜSPANSİYONU", "TROMBOSIT SUSPANSIYONU",
    "TAZE DONMUŞ PLAZMA", "TAZE DONMUS PLAZMA",
    "KRIYOPRESIPITAT", "KRİYOPRESİPİTAT", "TAM KAN"
  ];

  function cleanLine(value) {
    return String(value || "").replace(/\s+/g, " ").replace(/[|]/g, "I").trim();
  }

  function findAfterLabel(text, labels) {
    const lines = String(text || "").split(/\r?\n/).map(cleanLine).filter(Boolean);
    const wanted = labels.map(x => x.toLocaleUpperCase("tr-TR"));
    for (let i = 0; i < lines.length; i++) {
      const upper = lines[i].toLocaleUpperCase("tr-TR");
      const label = wanted.find(x => upper.includes(x));
      if (!label) continue;
      const colon = lines[i].indexOf(":");
      let value = colon >= 0 ? lines[i].slice(colon + 1).trim() : lines[i].slice(label.length).replace(/^[-–]\s*/, "").trim();
      if (!value && lines[i + 1]) {
        const nextUpper = lines[i + 1].toLocaleUpperCase("tr-TR");
        const nextIsAnotherLabel = wanted.some(x => nextUpper.includes(x));
        if (!nextIsAnotherLabel) value = lines[i + 1];
      }
      if (value) return value;
    }
    return "";
  }

  function allMatches(text, regex, transform) {
    const out = [];
    const seen = new Set();
    let match;
    const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : regex.flags + "g");
    while ((match = re.exec(String(text || ""))) !== null) {
      const value = transform ? transform(match[0]) : match[0];
      if (value && !seen.has(value)) { seen.add(value); out.push(value); }
      if (match[0] === "") re.lastIndex++;
    }
    return out;
  }

  function normalizeUnit(value) {
    return String(value || "").toUpperCase().replace(/[\s-]/g, "");
  }

  function normalizeComponent(value) {
    return String(value || "").toUpperCase().replace(/[\s-]/g, "");
  }

  function formatDate(value) {
    const raw = String(value || "").trim().replace(/[\/-]/g, ".");
    const match = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!match) return "";
    const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return "";
    return String(day).padStart(2, "0") + "." + String(month).padStart(2, "0") + "." + year;
  }

  function dateAfterLabel(text, labels) {
    const lines = String(text || "").split(/\r?\n/).map(cleanLine);
    const wanted = labels.map(x => x.toLocaleUpperCase("tr-TR"));
    for (let i = 0; i < lines.length; i++) {
      const upper = lines[i].toLocaleUpperCase("tr-TR");
      if (wanted.some(label => upper.includes(label))) {
        const dates = lines[i].match(/\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b/g);
        if (dates && dates.length) return formatDate(dates[dates.length - 1]);
        if (lines[i + 1]) {
          const next = lines[i + 1].match(/\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b/);
          if (next) return formatDate(next[0]);
        }
      }
    }
    return "";
  }

  function findProduct(text) {
    const upper = String(text || "").toLocaleUpperCase("tr-TR");
    const line = String(text || "").split(/\r?\n/).map(cleanLine).find(x => /KAN\s*ÜRÜNÜ|KAN URUNU|ÜRÜN\s*ADI|URUN ADI/i.test(x));
    if (line) {
      const colon = line.indexOf(":");
      if (colon >= 0 && line.slice(colon + 1).trim()) return line.slice(colon + 1).trim();
    }
    const found = PRODUCT_TERMS.find(term => upper.includes(term));
    return found || "";
  }

  function findBloodGroup(text) {
    const source = String(text || "");
    const match = source.match(/\b(AB|A|B|0|O)\s*Rh\s*[\(\[]?\s*([+-])\s*[\)\]]?(?:\s*(Pozitif|Negatif))?/i);
    if (!match) return "";
    const group = match[1].toUpperCase() === "O" ? "0" : match[1].toUpperCase();
    const sign = match[2] === "+" ? "(+)" : "(-)";
    const suffix = match[3] ? " " + match[3].toLocaleLowerCase("tr-TR") : "";
    return group + " Rh " + sign + suffix;
  }

  function findHospitals(text) {
    const lines = String(text || "").split(/\r?\n/).map(cleanLine).filter(Boolean);
    const candidates = [];
    for (const line of lines) {
      if (/(HASTANES[Iİ]|HASTANE|TIP MERKEZ[Iİ]|ÜNİVERSİTES[Iİ]|UNIVERSITES[Iİ])/i.test(line)) {
        const cleaned = line.replace(/^[^A-ZÇĞİÖŞÜ0-9]+/i, "").trim();
        if (cleaned.length > 4 && !candidates.some(x => x.toLocaleUpperCase("tr-TR") === cleaned.toLocaleUpperCase("tr-TR"))) candidates.push(cleaned);
      }
    }
    return { topHospital: candidates[0] || "", bottomHospital: candidates[1] || "" };
  }

  function detectDirection(text) {
    const upper = String(text || "").toLocaleUpperCase("tr-TR");
    if (upper.includes("KAN GİRİŞ") || upper.includes("KAN GIRIS") || upper.includes("ALINAN KAN")) return "received";
    if (upper.includes("KAN ÇIKIŞ") || upper.includes("KAN CIKIS") || upper.includes("GÖNDERİLEN KAN")) return "sent";
    return "sent";
  }

  function matchHospitalLabel(requestingInstitution, topHospital, bottomHospital) {
    const normalize = value => cleanLine(value).toLocaleUpperCase("tr-TR").replace(/[^A-ZÇĞİÖŞÜ0-9]/g, "");
    const req = normalize(requestingInstitution);
    const top = normalize(topHospital);
    const bottom = normalize(bottomHospital);
    if (req.length < 8) return "";
    const topMatch = !!top && (req === top || (top.length >= 12 && req.length >= 12 && (req.includes(top) || top.includes(req))));
    const bottomMatch = !!bottom && (req === bottom || (bottom.length >= 12 && req.length >= 12 && (req.includes(bottom) || bottom.includes(req))));
    if (topMatch === bottomMatch) return "";
    return topMatch ? "1. hastane" : "2. hastane";
  }

  function parseDocument(text) {
    const source = String(text || "");
    const units = allMatches(source, /\bT00[\s-]*\d{10}\b/gi, normalizeUnit);
    const components = allMatches(source, /\bE[\s-]*\d{7}\b/gi, normalizeComponent);
    const product = findProduct(source);
    const bloodGroup = findBloodGroup(source);
    const expiryDate = dateAfterLabel(source, ["SKT", "SON KULLANMA TARİHİ", "SON KULLANMA TARIHI"]);
    const deliveryDate = dateAfterLabel(source, ["TESLİM TARİHİ", "TESLIM TARIHI", "TESLİM TARİH VE SAATİ"]);
    const requestingInstitution = findAfterLabel(source, ["Talepte Bulunan Kurum", "Talep Eden Kurum", "İsteyen Kurum"]);
    const requestDateTime = findAfterLabel(source, ["İstem Tarih ve Saati", "İstem Tarihi", "Talep Tarihi"]);
    const hospitals = findHospitals(source);
    const direction = detectDirection(source);
    const rowCount = Math.max(1, units.length, components.length);
    const rows = [];
    for (let i = 0; i < rowCount; i++) {
      const unitNo = units[i] || "";
      const componentNo = components[i] || "";
      rows.push({
        product,
        bloodGroup,
        unitNo,
        componentNo,
        expiryDate,
        deliveryDate,
        hospital: matchHospitalLabel(requestingInstitution, hospitals.topHospital, hospitals.bottomHospital)
      });
    }
    return {
      requestingInstitution,
      requestDateTime,
      topHospital: hospitals.topHospital,
      bottomHospital: hospitals.bottomHospital,
      direction,
      rows
    };
  }

  function isValidDate(value) {
    return !!formatDate(value);
  }

  function validateRecord(record) {
    const errors = [];
    if (!String(record.requestingInstitution || "").trim()) errors.push("Talepte bulunan kurum boş.");
    if (!String(record.product || "").trim()) errors.push("Kan ürünü boş.");
    if (!String(record.bloodGroup || "").trim()) errors.push("Kan grubu boş.");
    if (!/^T00\d{10}$/.test(normalizeUnit(record.unitNo))) errors.push("Ünite No biçimi geçersiz (T00 + 10 rakam bekleniyor).");
    if (!/^E\d{7}$/.test(normalizeComponent(record.componentNo))) errors.push("Bileşen kodu biçimi geçersiz (E + 7 rakam bekleniyor).");
    if (!isValidDate(record.expiryDate)) errors.push("SKT biçimi geçersiz (GG.AA.YYYY).");
    if (!isValidDate(record.deliveryDate)) errors.push("Teslim tarihi biçimi geçersiz (GG.AA.YYYY).");
    if (!["1. hastane", "2. hastane"].includes(record.hospital)) errors.push("Hastane etiketi seçilmedi (1. veya 2. hastane).");
    if (!record.verified) errors.push("Belgeyle karşılaştırma onayı verilmedi.");
    return errors;
  }

  return {
    parseDocument,
    validateRecord,
    formatDate,
    normalizeUnit,
    normalizeComponent,
    isValidDate
  };
});
