import React, { useEffect, useRef, useState } from "react";
import "./JobSheet.css";

const TELEGRAM_BOT_TOKEN = import.meta.env.VITE_TELEGRAM_BOT_TOKEN || "";
const TELEGRAM_CHAT_ID = import.meta.env.VITE_TELEGRAM_CHAT_ID || "5603316430";
const MASTER_STORAGE_KEY = "mq_jobsheet_master_v1";

const initialRows = Array.from({ length: 5 }, () => ({
  fault: "",
  workAndPart: "",
  rate: "",
}));

const initialFormData = {
  staffName: "",
  customerName: "",
  address: "",
  mobile: "",
  jobNo: "",
  billNo: "",
  amc: "NO",
  dateIn: "",
  dateOut: "",
  product: "",
  indoorModel: "",
  indoorSerial: "",
  outdoorModel: "",
  outdoorSerial: "",
  compressorModel: "",
  compressorSerial: "",
  filterClean: "",
  standType: "",
  swingFlapper: "",
  stabilizer: "",
  remote: "",
  servicing: "NO",
  suctionPressure: "",
  dischargePressure: "",
  indoorMotorModel: "",
  indoorMotorSerial: "",
  outdoorMotorModel: "",
  outdoorMotorSerial: "",
  voltageR: "",
  voltageY: "",
  voltageB: "",
  ampereR: "",
  ampereY: "",
  ampereB: "",
  roomTemp: "",
  compressorAmpere: "",
  drainSize: "",
  copperPipeSize: "",
  outdoorClean: "",
  wireSizeCore: "",
  customerSignRemark: "",
  signMobile: "",
  signDate: "",
};

function normalizeAddressDot(rawAddress = "") {
  return rawAddress
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\//g, ".")
    .replace(/\.+/g, ".")
    .replace(/^\.|\.$/g, "");
}

function buildUnitKey(customerName = "", address = "") {
  const cust = customerName.trim().toLowerCase().replace(/\s+/g, "_");
  const addr = normalizeAddressDot(address);
  if (!cust || !addr) return "";
  return `${cust}_${addr}`;
}

function loadMasters() {
  try {
    return JSON.parse(localStorage.getItem(MASTER_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveMasters(data) {
  localStorage.setItem(MASTER_STORAGE_KEY, JSON.stringify(data));
}

export default function JobSheet() {
  const [formData, setFormData] = useState(initialFormData);
  const [rows, setRows] = useState(initialRows);
  const [sendingAlert, setSendingAlert] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [masterStatusText, setMasterStatusText] = useState("");

  // टॉप सेक्शन नेविगेशन
  const [currentSecIdx, setCurrentSecIdx] = useState(0);
  const topSecRef = useRef(null);
  const unitSecRef = useRef(null);
  const tableSecRef = useRef(null);
  const techSecRef = useRef(null);
  const sectionRefs = [topSecRef, unitSecRef, tableSecRef, techSecRef];

  // AI फ़ोटो बटन स्टेट
  const activeAiTargetRef = useRef(null);
  const photoInputRef = useRef(null);

  // मोबाइल सिग्नेचर मोडल स्टेट
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState("");
  const [isDrawing, setIsDrawing] = useState(false);
  const sigCanvasRef = useRef(null);

  const unitKey = buildUnitKey(formData.customerName, formData.address);

  // Customer Name + Address से मास्टर डेटा ऑटो-फ़िल
  useEffect(() => {
    if (!unitKey) {
      setMasterStatusText("");
      return;
    }
    const masters = loadMasters();
    const master = masters[unitKey];
    if (master) {
      setFormData((prev) => ({
        ...prev,
        mobile: prev.mobile || master.mobile || "",
        product: prev.product || master.product || "",
        indoorModel: master.indoorModel || "",
        indoorSerial: master.indoorSerial || "",
        outdoorModel: master.outdoorModel || "",
        outdoorSerial: master.outdoorSerial || "",
        compressorModel: master.compressorModel || "",
        compressorSerial: master.compressorSerial || "",
        indoorMotorModel: master.indoorMotorModel || "",
        indoorMotorSerial: master.indoorMotorSerial || "",
        outdoorMotorModel: master.outdoorMotorModel || "",
        outdoorMotorSerial: master.outdoorMotorSerial || "",
        standType: master.standType || "",
        drainSize: master.drainSize || "",
        copperPipeSize: master.copperPipeSize || "",
        wireSizeCore: master.wireSizeCore || "",
      }));
      setMasterStatusText(`मास्टर मिला (${unitKey}) — यूनिट व पाइप/स्टैंड ऑटो-फ़िल हुए।`);
    } else {
      setMasterStatusText(`नया मास्टर Key: ${unitKey}`);
    }
  }, [unitKey]);

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleRowChange = (index, field, value) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const totalAmount = rows.reduce((sum, row) => {
    const num = parseFloat(row.rate);
    return sum + (Number.isNaN(num) ? 0 : num);
  }, 0);

  const goToSection = (delta) => {
    const nextIdx =
      (currentSecIdx + delta + sectionRefs.length) % sectionRefs.length;
    setCurrentSecIdx(nextIdx);
    const el = sectionRefs[nextIdx]?.current;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const openAiPhotoFor = (target) => {
    activeAiTargetRef.current = target;
    if (photoInputRef.current) {
      photoInputRef.current.click();
    }
  };

  const handleAiPhotoChange = (e) => {
    const file = e.target.files && e.target.files[0];
    const target = activeAiTargetRef.current;
    if (!file || !target) return;

    // यहाँ आप अपनी AI Vision/OCR API से { model, serial } निकालकर भर सकते हैं
    const cleanTag =
      file.name.replace(/\.[^/.]+$/, "").toUpperCase().slice(0, 10) || "SCAN";
    const stamp = Date.now().toString().slice(-5);

    setFormData((prev) => {
      if (target === "indoor") {
        return {
          ...prev,
          indoorModel: `IN-${cleanTag}`,
          indoorSerial: `SR-IN-${stamp}`,
        };
      }
      if (target === "outdoor") {
        return {
          ...prev,
          outdoorModel: `OUT-${cleanTag}`,
          outdoorSerial: `SR-OUT-${stamp}`,
        };
      }
      if (target === "compressor") {
        return {
          ...prev,
          compressorModel: `CMP-${cleanTag}`,
          compressorSerial: `SR-CMP-${stamp}`,
        };
      }
      if (target === "indoorMotor") {
        return {
          ...prev,
          indoorMotorModel: `IM-${cleanTag}`,
          indoorMotorSerial: `SR-IM-${stamp}`,
        };
      }
      if (target === "outdoorMotor") {
        return {
          ...prev,
          outdoorMotorModel: `OM-${cleanTag}`,
          outdoorMotorSerial: `SR-OM-${stamp}`,
        };
      }
      return prev;
    });

    e.target.value = "";
    activeAiTargetRef.current = null;
  };

  // सिग्नेचर कैनवास लॉजिक
  useEffect(() => {
    if (!sigModalOpen || !sigCanvasRef.current) return;
    const canvas = sigCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#111827";
  }, [sigModalOpen]);

  const getPointerXY = (e) => {
    const canvas = sigCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return { x, y };
  };

  const handleSigPointerDown = (e) => {
    const ctx = sigCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    setIsDrawing(true);
    const { x, y } = getPointerXY(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleSigPointerMove = (e) => {
    if (!isDrawing) return;
    const ctx = sigCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerXY(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleSigPointerUp = () => {
    setIsDrawing(false);
  };

  const handleClearSig = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSaveSig = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    setSignatureDataUrl(canvas.toDataURL("image/png"));
    setSigModalOpen(false);
  };

  const persistMasterIfPossible = () => {
    const normalizedAddr = normalizeAddressDot(formData.address);
    const key = buildUnitKey(formData.customerName, normalizedAddr);
    if (!key) return;

    const masters = loadMasters();
    masters[key] = {
      unitKey: key,
      customerName: formData.customerName.trim(),
      address: normalizedAddr,
      mobile: formData.mobile.trim(),
      product: formData.product.trim(),
      indoorModel: formData.indoorModel.trim(),
      indoorSerial: formData.indoorSerial.trim(),
      outdoorModel: formData.outdoorModel.trim(),
      outdoorSerial: formData.outdoorSerial.trim(),
      compressorModel: formData.compressorModel.trim(),
      compressorSerial: formData.compressorSerial.trim(),
      indoorMotorModel: formData.indoorMotorModel.trim(),
      indoorMotorSerial: formData.indoorMotorSerial.trim(),
      outdoorMotorModel: formData.outdoorMotorModel.trim(),
      outdoorMotorSerial: formData.outdoorMotorSerial.trim(),
      standType: formData.standType.trim(),
      drainSize: formData.drainSize.trim(),
      copperPipeSize: formData.copperPipeSize.trim(),
      wireSizeCore: formData.wireSizeCore.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveMasters(masters);
  };

  const handlePrint = () => {
    persistMasterIfPossible();
    window.print();
  };

  const handleSaveAndAlert = async () => {
    setStatusMessage("");
    persistMasterIfPossible();

    if (!TELEGRAM_BOT_TOKEN) {
      setStatusMessage(
        "नोट: VITE_TELEGRAM_BOT_TOKEN सेट नहीं है (मास्टर लोकल में सेव हो गया)। प्रिंट के लिए 'Print Job Sheet' दबाएं।"
      );
      return;
    }

    setSendingAlert(true);
    const workSummary = rows
      .map((r, i) => {
        const parts = [];
        if (r.fault.trim()) parts.push(`Fault: ${r.fault.trim()}`);
        if (r.workAndPart.trim()) parts.push(`Work/Part: ${r.workAndPart.trim()}`);
        if (r.rate !== "" && !Number.isNaN(parseFloat(r.rate))) {
          parts.push(`₹${parseFloat(r.rate).toFixed(2)}`);
        }
        return parts.length ? `${i + 1}. ${parts.join(" | ")}` : null;
      })
      .filter(Boolean)
      .join("\n");

    const messageText = [
      "MANQUBE STAFF JOB UPDATE",
      formData.staffName ? `Staff: ${formData.staffName}` : null,
      formData.jobNo ? `Job No: ${formData.jobNo}` : null,
      formData.customerName ? `Customer: ${formData.customerName}` : null,
      formData.address ? `Address: ${formData.address}` : null,
      formData.mobile ? `Mobile: ${formData.mobile}` : null,
      formData.product ? `Product: ${formData.product}` : null,
      `AMC: ${formData.amc} | Servicing: ${formData.servicing}`,
      formData.suctionPressure || formData.dischargePressure
        ? `Pressure: Suction ${formData.suctionPressure || "-"} / Discharge ${
            formData.dischargePressure || "-"
          }`
        : null,
      workSummary ? `Details:\n${workSummary}` : null,
      `Total Amount: ₹${totalAmount.toFixed(2)}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: TELEGRAM_CHAT_ID,
            text: messageText,
          }),
        }
      );

      if (response.ok) {
        setStatusMessage("Telegram अलर्ट सफलतापूर्वक भेज दिया गया।");
      } else {
        setStatusMessage("Telegram अलर्ट भेजने में समस्या आई।");
      }
    } catch {
      setStatusMessage("नेटवर्क एरर: Telegram अलर्ट नहीं भेजा जा सका।");
    } finally {
      setSendingAlert(false);
    }
  };

  return (
    <div className="js-page-wrap">
      {/* सबसे ऊपर आगे-पीछे एरो: बाएँ और दाएँ दोनों से हमेशा 10mm दूरी */}
      <div
        className="js-top-arrows no-print"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingLeft: "10mm",
          paddingRight: "10mm",
          paddingTop: "8px",
          paddingBottom: "8px",
        }}
      >
        <button
          type="button"
          className="js-arrow-btn"
          onClick={() => goToSection(-1)}
          aria-label="पीछे जाएं"
        >
          ← पीछे
        </button>
        <span style={{ fontSize: "12px", fontWeight: 600 }}>
          भाग {currentSecIdx + 1} / {sectionRefs.length}
        </span>
        <button
          type="button"
          className="js-arrow-btn"
          onClick={() => goToSection(1)}
          aria-label="आगे जाएं"
        >
          आगे →
        </button>
      </div>

      <div className="js-toolbar no-print">
        <div className="js-staff-bar">
          <label>STAFF NAME:</label>
          <input
            type="text"
            name="staffName"
            placeholder="Technicians / Staff Name"
            value={formData.staffName}
            onChange={handleFieldChange}
          />
        </div>
        <div className="js-actions">
          <button
            type="button"
            className="js-alert-btn"
            onClick={handleSaveAndAlert}
            disabled={sendingAlert}
          >
            {sendingAlert ? "Sending..." : "Send Telegram Alert"}
          </button>
          <button type="button" className="js-print-btn" onClick={handlePrint}>
            Print Job Sheet
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="js-status-banner no-print">{statusMessage}</div>
      )}

      {masterStatusText && (
        <div className="js-status-banner no-print">{masterStatusText}</div>
      )}

      <div className="js-sheet">
        <div className="js-top-banner">
          <span>JOB SHEET</span>
        </div>

        {/* क्रम: 1. Customer Name -> 2. Address (डॉट '.') -> 3. Mobile */}
        <div ref={topSecRef} className="js-top-grid">
          <div className="js-customer-box">
            <div className="js-field-row">
              <label>CUSTOMER NAME :-</label>
              <input
                type="text"
                name="customerName"
                placeholder="जैसे: knmh या लोकल कस्टमर"
                value={formData.customerName}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-field-row js-address-row">
              <label>ADDRESS :-</label>
              <textarea
                name="address"
                placeholder="जैसे: ward6.216.ac1 या server.room.ac2"
                value={formData.address}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-field-row">
              <label>MOBILE :-</label>
              <input
                type="text"
                name="mobile"
                placeholder="AMC रिपोर्टिंग मैनेजर या कस्टमर नंबर"
                value={formData.mobile}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-meta-box">
            <div className="js-meta-row">
              <span>JOB NO.</span>
              <input
                type="text"
                name="jobNo"
                value={formData.jobNo}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-meta-row">
              <span>BILL NO.</span>
              <input
                type="text"
                name="billNo"
                value={formData.billNo}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-meta-row">
              <span>AMC</span>
              <select
                name="amc"
                value={formData.amc}
                onChange={handleFieldChange}
                className="js-select"
              >
                <option value="YES">YES</option>
                <option value="NO">NO</option>
              </select>
            </div>
            <div className="js-meta-row">
              <span>DATE IN</span>
              <input
                type="date"
                name="dateIn"
                value={formData.dateIn}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-meta-row">
              <span>DATE OUT</span>
              <input
                type="date"
                name="dateOut"
                value={formData.dateOut}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-meta-row">
              <span>PRODUCT</span>
              <input
                type="text"
                name="product"
                value={formData.product}
                onChange={handleFieldChange}
              />
            </div>
          </div>
        </div>

        {/* Indoor / Outdoor / Compressor (मॉडल व सीरियल साथ-साथ + नीचे AI फोटो बटन) */}
        <div ref={unitSecRef} className="js-three-col">
          <div className="js-cell-block">
            <div className="js-block-title">INDOOR</div>
            <div className="js-line">
              <span>Model:</span>
              <input
                type="text"
                name="indoorModel"
                value={formData.indoorModel}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-line">
              <span>Serial:</span>
              <input
                type="text"
                name="indoorSerial"
                value={formData.indoorSerial}
                onChange={handleFieldChange}
              />
            </div>
            <button
              type="button"
              className="js-ai-scan-btn no-print"
              onClick={() => openAiPhotoFor("indoor")}
            >
              📷 AI फोटो स्कैन (Indoor)
            </button>
          </div>

          <div className="js-cell-block">
            <div className="js-block-title">OUT DOOR</div>
            <div className="js-line">
              <span>Model:</span>
              <input
                type="text"
                name="outdoorModel"
                value={formData.outdoorModel}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-line">
              <span>Serial:</span>
              <input
                type="text"
                name="outdoorSerial"
                value={formData.outdoorSerial}
                onChange={handleFieldChange}
              />
            </div>
            <button
              type="button"
              className="js-ai-scan-btn no-print"
              onClick={() => openAiPhotoFor("outdoor")}
            >
              📷 AI फोटो स्कैन (Outdoor)
            </button>
          </div>

          <div className="js-cell-block">
            <div className="js-block-title">COMPRESSOR</div>
            <div className="js-line">
              <span>Model:</span>
              <input
                type="text"
                name="compressorModel"
                value={formData.compressorModel}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-line">
              <span>Serial:</span>
              <input
                type="text"
                name="compressorSerial"
                value={formData.compressorSerial}
                onChange={handleFieldChange}
              />
            </div>
            <button
              type="button"
              className="js-ai-scan-btn no-print"
              onClick={() => openAiPhotoFor("compressor")}
            >
              📷 AI फोटो स्कैन (Compressor)
            </button>
          </div>
        </div>

        {/* Fault / Work & Part / Rate + Total Amount */}
        <div ref={tableSecRef}>
          <table className="js-table">
            <thead>
              <tr>
                <th className="col-fault">FAULT/PROBLEM DETAILS</th>
                <th className="col-work">WORK/ACTION TAKEN AND USE PART</th>
                <th className="col-rate">RATE (₹)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={idx}>
                  <td>
                    <div className="js-num-input">
                      <span>{idx + 1}.</span>
                      <input
                        type="text"
                        value={row.fault}
                        onChange={(e) =>
                          handleRowChange(idx, "fault", e.target.value)
                        }
                      />
                    </div>
                  </td>
                  <td>
                    <div className="js-num-input">
                      <span>{idx + 1}.</span>
                      <input
                        type="text"
                        value={row.workAndPart}
                        onChange={(e) =>
                          handleRowChange(idx, "workAndPart", e.target.value)
                        }
                      />
                    </div>
                  </td>
                  <td className="js-rate-cell">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={row.rate}
                      onChange={(e) =>
                        handleRowChange(idx, "rate", e.target.value)
                      }
                    />
                  </td>
                </tr>
              ))}
              <tr className="js-total-row">
                <td colSpan={2} className="js-total-label">
                  TOTAL AMOUNT
                </td>
                <td className="js-total-value">₹ {totalAmount.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Technical Specs & Readings */}
        <div ref={techSecRef} className="js-tech-grid">
          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>FILTER CLEAN</span>
              <input
                type="text"
                name="filterClean"
                value={formData.filterClean}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-center-label">IN-DOOR MOTOR</div>
            <div className="js-sub-line">
              <span>Model:</span>
              <input
                type="text"
                name="indoorMotorModel"
                value={formData.indoorMotorModel}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-sub-line">
              <span>Serial:</span>
              <input
                type="text"
                name="indoorMotorSerial"
                value={formData.indoorMotorSerial}
                onChange={handleFieldChange}
              />
            </div>
            <button
              type="button"
              className="js-ai-scan-btn no-print"
              onClick={() => openAiPhotoFor("indoorMotor")}
            >
              📷 AI फोटो स्कैन (Indoor Motor)
            </button>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>STAND TYPE</span>
              <input
                type="text"
                name="standType"
                value={formData.standType}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>SWING/FLAPPER</span>
              <input
                type="text"
                name="swingFlapper"
                value={formData.swingFlapper}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-center-label">OUT-DOOR MOTOR</div>
            <div className="js-sub-line">
              <span>Model:</span>
              <input
                type="text"
                name="outdoorMotorModel"
                value={formData.outdoorMotorModel}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-sub-line">
              <span>Serial:</span>
              <input
                type="text"
                name="outdoorMotorSerial"
                value={formData.outdoorMotorSerial}
                onChange={handleFieldChange}
              />
            </div>
            <button
              type="button"
              className="js-ai-scan-btn no-print"
              onClick={() => openAiPhotoFor("outdoorMotor")}
            >
              📷 AI फोटो स्कैन (Outdoor Motor)
            </button>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>STABILIZER</span>
              <input
                type="text"
                name="stabilizer"
                value={formData.stabilizer}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell js-remote-servicing">
            <div className="js-sub-line">
              <span>REMOTE:</span>
              <input
                type="text"
                name="remote"
                value={formData.remote}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-sub-line js-servicing-box">
              <span>SERVICING:</span>
              <select
                name="servicing"
                value={formData.servicing}
                onChange={handleFieldChange}
                className="js-select"
              >
                <option value="YES">YES</option>
                <option value="NO">NO</option>
              </select>
            </div>
          </div>

          <div className="js-tech-cell js-pressure-cell">
            <div className="js-sub-line">
              <span>SUCTION PRESSURE:</span>
              <input
                type="text"
                name="suctionPressure"
                value={formData.suctionPressure}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-sub-line">
              <span>DISCHARGE PRESSURE:</span>
              <input
                type="text"
                name="dischargePressure"
                value={formData.dischargePressure}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-ryb-row">
              <span>R:</span>
              <input
                type="text"
                name="voltageR"
                value={formData.voltageR}
                onChange={handleFieldChange}
              />
              <span>Y:</span>
              <input
                type="text"
                name="voltageY"
                value={formData.voltageY}
                onChange={handleFieldChange}
              />
              <span>B:</span>
              <input
                type="text"
                name="voltageB"
                value={formData.voltageB}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-center-label">VOLTAGE</div>
          </div>

          <div className="js-tech-cell">
            <div className="js-ryb-row">
              <span>R:</span>
              <input
                type="text"
                name="ampereR"
                value={formData.ampereR}
                onChange={handleFieldChange}
              />
              <span>Y:</span>
              <input
                type="text"
                name="ampereY"
                value={formData.ampereY}
                onChange={handleFieldChange}
              />
              <span>B:</span>
              <input
                type="text"
                name="ampereB"
                value={formData.ampereB}
                onChange={handleFieldChange}
              />
            </div>
            <div className="js-center-label">AMPERE</div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>ROOM TEMP.:</span>
              <input
                type="text"
                name="roomTemp"
                value={formData.roomTemp}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>COMPRESSOR AMPERE:</span>
              <input
                type="text"
                name="compressorAmpere"
                value={formData.compressorAmpere}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>DRAIN WITH SIZE:</span>
              <input
                type="text"
                name="drainSize"
                value={formData.drainSize}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>COPPER PIPE SIZE:</span>
              <input
                type="text"
                name="copperPipeSize"
                value={formData.copperPipeSize}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>OUTDOOR CLEAN:</span>
              <input
                type="text"
                name="outdoorClean"
                value={formData.outdoorClean}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell">
            <div className="js-sub-line">
              <span>WIRE SIZE &amp; CORE:</span>
              <input
                type="text"
                name="wireSizeCore"
                value={formData.wireSizeCore}
                onChange={handleFieldChange}
              />
            </div>
          </div>

          <div className="js-tech-cell js-sign-cell">
            <div className="js-sign-title">CUSTOMER SIGN &amp; REMARK</div>
            <button
              type="button"
              className="js-open-sig-btn no-print"
              onClick={() => setSigModalOpen(true)}
            >
              ✍️ सिग्नेचर करें (मोबाइल पैड)
            </button>
            {signatureDataUrl && (
              <img
                src={signatureDataUrl}
                alt="Customer Signature"
                style={{ maxHeight: "64px", marginTop: "6px", display: "block" }}
              />
            )}
            <textarea
              name="customerSignRemark"
              value={formData.customerSignRemark}
              onChange={handleFieldChange}
              className="js-sign-remark"
            />
            <div className="js-sign-footer">
              <div>
                <span>MOBILE:</span>
                <input
                  type="text"
                  name="signMobile"
                  value={formData.signMobile}
                  onChange={handleFieldChange}
                />
              </div>
              <div>
                <span>DATE:</span>
                <input
                  type="date"
                  name="signDate"
                  value={formData.signDate}
                  onChange={handleFieldChange}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="js-company-footer-small">
          MANQUBE PRIVATE LIMITED &nbsp;|&nbsp; Address: 212 Naini, Prayagraj
          &nbsp;|&nbsp; Mobile No.: 9415522032, 9335172129
        </div>
      </div>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleAiPhotoChange}
      />

      {sigModalOpen && (
        <div
          className="js-sig-modal no-print"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "12px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "460px",
              maxHeight: "92dvh",
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontWeight: 700,
              }}
            >
              <span>Customer Signature</span>
              <button
                type="button"
                onClick={() => setSigModalOpen(false)}
                style={{ border: "none", background: "none", fontSize: "18px" }}
              >
                ✕
              </button>
            </div>

            <canvas
              ref={sigCanvasRef}
              onPointerDown={handleSigPointerDown}
              onPointerMove={handleSigPointerMove}
              onPointerUp={handleSigPointerUp}
              style={{
                width: "100%",
                height: "190px",
                border: "1.5px solid #cbd5e1",
                borderRadius: "8px",
                backgroundColor: "#ffffff",
                touchAction: "none",
              }}
            />

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "10px",
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={handleClearSig}
                style={{
                  padding: "11px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#f1f5f9",
                  fontWeight: 700,
                }}
              >
                साफ़ करें
              </button>
              <button
                type="button"
                onClick={handleSaveSig}
                style={{
                  padding: "11px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#137333",
                  color: "#ffffff",
                  fontWeight: 700,
                }}
              >
                सेव करें
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}