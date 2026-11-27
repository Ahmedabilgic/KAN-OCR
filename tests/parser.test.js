const assert = require("assert");
const parser = require("../parser.js");

const sample = `
KAN ÇIKIŞ TESLİM VE ONAY FORMU
MARDİN EĞİTİM VE ARAŞTIRMA HASTANESİ
ÖZEL MARDİN PARK HASTANESİ
Talepte Bulunan Kurum: ÖZEL MARDİN PARK HASTANESİ
İstem Tarih ve Saati: 26.11.2026
Kan ürünü: Eritrosit Süspansiyonu
Kan Grubu: B Rh (-) Negatif
ISBT No: T004526174559
Bileşen No: E7803000
SKT: 04.09.2026
Teslim Tarihi: 01.09.2026
`;

const parsed = parser.parseDocument(sample);
assert.strictEqual(parsed.direction, "sent");
assert.strictEqual(parsed.requestingInstitution, "ÖZEL MARDİN PARK HASTANESİ");
assert.strictEqual(parsed.topHospital, "MARDİN EĞİTİM VE ARAŞTIRMA HASTANESİ");
assert.strictEqual(parsed.bottomHospital, "ÖZEL MARDİN PARK HASTANESİ");
assert.strictEqual(parsed.rows[0].hospital, "2. hastane");
assert.strictEqual(parsed.rows[0].product, "Eritrosit Süspansiyonu");
assert.strictEqual(parsed.rows[0].bloodGroup, "B Rh (-) negatif");
assert.strictEqual(parsed.rows[0].unitNo, "T004526174559");
assert.strictEqual(parsed.rows[0].componentNo, "E7803000");
assert.strictEqual(parsed.rows[0].expiryDate, "04.09.2026");
assert.strictEqual(parsed.rows[0].deliveryDate, "01.09.2026");
assert.strictEqual(parser.isValidDate("29.02.2024"), true);
assert.strictEqual(parser.isValidDate("29.02.2025"), false);
assert.strictEqual(parser.normalizeUnit("T00 4526174559"), "T004526174559");

const validRecord = {
  requestingInstitution: "Kurum", product: "Eritrosit Süspansiyonu",
  bloodGroup: "B Rh (-)", unitNo: "T004526174559", componentNo: "E7803000",
  expiryDate: "04.09.2026", deliveryDate: "01.09.2026",
  hospital: "1. hastane", verified: true
};
assert.deepStrictEqual(parser.validateRecord(validRecord), []);
assert(parser.validateRecord({...validRecord, verified:false}).some(x => x.includes("onayı")));
assert(parser.validateRecord({...validRecord, unitNo:"T00123"}).some(x => x.includes("Ünite No")));

const multi = parser.parseDocument(sample + "\nISBT No: T001234567890\nBileşen No: E1234567");
assert.strictEqual(multi.rows.length, 2);
assert.strictEqual(multi.rows[1].unitNo, "T001234567890");

console.log("Parser tests passed.");
