(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const fileInput = $("fileInput");
  const dropzone = $("dropzone");
  const runOcrBtn = $("runOcrBtn");
  const fileQueue = $("fileQueue");
  const progressWrap = $("progressWrap");
  const progressText = $("progressText");
  const progressPercent = $("progressPercent");
  const progressBar = $("progressBar");
  const systemMessage = $("systemMessage");
  const recordList = $("recordList");
  const emptyState = $("emptyState");
  const exportBtn = $("exportBtn");
  const templateBtn = $("templateBtn");
  const reportMonth = $("reportMonth");

  let pendingFiles = [];
  let records = [];
  let worker = null;
  let isProcessing = false;

  const now = new Date();
  reportMonth.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  function makeId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "r" + Date.now() + Math.random().toString(16).slice(2);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function setMessage(message, type = "") {
    systemMessage.textContent = message;
    systemMessage.className = "system-message" + (type ? " " + type : "");
  }

  function updateQueue() {
    if (!pendingFiles.length) {
      fileQueue.textContent = "Henüz dosya seçilmedi.";
      runOcrBtn.disabled = true;
      return;
    }
    fileQueue.textContent = `${pendingFiles.length} dosya seçildi: ` + pendingFiles.map(f => f.name).join(" · ");
    runOcrBtn.disabled = isProcessing;
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []).filter(file =>
      file.type.startsWith("image/") || file.type === "application/pdf" || /\.pdf$/i.test(file.name)
    );
    if (!incoming.length) {
      setMessage("Yalnızca JPG, PNG, WEBP veya PDF dosyaları ekleyebilirsiniz.", "error");
      return;
    }
    pendingFiles = pendingFiles.concat(incoming);
    updateQueue();
    setMessage(`${incoming.length} dosya kuyruğa eklendi.`);
  }

  fileInput.addEventListener("change", event => {
    addFiles(event.target.files);
    fileInput.value = "";
  });

  ["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.add("dragover");
  }));
  ["dragleave", "drop"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.remove("dragover");
  }));
  dropzone.addEventListener("drop", event => addFiles(event.dataTransfer.files));

  function setProgress(value, label) {
    const safe = Math.max(0, Math.min(100, Math.round(value)));
    progressWrap.hidden = false;
    progressText.textContent = label;
    progressPercent.textContent = safe + "%";
    progressBar.style.width = safe + "%";
  }

  async function getWorker() {
    if (worker) return worker;
    if (!window.Tesseract) throw new Error("OCR motoru yüklenemedi. İnternet bağlantısını ve CDN erişimini kontrol edin.");
    worker = await Tesseract.createWorker("tur+eng", 1, {
      logger: message => {
        if (message.status === "recognizing text" && isProcessing) {
          const percent = Math.round((message.progress || 0) * 100);
          setProgress(percent, "Belge metni okunuyor…");
        }
      },
      workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
      langPath: "https://tessdata.projectnaptha.com/4.0.0",
      gzip: true
    });
    await worker.setParameters({
      preserve_interword_spaces: "1",
      tessedit_pageseg_mode: "6"
    });
    return worker;
  }

  async function imageFileToCanvas(file) {
    const bitmap = await createImageBitmap(file);
    const maxSide = 2600;
    const scale = Math.min(2.2, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    return canvas;
  }

  async function pdfFileToCanvases(file) {
    if (!window.pdfjsLib) throw new Error("PDF okuyucu yüklenemedi. İnternet bağlantısını kontrol edin.");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const canvases = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      canvases.push({ canvas, pageNumber });
    }
    return canvases;
  }

  function enhanceCanvas(source) {
    const canvas = document.createElement("canvas");
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const gray = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      const contrast = Math.max(0, Math.min(255, (gray - 128) * 1.18 + 128));
      pixels[i] = pixels[i + 1] = pixels[i + 2] = contrast;
    }
    context.putImageData(image, 0, 0);
    return canvas;
  }

  function createRecord(parsed, row, fileName, pageNumber, confidence, rawText) {
    return {
      id: makeId(),
      fileName,
      pageNumber,
      confidence: Number.isFinite(confidence) ? Math.round(confidence) : 0,
      rawText,
      direction: parsed.direction || "sent",
      requestingInstitution: parsed.requestingInstitution || "",
      requestDateTime: parsed.requestDateTime || "",
      topHospital: parsed.topHospital || "",
      bottomHospital: parsed.bottomHospital || "",
      product: row.product || "",
      bloodGroup: row.bloodGroup || "",
      unitNo: row.unitNo || "",
      componentNo: row.componentNo || "",
      expiryDate: row.expiryDate || "",
      deliveryDate: row.deliveryDate || "",
      hospital: row.hospital || "",
      verified: false
    };
  }

  async function runOCR() {
    if (!pendingFiles.length || isProcessing) return;
    isProcessing = true;
    runOcrBtn.disabled = true;
    $("addRowBtn").disabled = true;
    $("clearBtn").disabled = true;
    setMessage("OCR motoru hazırlanıyor. İlk kullanımda dil dosyalarının indirilmesi biraz sürebilir.");
    try {
      const ocrWorker = await getWorker();
      const files = pendingFiles.slice();
      let processedPages = 0;
      let estimatedTotal = files.length;
      const failedFiles = [];
      for (const file of files) {
        const recordStartIndex = records.length;
        try {
          let pages;
          if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
            pages = await pdfFileToCanvases(file);
          } else {
            pages = [{ canvas: await imageFileToCanvas(file), pageNumber: 1 }];
          }
          estimatedTotal += Math.max(0, pages.length - 1);
          for (const page of pages) {
            processedPages++;
            setProgress((processedPages - 1) / estimatedTotal * 100, `${file.name} · Sayfa ${page.pageNumber} okunuyor…`);
            const enhanced = enhanceCanvas(page.canvas);
            const result = await ocrWorker.recognize(enhanced);
            const rawText = result?.data?.text || "";
            const parsed = KanOCRParser.parseDocument(rawText);
            for (const row of parsed.rows) {
              records.push(createRecord(parsed, row, file.name, page.pageNumber, result?.data?.confidence || 0, rawText));
            }
            setProgress(processedPages / estimatedTotal * 100, `${file.name} · Sayfa ${page.pageNumber} tamamlandı.`);
            renderRecords();
          }
        } catch (fileError) {
          console.error(file.name, fileError);
          records.splice(recordStartIndex);
          failedFiles.push(file);
        }
      }
      pendingFiles = failedFiles;
      updateQueue();
      setProgress(failedFiles.length ? 100 : 100, failedFiles.length ? "Bazı dosyalar işlenemedi." : "OCR işlemi tamamlandı.");
      if (failedFiles.length) {
        setMessage(`${files.length - failedFiles.length} dosya işlendi. Şu dosyalar hata verdi: ${failedFiles.map(f => f.name).join(", ")}. Bunları tekrar deneyebilirsiniz.`, "error");
      } else {
        setMessage("OCR tamamlandı. Sarı/kırmızı alanları kaynak belgeyle karşılaştırıp düzeltin; ardından her kayıt için onay kutusunu işaretleyin.", "success");
      }
    } catch (error) {
      console.error(error);
      setMessage(error.message || "OCR motoru başlatılamadı. İnternet bağlantısını kontrol edin.", "error");
    } finally {
      isProcessing = false;
      runOcrBtn.disabled = pendingFiles.length === 0;
      $("addRowBtn").disabled = false;
      $("clearBtn").disabled = records.length === 0;
      updateSummary();
    }
  }

  function newBlankRecord() {
    return {
      id: makeId(), fileName: "Manuel kayıt", pageNumber: 1, confidence: 0, rawText: "",
      direction: "sent", requestingInstitution: "", requestDateTime: "",
      topHospital: "", bottomHospital: "", product: "", bloodGroup: "",
      unitNo: "", componentNo: "", expiryDate: "", deliveryDate: "",
      hospital: "", verified: false
    };
  }

  function validate(record) {
    return KanOCRParser.validateRecord(record);
  }

  function recordMarkup(record) {
    const errors = validate(record);
    const valid = errors.length === 0;
    const value = (key) => escapeHtml(record[key] || "");
    const selected = (key, expected) => record[key] === expected ? " selected" : "";
    const checked = record.verified ? " checked" : "";
    const status = valid ? "Kontrol tamam" : `${errors.length} kontrol gerekli`;
    const field = (key, label, placeholder = "") => `
      <div class="field">
        <label for="${record.id}-${key}">${label}</label>
        <input id="${record.id}-${key}" data-field="${key}" value="${value(key)}" placeholder="${placeholder}" autocomplete="off">
      </div>`;
    return `
      <article class="record-card ${valid ? "valid" : "invalid"}" data-id="${record.id}">
        <div class="record-head">
          <div class="record-file">
            <strong>${value("fileName")}</strong>
            <span>Sayfa ${record.pageNumber} · OCR güveni: %${record.confidence}</span>
          </div>
          <span class="status-chip">${status}</span>
          <button class="remove-btn" type="button" data-action="remove" title="Kaydı sil" aria-label="Kaydı sil">×</button>
        </div>
        <div class="record-body">
          <div class="field-grid">
            <div class="field">
              <label>İşlem yönü</label>
              <select data-field="direction">
                <option value="sent"${selected("direction","sent")}>Gönderilen kan ürünleri</option>
                <option value="received"${selected("direction","received")}>Alınan kan ürünleri</option>
              </select>
            </div>
            <div class="field">
              <label>Hastane etiketi</label>
              <select data-field="hospital">
                <option value="">Seçin…</option>
                <option value="1. hastane"${selected("hospital","1. hastane")}>1. hastane (üstteki)</option>
                <option value="2. hastane"${selected("hospital","2. hastane")}>2. hastane (alttaki)</option>
              </select>
            </div>
            ${field("product", "Kan ürünü", "Örn. Eritrosit Süspansiyonu")}
            ${field("bloodGroup", "Kan grubu", "Örn. B Rh (-) Negatif")}
            ${field("unitNo", "ISBT / Ünite No", "T00 + 10 rakam")}
            ${field("componentNo", "Bileşen No / Kod", "E + 7 rakam")}
            ${field("expiryDate", "SKT", "GG.AA.YYYY")}
            ${field("deliveryDate", "Teslim tarihi", "GG.AA.YYYY")}
            ${field("requestingInstitution", "Talepte bulunan kurum")}
          </div>
          <div class="mapping-grid">
            ${field("topHospital", "Üstteki hastane adı · 1. hastane")}
            ${field("bottomHospital", "Alttaki hastane adı · 2. hastane")}
            <div class="field">
              <label>İstem tarih ve saati</label>
              <input value="${value("requestDateTime")}" data-field="requestDateTime" placeholder="Belgedeki tarih / saat">
            </div>
          </div>
          <label class="verification">
            <input type="checkbox" data-field="verified"${checked}>
            <span>Belgeyle karşılaştırdım; bu kayıttaki tüm alanları onaylıyorum.</span>
          </label>
          <ul class="validation-list">${errors.length ? errors.map(error => `<li>${escapeHtml(error)}</li>`).join("") : '<li class="ok">Tüm zorunlu kontroller tamamlandı.</li>'}</ul>
          ${record.rawText ? `<details><summary>Ham OCR metnini göster</summary><pre>${escapeHtml(record.rawText)}</pre></details>` : ""}
        </div>
      </article>`;
  }

  function renderRecords() {
    emptyState.hidden = records.length > 0;
    recordList.innerHTML = records.map(recordMarkup).join("");
    $("clearBtn").disabled = records.length === 0;
    updateSummary();
  }

  function updateSummary() {
    const valid = records.filter(record => validate(record).length === 0).length;
    $("totalCount").textContent = records.length;
    $("validCount").textContent = valid;
    $("pendingCount").textContent = records.length - valid;
    exportBtn.disabled = records.length === 0 || valid !== records.length;
    $("exportHint").textContent = records.length === 0
      ? "Önce belge ekleyin veya manuel satır oluşturun."
      : (valid === records.length
        ? "Tüm kayıtlar doğrulandı. Excel dosyasını indirebilirsiniz."
        : `${records.length - valid} kayıt için eksik alan, biçim hatası veya belge onayı bulunuyor. Excel aktarımı kilitli.`);
  }

  function matchHospital(record) {
    const normalize = value => String(value || "").trim().toLocaleUpperCase("tr-TR").replace(/[^A-ZÇĞİÖŞÜ0-9]/g, "");
    const req = normalize(record.requestingInstitution);
    const top = normalize(record.topHospital);
    const bottom = normalize(record.bottomHospital);
    if (req.length < 8) return;
    const topMatch = !!top && (req === top || (top.length >= 12 && req.length >= 12 && (req.includes(top) || top.includes(req))));
    const bottomMatch = !!bottom && (req === bottom || (bottom.length >= 12 && req.length >= 12 && (req.includes(bottom) || bottom.includes(req))));
    if (topMatch === bottomMatch) return;
    record.hospital = topMatch ? "1. hastane" : "2. hastane";
  }

  recordList.addEventListener("input", event => {
    const control = event.target.closest("[data-field]");
    if (!control) return;
    const card = control.closest("[data-id]");
    const record = records.find(item => item.id === card?.dataset.id);
    if (!record) return;
    const key = control.dataset.field;
    record[key] = control.type === "checkbox" ? control.checked : control.value;
    if (key !== "verified") {
      record.verified = false;
      const verificationBox = card.querySelector('[data-field="verified"]');
      if (verificationBox) verificationBox.checked = false;
    }
    if (["requestingInstitution", "topHospital", "bottomHospital"].includes(key)) {
      matchHospital(record);
      const hospitalSelect = card.querySelector('[data-field="hospital"]');
      if (hospitalSelect) hospitalSelect.value = record.hospital;
    }
    const errors = validate(record);
    const valid = errors.length === 0;
    card.classList.toggle("valid", valid);
    card.classList.toggle("invalid", !valid);
    const chip = card.querySelector(".status-chip");
    chip.textContent = valid ? "Kontrol tamam" : `${errors.length} kontrol gerekli`;
    const list = card.querySelector(".validation-list");
    list.innerHTML = errors.length ? errors.map(error => `<li>${escapeHtml(error)}</li>`).join("") : '<li class="ok">Tüm zorunlu kontroller tamamlandı.</li>';
    updateSummary();
  });

  recordList.addEventListener("change", event => {
    const control = event.target.closest("[data-field]");
    if (!control) return;
    const card = control.closest("[data-id]");
    const record = records.find(item => item.id === card?.dataset.id);
    if (!record) return;
    const key = control.dataset.field;
    record[key] = control.type === "checkbox" ? control.checked : control.value;
    if (key !== "verified") {
      record.verified = false;
      const verificationBox = card.querySelector('[data-field="verified"]');
      if (verificationBox) verificationBox.checked = false;
    }
    const errors = validate(record);
    const valid = errors.length === 0;
    card.classList.toggle("valid", valid);
    card.classList.toggle("invalid", !valid);
    card.querySelector(".status-chip").textContent = valid ? "Kontrol tamam" : `${errors.length} kontrol gerekli`;
    card.querySelector(".validation-list").innerHTML = errors.length ? errors.map(error => `<li>${escapeHtml(error)}</li>`).join("") : '<li class="ok">Tüm zorunlu kontroller tamamlandı.</li>';
    updateSummary();
  });

  recordList.addEventListener("click", event => {
    const button = event.target.closest('[data-action="remove"]');
    if (!button) return;
    const id = button.closest("[data-id]").dataset.id;
    records = records.filter(record => record.id !== id);
    renderRecords();
  });

  $("addRowBtn").addEventListener("click", () => {
    records.push(newBlankRecord());
    renderRecords();
    recordList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  $("clearBtn").addEventListener("click", () => {
    if (!window.confirm("Tüm kayıtlar ve OCR metinleri bu sayfadan silinsin mi?")) return;
    records = [];
    pendingFiles = [];
    updateQueue();
    renderRecords();
    setMessage("Kayıtlar temizlendi.");
  });

  runOcrBtn.addEventListener("click", runOCR);

  function monthTitle(value) {
    const [yearText, monthText] = String(value || "").split("-");
    const year = Number(yearText), month = Number(monthText);
    const names = ["", "OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
    if (!year || !names[month]) return "AY/YIL";
    return `${names[month]} ${year}`;
  }

  function applyCellStyle(cell, options = {}) {
    cell.font = options.font || { name: "Arial", size: 9 };
    cell.alignment = options.alignment || { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF808080" } },
      left: { style: "thin", color: { argb: "FF808080" } },
      bottom: { style: "thin", color: { argb: "FF808080" } },
      right: { style: "thin", color: { argb: "FF808080" } }
    };
    if (options.fill) cell.fill = options.fill;
  }

  async function buildWorkbook(dataRecords, allowEmpty) {
    if (!window.ExcelJS) throw new Error("Excel oluşturucu yüklenemedi. İnternet bağlantısını kontrol edin.");
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Kan Ürünü OCR";
    workbook.subject = "Transfüzyon Merkezi kan ürünü takip tablosu";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Kan Ürünleri", {
      views: [{ state: "frozen", ySplit: 8 }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      pageMargins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.15, footer: 0.15 }
    });
    const widths = [5, 25, 18, 20, 16, 14, 16, 23, 5, 25, 18, 20, 16, 14, 16, 23];
    sheet.columns = widths.map((width, index) => ({ key: "c" + (index + 1), width }));
    sheet.mergeCells("A1:P1");
    sheet.mergeCells("A2:P2");
    sheet.mergeCells("A3:P3");
    sheet.getCell("A1").value = "MARDİN EĞİTİM VE ARAŞTIRMA HASTANESİ";
    sheet.getCell("A2").value = "TRANSFÜZYON MERKEZİ";
    sheet.getCell("A3").value = `${monthTitle(reportMonth.value)} DIŞ KURUMA ÇIKILAN KANLAR`;
    [1, 2, 3].forEach(rowNo => {
      const cell = sheet.getCell(rowNo, 1);
      cell.font = { name: "Arial", size: rowNo === 1 ? 12 : 11, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      sheet.getRow(rowNo).height = 22;
    });
    sheet.mergeCells("A7:H7");
    sheet.mergeCells("I7:P7");
    sheet.getCell("A7").value = "Gönderilen Kan ürünleri";
    sheet.getCell("I7").value = "Alınan Kan ürünleri";
    ["A7", "I7"].forEach(address => {
      const cell = sheet.getCell(address);
      cell.font = { name: "Arial", size: 11, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      applyCellStyle(cell, { font: cell.font, alignment: cell.alignment, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF0F8" } } });
    });
    const headers = ["", "Ürün", "Kan Grubu", "ISBT No", "Bileşen No", "SKT", "Teslim Tarihi", "Hastane",
                    "", "Ürün", "Kan Grubu", "ISBT No", "Bileşen No", "SKT", "Teslim Tarihi", "Hastane"];
    headers.forEach((header, index) => {
      const cell = sheet.getRow(8).getCell(index + 1);
      cell.value = header;
      applyCellStyle(cell, {
        font: { name: "Arial", size: 9, bold: true },
        alignment: { horizontal: "center", vertical: "middle", wrapText: true },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F4F7" } }
      });
    });
    sheet.getRow(8).height = 28;

    const sent = dataRecords.filter(r => r.direction === "sent");
    const received = dataRecords.filter(r => r.direction === "received");
    const count = allowEmpty ? 12 : Math.max(12, sent.length, received.length);
    for (let i = 0; i < count; i++) {
      const rowNumber = 9 + i;
      const row = sheet.getRow(rowNumber);
      const left = sent[i];
      const right = received[i];
      const values = [
        i + 1, left?.product || "", left?.bloodGroup || "", left?.unitNo || "", left?.componentNo || "", left?.expiryDate || "", left?.deliveryDate || "", left?.hospital || "",
        i + 1, right?.product || "", right?.bloodGroup || "", right?.unitNo || "", right?.componentNo || "", right?.expiryDate || "", right?.deliveryDate || "", right?.hospital || ""
      ];
      values.forEach((value, index) => {
        const cell = row.getCell(index + 1);
        cell.value = value;
        applyCellStyle(cell, {
          font: { name: "Arial", size: 9 },
          alignment: { horizontal: index === 1 || index === 9 ? "left" : "center", vertical: "middle", wrapText: true }
        });
      });
      row.height = 22;
    }
    sheet.printArea = `A1:P${8 + count}`;
    sheet.headerFooter.oddFooter = "&C&\"Arial,Regular\"Sayfa &P / &N";

    if (!allowEmpty) {
      const audit = workbook.addWorksheet("Belge Kontrol");
      audit.columns = [
        { header: "Belge sıra no", key: "documentNumber", width: 14 },
        { header: "Sayfa", key: "pageNumber", width: 8 },
        { header: "İşlem yönü", key: "direction", width: 22 },
        { header: "Hastane etiketi", key: "hospital", width: 18 },
        { header: "Talepte bulunan kurum", key: "requestingInstitution", width: 30 },
        { header: "Üstteki hastane (1)", key: "topHospital", width: 30 },
        { header: "Alttaki hastane (2)", key: "bottomHospital", width: 30 },
        { header: "İstem tarih ve saati", key: "requestDateTime", width: 22 },
        { header: "OCR güveni (%)", key: "confidence", width: 14 },
        { header: "Belge kontrolü", key: "verified", width: 16 }
      ];
      const documentNumbers = new Map();
      audit.addRows(dataRecords.map(r => {
        if (!documentNumbers.has(r.fileName)) documentNumbers.set(r.fileName, documentNumbers.size + 1);
        return {
          documentNumber: `Belge ${documentNumbers.get(r.fileName)}`,
          pageNumber: r.pageNumber,
          direction: r.direction === "sent" ? "Gönderilen" : "Alınan",
          hospital: r.hospital, requestingInstitution: r.requestingInstitution,
          topHospital: r.topHospital, bottomHospital: r.bottomHospital,
          requestDateTime: r.requestDateTime,
          confidence: r.confidence, verified: r.verified ? "Onaylandı" : "Onaylanmadı"
        };
      }));
      audit.getRow(1).height = 30;
      audit.getRow(1).eachCell(cell => {
        cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF173A63" } };
        cell.alignment = { vertical: "middle", wrapText: true };
      });
      audit.eachRow((row, rowNumber) => {
        if (rowNumber > 1) row.eachCell(cell => applyCellStyle(cell, { alignment: { vertical: "middle", wrapText: true } }));
      });
      audit.views = [{ state: "frozen", ySplit: 1 }];
    }
    return workbook;
  }

  async function downloadWorkbook(isTemplate) {
    try {
      const workbook = await buildWorkbook(isTemplate ? [] : records, isTemplate);
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = isTemplate ? "Kan_Urunleri_Bos_Sablon.xlsx" : `Kan_Urunleri_${reportMonth.value || "Rapor"}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMessage(isTemplate ? "Boş Excel şablonu indirildi." : "Doğrulanmış Excel dosyası oluşturuldu.", "success");
    } catch (error) {
      console.error(error);
      setMessage(error.message || "Excel dosyası oluşturulamadı.", "error");
    }
  }

  exportBtn.addEventListener("click", () => downloadWorkbook(false));
  templateBtn.addEventListener("click", () => downloadWorkbook(true));

  window.addEventListener("beforeunload", () => {
    if (worker) worker.terminate();
  });

  updateQueue();
  renderRecords();
})();
