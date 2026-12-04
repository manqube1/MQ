import React, { useState, useRef, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  increment,
  serverTimestamp,
  onSnapshot,
  query,
  where,
  getDocs,
  runTransaction,
  arrayUnion,
} from "firebase/firestore";
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "firebase/storage";
import JobSheet from "./JobSheet";
import { scanMachineLabel } from "./HandleAiPhotoChange";
import QRCode from "qrcode";

// Show only an ID actually stored on this job; never infer one from complaint numbers.
const MachineUniqueIdLabel = ({ job }) => (
  <div style={{fontSize:"12px",marginTop:"4px",overflowWrap:"anywhere"}}>
    <strong>Machine Unique ID:</strong>{" "}
    {String(job?.uniqueId || "").trim() || "Unique ID उपलब्ध नहीं"}
  </div>
);

const MachineQR = ({ uniqueId }) => {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    if (!uniqueId) { setSrc(""); return; }
    QRCode.toDataURL(String(uniqueId), { width: 144, margin: 1, errorCorrectionLevel: "M" })
      .then(url => { if (live) setSrc(url); })
      .catch(err => console.warn("QR generation failed", err));
    return () => { live = false; };
  }, [uniqueId]);
  return uniqueId && src ? (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:"2px",marginTop:"3px",breakInside:"avoid",maxWidth:"28mm"}}>
      <img src={src} alt={"Machine QR " + uniqueId} style={{width:"17mm",height:"17mm",maxWidth:"100%",objectFit:"contain"}} />
      <span style={{fontSize:"9px",fontWeight:700,lineHeight:1.2,textAlign:"center",overflowWrap:"anywhere",maxWidth:"28mm"}}>{uniqueId}</span>
    </div>
  ) : null;
};

const AppCubeLogo = ({ size = 66 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 120 120"
    xmlns="http://www.w3.org/2000/svg"
    style={{ display: "block", margin: "0 auto" }}
  >
    <defs>
      <linearGradient id="topYellow" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="100%" stopColor="#eab308" />
      </linearGradient>
      <linearGradient id="leftGreen" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#bef264" />
        <stop offset="100%" stopColor="#84cc16" />
      </linearGradient>
      <linearGradient id="leftCyan" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#06b6d4" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="frontBlue" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="55%" stopColor="#2563eb" />
        <stop offset="100%" stopColor="#1e3a8a" />
      </linearGradient>
      <linearGradient id="rightOrange" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fb923c" />
        <stop offset="100%" stopColor="#ef4444" />
      </linearGradient>
      <linearGradient id="rightPurple" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#c026d3" />
        <stop offset="100%" stopColor="#701a75" />
      </linearGradient>
    </defs>
    <polygon points="60,12 84,26 60,40 36,26" fill="url(#topYellow)" />
    <polygon points="33,28 57,42 33,56 12,44" fill="url(#leftGreen)" />
    <polygon points="12,44 33,56 33,94 12,82" fill="url(#leftCyan)" />
    <polygon points="60,43 84,57 60,71 36,57" fill="#38bdf8" />
    <polygon points="36,57 60,71 60,108 36,94" fill="url(#frontBlue)" />
    <polygon points="60,71 84,57 84,94 60,108" fill="#1d4ed8" />
    <line
      x1="36"
      y1="84"
      x2="55"
      y2="73"
      stroke="#e0f2fe"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <polygon points="87,28 108,40 87,52 66,40" fill="url(#rightOrange)" />
    <polygon points="87,52 108,40 108,64 87,76" fill="#dc2626" />
    <polygon points="87,79 108,67 108,88 87,100" fill="url(#rightPurple)" />
  </svg>
);

const firebaseConfig = {
  apiKey: "AIzaSyDUUnfmXZSLOS2FrUAnr2eSFYAWnwURRfC",
  authDomain: "mq-fsm-45ee9.firebaseapp.com",
  projectId: "mq-fsm-45ee9",
  storageBucket: "mq-fsm-45ee9.firebasestorage.app",
  messagingSenderId: "527381468184",
  appId: "1:527381468184:web:326741c5e9759c7799a36d",
  measurementId: "G-VTMP9DR7D9",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);

const TELEGRAM_BOT_TOKEN = "8692296744:AAEsSO0K5x0yv_gnjljcAYvNCaIauNvCSac";
const TELEGRAM_CHAT_ID = "5603316430";

// सभी उपलब्ध प्रोडक्ट्स की मास्टर लिस्ट (Admin द्वारा Staff को असाइन करने के लिए)
const ALL_ASSIGNABLE_PRODUCTS = [
  "Split AC",
  "Window AC",
  "Inverter AC",
  "Cassette AC",
  "Ductable AC",
  "VRV / VRF System",
  "AHU Unit",
  "Chiller Unit",
  "Refrigerator / Deep Freezer",
  "Water Cooler",
  "Cooler",
  "House Wiring & Panel",
  "DB / MCB / MCCB Work",
  "Earthing & Lightning Arrester",
  "Three Phase Industrial Panel",
  "Inverter / UPS / Battery Setup",
  "Pipe Fitting & Leakage Repair",
  "Sanitary & Bathroom Fitting",
  "Water Tank Installation",
  "Boring & Submersible Pump Work",
  "Drainage & Sewer Line Fitting",
  "Pressure Pump Installation",
  "Flooring & Tiling",
  "Brickwork & Plastering",
  "RCC Roof & Pillar Casting",
  "Waterproofing & Leakage Solution",
  "Foundation & Excavation",
  "Wall Putty & Painting",
];

const HINDI_MONTHS = [
  "जनवरी (January)",
  "फ़रवरी (February)",
  "मार्च (March)",
  "अप्रैल (April)",
  "मई (May)",
  "जून (June)",
  "जुलाई (July)",
  "अगस्त (August)",
  "सितंबर (September)",
  "अक्टूबर (October)",
  "नवंबर (November)",
  "दिसंबर (December)",
];

const sendStaffTelegramAlert = async (messageText) => {
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: messageText,
        parse_mode: "HTML",
      }),
    });
  } catch (err) {
    console.error("Telegram alert error:", err);
  }
};

// Instagram Webhook / Graph API Notice Sender
const sendInstagramNotice = async (eventType, jobData, updatedBy = "System", customWebhookUrl = "") => {
  const webhookUrl =
    customWebhookUrl ||
    localStorage.getItem("hrs_instagram_webhook_url") ||
    "";
  if (!webhookUrl) return;

  const plainMessage =
    `🔔 HRS JOB ALERT (${eventType})\n` +
    `📋 जॉब नं.: ${jobData.jobSheetNo || "-"}\n` +
    `👤 ग्राहक: ${jobData.customerName || "-"} (${jobData.customerPhone || "-"})\n` +
    `❄️ उत्पाद: ${jobData.product || jobData.productType || "-"}\n` +
    `📍 पता: ${jobData.customerAddress || "-"}\n` +
    `⚡ स्टेटस: ${jobData.status || "-"}\n` +
    (jobData.pendingBy ? `⏳ Pending By: ${jobData.pendingBy}\n` : "") +
    `👷 अपडेट द्वारा: ${updatedBy}\n` +
    `🕒 समय: ${jobData.date || new Date().toLocaleString("en-IN")}`;

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: "instagram",
        event: eventType,
        message: plainMessage,
        jobSheetNo: jobData.jobSheetNo,
        customerName: jobData.customerName,
        customerPhone: jobData.customerPhone,
        product: jobData.product || jobData.productType,
        status: jobData.status,
        pendingBy: jobData.pendingBy || "",
        updatedBy,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.warn("Instagram notice delivery skipped/failed:", err.message);
  }
};

export const compressImage = (file) => {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.src = objectUrl;
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const maxWidth = 420;
      const scaleSize = Math.min(1, maxWidth / img.width);
      canvas.width = img.width * scaleSize;
      canvas.height = img.height * scaleSize;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);

      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        "image/jpeg",
        0.45
      );
    };
  });
};

const createEmptyPart = () => ({
  rowId: `part-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  partName: "", qty: 1, amount: "", photoUrl: "", photoStatus: "",
});

// The part photograph belongs to the specific part, not to the entire job.
const MachinePhotoEvidence = ({ job }) => {
  const photos = Object.entries(job?.machinePhotoUrls || {}).filter(([,url]) => typeof url === "string" && url.startsWith("https://"));
  if (!photos.length) return null;
  const captions = {unitModel:"Unit",compModel:"Compressor",indoorModel:"Indoor",outdoorModel:"Outdoor",compressorModel:"Compressor",indoorMotorModel:"Indoor Motor",outdoorMotorModel:"Outdoor Motor"};
  return (
    <div style={{marginTop:8,padding:8,border:"1px solid #cbd5e1",borderRadius:6}}>
      <strong>मशीन पहचान की फोटो (Unique ID: {job.uniqueId || "उपलब्ध नहीं"})</strong>
      <div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:6}}>
        {photos.map(([key,url]) => (
          <a key={key} href={url} target="_blank" rel="noopener noreferrer" style={{fontSize:12,maxWidth:130}}>
            <img src={url} loading="lazy" alt={captions[key] || key} style={{width:100,height:85,objectFit:"contain",borderRadius:4}}/>
            <div>{captions[key] || key} · फोटो देखें</div>
          </a>
        ))}
      </div>
    </div>
  );
};

const PartPhotoEvidence = ({ job }) => {
  const parts = Array.isArray(job?.usedParts) ? job.usedParts.filter(p => p.photoUrl) : [];
  if (!parts.length) return null;
  return (
    <div style={{ marginTop: 8, padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
      <strong>स्पेयर पार्ट की फोटो (Part Evidence)</strong>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
        {parts.map((p, i) => (
          <a key={p.rowId || i} href={p.photoUrl} target="_blank" rel="noopener noreferrer"
             style={{ fontSize: 12, maxWidth: 130, color: "#1d4ed8", textDecoration: "none" }}>
            <img src={p.photoUrl} alt={p.partName || "Spare part"}
              style={{ width: 100, height: 85, objectFit: "contain", border: "1px solid #ddd", borderRadius: 4 }}/>
            <div>{p.partName || `Part ${i + 1}`} · फोटो देखें</div>
          </a>
        ))}
      </div>
    </div>
  );
};

const inputStyle = {
  padding: "12px 14px",
  borderRadius: "8px",
  border: "1.5px solid #cbd5e1",
  backgroundColor: "#ffffff",
  color: "#0f172a",
  fontSize: "15px",
  boxSizing: "border-box",
};

const largeSlideInputStyle = {
  padding: "16px 18px",
  borderRadius: "10px",
  border: "2px solid #94a3b8",
  backgroundColor: "#ffffff",
  color: "#0f172a",
  fontSize: "19px",
  fontWeight: "500",
  width: "100%",
  boxSizing: "border-box",
};

const choiceBtnStyle = (selected) => ({
  padding: "15px 14px",
  borderRadius: "10px",
  border: selected ? "2.5px solid #166534" : "1.5px solid #cbd5e1",
  backgroundColor: selected ? "#dcfce7" : "#ffffff",
  color: selected ? "#166534" : "#0f172a",
  fontWeight: "bold",
  fontSize: "16px",
  cursor: "pointer",
  textAlign: "left",
});

const chkBox = (checked) => (checked ? "☑" : "☐");

const formatTime12 = (ts) => {
  if (!ts) return "-";
  const d = new Date(ts);
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const calcWorkDuration = (inTs, outTs) => {
  if (!inTs) return "-";
  const endTs = outTs || Date.now();
  const diffMs = Math.max(0, endTs - inTs);
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `${hrs} घंटे ${mins} मिनट${!outTs ? " (Active)" : ""}`;
};

const getTodayKey = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const fetchReadableAddress = async (lat, lng) => {
  try {
    if (!navigator.onLine) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`
    );
    const data = await res.json();
    if (data && data.address) {
      const a = data.address;
      const parts = [
        a.road || a.neighbourhood || a.suburb,
        a.city_district || a.town || a.city || a.county,
      ].filter(Boolean);
      if (parts.length > 0) return parts.join(", ");
    }
    if (data && data.display_name) {
      return data.display_name.split(",").slice(0, 3).join(",");
    }
  } catch (e) {
    // Fallback
  }
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
};

const checkIsWaterCooler = (prodType = "", prodFull = "") => {
  const combined = `${prodType} ${prodFull}`.toLowerCase();
  return combined.includes("water cooler");
};

const checkIsFridgeOrWaterCooler = (prodType = "", prodFull = "") => {
  const combined = `${prodType} ${prodFull}`.toLowerCase();
  return (
    combined.includes("refrigerator") ||
    combined.includes("deep freezer") ||
    combined.includes("water cooler")
  );
};

const checkIsSinglePhase = (prodType = "", prodFull = "") => {
  const combined = `${prodType} ${prodFull}`.toLowerCase();
  return (
    combined.includes("split / window ac") ||
    combined.includes("refrigerator") ||
    combined.includes("deep freezer") ||
    combined.includes("water cooler")
  );
};

// जॉब कार्ड और प्रिंटेबल जॉब शीट के लिए कलर थीम (Part Pending = Orange, Other Pending = Yellow, Complete = White)
const getJobCardVisualState = (job) => {
  const statusStr = String(job?.status || "").toLowerCase();
  const subOptStr = String(job?.pendingSubOption || "").toLowerCase();
  const spareOptStr = String(job?.sparePartOption || "").toLowerCase();

  const isCompleted =
    statusStr === "completed" ||
    statusStr === "complete" ||
    statusStr === "कंप्लीट";

  const isPartPending =
    !isCompleted &&
    (statusStr === "part pending" ||
      subOptStr === "part pending" ||
      spareOptStr.includes("pending"));

  const isOtherPending = !isCompleted && !isPartPending;

  if (isCompleted) {
    return {
      type: "completed",
      cardBg: "#ffffff",
      cardBorder: "#cbd5e1",
      bannerBg: "",
      bannerText: "",
      pendingByName: "",
      pageBg: "#ffffff",
      textColor: "#000000",
      headerBg: "#e2e8f0",
      headerText: "#000000",
      headerBorder: "1.5px solid #475569",
    };
  }

  if (isPartPending) {
    return {
      type: "partPending",
      cardBg: "#ffedd5", // Orange background
      cardBorder: "#f97316",
      bannerBg: "#ea580c",
      bannerText: "#ffffff",
      pendingByName:
        job?.pendingBy ||
        (job?.staffName && job.staffName !== "Not Assigned Yet"
          ? job.staffName
          : ""),
      pageBg: "#ffedd5",
      textColor: "#000000",
      headerBg: "#fed7aa",
      headerText: "#9a3412",
      headerBorder: "1.5px solid #ea580c",
    };
  }

  return {
    type: "otherPending",
    cardBg: "#fef9c3", // Yellow background
    cardBorder: "#eab308",
    bannerBg: "#eab308",
    bannerText: "#1e293b",
    pendingByName:
      job?.pendingBy ||
      (job?.staffName && job.staffName !== "Not Assigned Yet"
        ? job.staffName
        : ""),
    pageBg: "#fef9c3",
    textColor: "#000000",
    headerBg: "#fef08a",
    headerText: "#854d0e",
    headerBorder: "1.5px solid #ca8a04",
  };
};

// ==========================================
// 1. AIR COOLER PRINTABLE JOB SHEET (1-PAGE A4)
// ==========================================
const CoolerPrintableJobSheet = ({ job }) => {
  const cSpec = job.coolerSpec || {};
  const cChk = job.coolerChecklist || {};
  const workTypes = Array.isArray(cSpec.workTypes) ? cSpec.workTypes : [];
  const theme = getJobCardVisualState(job);

  const rows = [];
  if (job.desc) {
    rows.push({
      desc: job.desc,
      qty: 1,
      rate: parseFloat(job.serviceCharge || 0),
    });
  }
  if (Array.isArray(job.usedParts)) {
    job.usedParts.forEach((p) => {
      rows.push({
        desc: p.partName || "Spare Part",
        qty: parseFloat(p.qty) || 1,
        rate: parseFloat(p.amount) || 0,
      });
    });
  }
  while (rows.length < 5) {
    rows.push({ desc: "", qty: "", rate: "" });
  }

  const totalBillVal =
    typeof job.totalAmount === "number"
      ? job.totalAmount
      : rows.reduce(
          (sum, r) => sum + (parseFloat(r.qty) || 0) * (parseFloat(r.rate) || 0),
          0
        );

  return (
    <div
      id="printable-job-card"
      className="print-sheet-wrapper"
      style={{
        backgroundColor: theme.pageBg,
        color: theme.textColor,
      }}
    >
      {theme.type !== "completed" && theme.pendingByName && (
        <div
          style={{
            backgroundColor: theme.bannerBg,
            color: theme.bannerText,
            padding: "4px 8px",
            fontWeight: "bold",
            fontSize: "11px",
            marginBottom: "6px",
            borderRadius: "4px",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>⏳ Pending by: {theme.pendingByName}</span>
          <span>
            {theme.type === "partPending" ? "PART PENDING" : "PENDING"}
          </span>
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1.5px solid #000",
          paddingBottom: "6px",
          marginBottom: "6px",
        }}
      >
        <div>
          <AppCubeLogo size={54} />
        </div>
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: "13px",
              fontWeight: "bold",
              letterSpacing: "0.5px",
              padding: "4px 10px",
              borderRadius: "4px",
              display: "inline-block",
              border: theme.headerBorder,
              backgroundColor: theme.headerBg,
              color: theme.headerText,
            }}
          >
            कूलर सर्विस एवं रिपेयर जॉब शीट
          </div>
          <div style={{ fontSize: "11px", marginTop: "3px", color: theme.textColor }}>
            <strong>जॉब नं.:</strong> {job.jobSheetNo} &nbsp;|&nbsp;{" "}
            <strong>दिनांक:</strong> {job.date}
          </div>
        </div>
      </div>

      <div className="js-sec-hdr-left">
        1. ग्राहक एवं साइट का विवरण (Customer &amp; Site Details)
      </div>
      <table className="js-table" style={{ borderTop: "none", marginBottom: "5px" }}>
        <tbody>
          <tr>
            <td style={{ width: "55%" }}>
              <strong>ग्राहक / संस्था का नाम:</strong> {job.customerName}
            </td>
            <td style={{ width: "45%" }}>
              <strong>संपर्क एवं मोबाइल नं.:</strong> {job.customerPhone}
            </td>
          </tr>
          <tr>
            <td colSpan="2">
              <strong>लोकेशन / साइट का पता:</strong> {job.customerAddress}
            </td>
          </tr>
          <tr>
            <td colSpan="2">
              <strong>समस्या / फॉल्ट विवरण (Fault Details):</strong>{" "}
              {job.faultDetails || job.desc || ""}
            </td>
          </tr>
          <tr>
            <td colSpan="2">
              <strong>कार्य का प्रकार:</strong>{" "}
              {chkBox(workTypes.includes("AMC"))} AMC &nbsp;&nbsp;
              {chkBox(workTypes.includes("Breakdown / Repair"))} ब्रेकडाउन / रिपेयर &nbsp;&nbsp;
              {chkBox(workTypes.includes("Installation"))} Installation &nbsp;&nbsp;
              {chkBox(workTypes.includes("Un-installation"))} Un-installation &nbsp;&nbsp;
              {chkBox(workTypes.includes("Body Repair & Painting"))} बॉडी रिपेयर एवं पेंटिंग
            </td>
          </tr>
        </tbody>
      </table>

      <div className="js-sec-hdr-left">
        2. कूलर का विवरण (Cooler Specifications)
      </div>
      <table className="js-table" style={{ borderTop: "none", marginBottom: "5px" }}>
        <thead>
          <tr style={{ background: "rgba(248,250,252,0.7)", textAlign: "center" }}>
            <th style={{ width: "6%" }}>क्र.</th>
            <th style={{ width: "36%" }}>कूलर टाइप (Body Type)</th>
            <th style={{ width: "16%" }}>क्षमता / साइज़</th>
            <th style={{ width: "18%" }}>ब्रांड / मॉडल</th>
            <th style={{ width: "16%" }}>सीरियल / टैग नं.</th>
            <th style={{ width: "8%" }}>संख्या</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ textAlign: "center" }}>1.</td>
            <td>
              {chkBox(cSpec.bodyMaterial === "Fiber / Plastic")} फाइबर / प्लास्टिक &nbsp;
              {chkBox(cSpec.bodyMaterial === "GI / Metal")} जी. आई. / लोहा
            </td>
            <td>{cSpec.capacity || ""}</td>
            <td>{cSpec.brandModel || ""}</td>
            <td>{cSpec.serialNo || ""}</td>
            <td style={{ textAlign: "center" }}>{cSpec.totalQty || "1"}</td>
          </tr>
          <tr>
            <td style={{ textAlign: "center" }}>2.</td>
            <td colSpan="5">
              {chkBox(cSpec.coolerSubType === "Duct Cooler")} डक्ट कूलर &nbsp;&nbsp;&nbsp;
              {chkBox(cSpec.coolerSubType === "Desert Cooler")} डेजर्ट कूलर &nbsp;&nbsp;&nbsp;
              {chkBox(cSpec.coolerSubType === "Tower Cooler")} टावर कूलर &nbsp;&nbsp;&nbsp;
              {chkBox(cSpec.coolerSubType === "Room / Personal Cooler")} रूम कूलर
            </td>
          </tr>
        </tbody>
      </table>

      <div className="js-sec-hdr-left">
        3. चेकलिस्ट एवं निरीक्षण (Inspection &amp; Service Checklist)
      </div>
      <table className="js-table" style={{ borderTop: "none", marginBottom: "5px" }}>
        <tbody>
          <tr>
            <td style={{ width: "26%", fontWeight: "bold" }}>फैन मोटर (Fan Motor):</td>
            <td>
              {chkBox(cChk.fanMotor === "OK")} सही &nbsp;
              {chkBox(cChk.fanMotor === "Jam / Bearing Bad")} जाम / बेयरिंग खराब &nbsp;
              {chkBox(cChk.fanMotor === "Winding Burnt")} वाइंडिंग जली हुई &nbsp;
              {chkBox(cChk.fanMotor === "Capacitor Bad")} कैपेसिटर खराब
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>वाटर पंप (Submersible Pump):</td>
            <td>
              {chkBox(cChk.waterPump === "OK")} सही &nbsp;
              {chkBox(cChk.waterPump === "Not Pumping")} पानी नहीं उठा रहा &nbsp;
              {chkBox(cChk.waterPump === "Replace Required")} बदलना आवश्यक
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>स्विंग मोटर एवं ब्लेड:</td>
            <td>
              {chkBox(cChk.swingBlade === "OK")} सही &nbsp;
              {chkBox(cChk.swingBlade === "Swing Bad")} स्विंग खराब &nbsp;
              {chkBox(cChk.swingBlade === "Blade Broken")} फैन ब्लेड टूटा / असंतुलित
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>कूलिंग पैड (Cooling Pads):</td>
            <td>
              {chkBox(cChk.padType === "Honeycomb")} हनीकॉम्ब &nbsp;
              {chkBox(cChk.padType === "Wood Wool")} वुड वूल (घास) &nbsp;|&nbsp;
              <strong>स्थिति:</strong> {chkBox(cChk.padStatus === "Clean")} साफ &nbsp;
              {chkBox(cChk.padStatus === "Replaceable")} बदलने योग्य
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>वाटर टैंक एवं प्लंबिंग:</td>
            <td>
              {chkBox(cChk.tankPlumbing === "OK")} सही &nbsp;
              {chkBox(cChk.tankPlumbing === "Leakage")} लीकेज है &nbsp;
              {chkBox(cChk.tankPlumbing === "Float Valve Bad")} फ्लोट वाल्व खराब &nbsp;
              {chkBox(cChk.tankPlumbing === "Drain / Pipe Jam")} ड्रेन / पाइप जाम
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>इलेक्ट्रिकल एवं वायरिंग:</td>
            <td>
              {chkBox(cChk.electrical === "OK")} सही &nbsp;
              {chkBox(cChk.electrical === "Rotary Switch Bad")} रोटरी स्विच खराब &nbsp;
              {chkBox(cChk.electrical === "Wiring Burnt")} वायरिंग कटी / जली &nbsp;
              {chkBox(cChk.electrical === "Plug / Earthing Checked")} प्लग / अर्थिंग चेक
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: "bold" }}>बॉडी एवं पेंट (Body &amp; Paint):</td>
            <td>
              {chkBox(cChk.bodyPaint === "OK")} सही &nbsp;
              {chkBox(cChk.bodyPaint === "Rusting")} जंग (Rusting) &nbsp;
              {chkBox(cChk.bodyPaint === "Welding Required")} टैंक में छेद / वेल्डिंग जरूरत &nbsp;
              {chkBox(cChk.bodyPaint === "Painting Required")} प्राइमर एवं पेंटिंग आवश्यक
            </td>
          </tr>
        </tbody>
      </table>

      <div className="js-sec-hdr-left">
        4. किए गए कार्य एवं बदले गए पार्ट्स (Work Done &amp; Spare Parts Used)
      </div>
      <table className="js-table" style={{ borderTop: "none", marginBottom: "5px" }}>
        <thead>
          <tr style={{ background: "rgba(248,250,252,0.7)", textAlign: "center" }}>
            <th style={{ width: "8%" }}>क्र. सं.</th>
            <th style={{ width: "54%" }}>पार्ट / कार्य का विवरण (Description)</th>
            <th style={{ width: "10%" }}>मात्रा (Qty)</th>
            <th style={{ width: "14%" }}>दर (Rate ₹)</th>
            <th style={{ width: "14%" }}>कुल राशि (Amount)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const amt =
              r.qty !== "" && r.rate !== ""
                ? (parseFloat(r.qty) || 0) * (parseFloat(r.rate) || 0)
                : null;
            return (
              <tr key={i}>
                <td style={{ textAlign: "center" }}>{i + 1}.</td>
                <td>{r.desc}</td>
                <td style={{ textAlign: "center" }}>{r.qty !== "" ? r.qty : ""}</td>
                <td style={{ textAlign: "right" }}>
                  {r.rate !== "" ? `₹${Number(r.rate).toFixed(2)}` : ""}
                </td>
                <td style={{ textAlign: "right" }}>
                  {amt !== null ? `₹${amt.toFixed(2)}` : ""}
                </td>
              </tr>
            );
          })}
          <tr>
            <td colSpan="4" style={{ textAlign: "right", fontWeight: "bold" }}>
              कुल राशि (Total Amount):
            </td>
            <td style={{ textAlign: "right", fontWeight: "bold" }}>
              ₹{totalBillVal.toFixed(2)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="js-sec-hdr-left">
        5. टेक्नीशियन एवं ग्राहक हस्ताक्षर (Sign-Off)
      </div>
      <table className="js-table" style={{ borderTop: "none" }}>
        <tbody>
          <tr>
            <td colSpan="2">
              <strong>ग्राहक की टिप्पणी (Remarks):</strong> {job.feedback || ""} |{" "}
              <strong>स्टेटस:</strong> {job.status}
            </td>
          </tr>
          <tr>
            <td style={{ width: "50%", height: "62px", verticalAlign: "bottom" }}>
              <div>
                <strong>टेक्नीशियन:</strong> {job.staffName || ""}
              </div>
              <div style={{ marginTop: "18px", fontWeight: "bold" }}>
                टेक्नीशियन का नाम एवं हस्ताक्षर
              </div>
            </td>
            <td style={{ width: "50%", height: "62px", verticalAlign: "bottom" }}>
              {job.signatureURL && (
                <img
                  src={job.signatureURL}
                  alt="Sign"
                  style={{ maxHeight: "42px", display: "block", marginBottom: "4px" }}
                />
              )}
              <div style={{ fontWeight: "bold" }}>
                ग्राहक / साइट इंचार्ज के हस्ताक्षर एवं मुहर
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

// ==========================================
// 2. PRINTABLE JOB SHEET WRAPPER (1-PAGE A4 FIT)
// ==========================================
const PrintableJobSheet = ({ job, onClose }) => {
  const [pdfSaving, setPdfSaving] = useState(false);
  const downloadJobPdf = async () => {
    if (pdfSaving) return;
    const sheet = document.getElementById("printable-job-card");
    if (!sheet) { alert("Job Sheet नहीं मिली।"); return; }
    setPdfSaving(true);
    try {
      // Wait for QR and other images before capturing the PDF.
      await Promise.all(Array.from(sheet.querySelectorAll("img")).map(img =>
        img.complete ? Promise.resolve() : new Promise(resolve => {
          img.addEventListener("load", resolve, {once:true});
          img.addEventListener("error", resolve, {once:true});
        })
      ));
      const mod = await import("html2pdf.js");
      const html2pdf = mod.default || mod;
      const filename = String(job.jobSheetNo || job.uniqueId || "MQS_Job_Sheet")
        .replace(/[^a-zA-Z0-9_-]/g, "_") + ".pdf";
      await html2pdf().set({
        margin: [5,5,5,5], filename,
        image: {type:"jpeg",quality:0.96},
        html2canvas: {scale:2,useCORS:true,backgroundColor:"#ffffff",scrollY:0},
        jsPDF: {unit:"mm",format:"a4",orientation:"portrait"},
        pagebreak: {mode:["css","legacy"]}
      }).from(sheet).save();
    } catch (error) {
      console.error("PDF download error:",error);
      alert("PDF सेव नहीं हुई: " + (error.message || error));
    } finally { setPdfSaving(false); }
  };
  if (!job) return null;

  const theme = getJobCardVisualState(job);

  const isWaterCoolerJob = checkIsWaterCooler(job.productType, job.product);
  const isAirCoolerJob =
    !isWaterCoolerJob &&
    (job.productType === "Cooler" ||
      String(job.product || "").toLowerCase().includes("cooler"));

  const isFridgeOrWCJob = checkIsFridgeOrWaterCooler(
    job.productType,
    job.product
  );
  const isSinglePhaseJob = checkIsSinglePhase(job.productType, job.product);

  const calculatedPartsTotal = Array.isArray(job.usedParts)
    ? job.usedParts.reduce(
        (sum, p) => sum + (parseFloat(p.qty) || 0) * (parseFloat(p.amount) || 0),
        0
      )
    : 0;

  const serviceChargeVal = parseFloat(job.serviceCharge || job.rate) || 0;
  const totalBillVal =
    typeof job.totalAmount === "number"
      ? job.totalAmount
      : calculatedPartsTotal + serviceChargeVal;

  return (
    <div
      style={{
        background: "#fff",
        padding: "12px",
        borderRadius: "8px",
        border: "1px solid #cbd5e1",
        marginBottom: "15px",
      }}
    >
      <style>{`
        @page {
          size: A4 portrait;
          margin: 6mm;
        }
        @media print {
          html, body {
            width: 210mm;
            height: 297mm;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden;
          }
          #printable-job-card, #printable-job-card * {
            visibility: visible;
          }
          #printable-job-card {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            box-sizing: border-box;
            margin: 0 !important;
            padding: 6mm !important;
            border: 1.5px solid #000 !important;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            page-break-after: avoid;
            page-break-inside: avoid;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
        }
        .print-sheet-wrapper {
          border: 1.5px solid #000;
          padding: 10px;
          box-sizing: border-box;
          width: 100%;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .js-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
          line-height: 1.3;
          color: #000000;
        }
        .js-table td, .js-table th {
          border: 1px solid #000;
          padding: 5px 7px;
          vertical-align: top;
          color: #000000;
        }
        .js-bold {
          font-weight: bold;
          color: #000000;
        }
        .js-sec-hdr {
          background: rgba(241, 245, 249, 0.75);
          font-weight: bold;
          text-align: center;
          letter-spacing: 0.3px;
          color: #000000;
        }
        .js-sec-hdr-left {
          background: rgba(241, 245, 249, 0.75);
          border: 1px solid #000;
          padding: 4px 7px;
          font-weight: bold;
          font-size: 11px;
          color: #000000;
        }
        .faint-label {
          font-size: 9px;
          color: #334155;
          font-weight: normal;
          margin-right: 4px;
        }
      `}</style>

      <div
        className="no-print"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "10px",
          flexWrap: "wrap",
          gap: "6px",
        }}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "6px 12px",
              background: "#64748b",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "12px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            ← वापस जाएं
          </button>
        )}
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" onClick={() => window.print()}
            style={{padding:"6px 12px",background:"#166534",color:"white",border:"none",borderRadius:"4px",fontWeight:"bold",cursor:"pointer"}}>
            🖨️ Print
          </button>
          <button
            type="button"
            onClick={downloadJobPdf}
            disabled={pdfSaving}
            style={{
              padding: "6px 12px",
              background: "#0284c7",
              color: "#fff",
              border: "none",
              borderRadius: "4px",
              fontSize: "12px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            {pdfSaving ? "PDF बन रही है…" : "⬇ Download Job Sheet PDF"}
          </button>

        </div>
      </div>

      {isAirCoolerJob ? (
        <CoolerPrintableJobSheet job={job} />
      ) : (
        <div
          id="printable-job-card"
          className="print-sheet-wrapper"
          style={{
            backgroundColor: theme.pageBg,
            color: theme.textColor,
          }}
        >
          {theme.type !== "completed" && theme.pendingByName && (
            <div
              style={{
                backgroundColor: theme.bannerBg,
                color: theme.bannerText,
                padding: "4px 8px",
                fontWeight: "bold",
                fontSize: "11px",
                marginBottom: "6px",
                borderRadius: "4px",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span>⏳ Pending by: {theme.pendingByName}</span>
              <span>
                {theme.type === "partPending" ? "PART PENDING" : "PENDING"}
              </span>
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingBottom: "8px",
              borderBottom: "1.5px solid #000",
            }}
          >
            <div>
              <AppCubeLogo size={58} />
            </div>
            <div
              style={{
                fontSize: "13px",
                fontWeight: "bold",
                letterSpacing: "1px",
                border: theme.headerBorder,
                padding: "4px 10px",
                backgroundColor: theme.headerBg,
                color: theme.headerText,
                borderRadius: "4px",
              }}
            >
              SERVICE JOB SHEET
            </div>
            {job.uniqueId ? (
              <div style={{display:"flex",alignItems:"center",flexShrink:0}}>
                <MachineQR uniqueId={job.uniqueId} />
              </div>
            ) : (
              <span style={{fontSize:"9px",color:"#64748b"}}>Unique ID उपलब्ध नहीं</span>
            )}
          </div>

          <table className="js-table" style={{ borderTop: "none" }}>
            <tbody>
              <tr>
                <td rowSpan="6" style={{ width: "55%", borderTop: "none" }}>
                  <div className="js-bold">CUSTOMER NAME :-</div>
                  <div style={{ marginBottom: "6px", minHeight: "15px" }}>
                    {job.customerName}
                  </div>
                  <div className="js-bold">MOBILE :-</div>
                  <div style={{ marginBottom: "6px", minHeight: "15px" }}>
                    {job.customerPhone}
                  </div>
                  <div className="js-bold">ADDRESS :-</div>
                  <div style={{ minHeight: "22px" }}>{job.customerAddress}</div>
                </td>
                <td style={{ width: "18%", borderTop: "none" }} className="js-bold">
                  JOB NO.
                </td>
                <td
                  style={{ width: "27%", fontWeight: "bold", borderTop: "none" }}
                >
                  {job.jobSheetNo}
                </td>
              </tr>
              <tr>
                <td className="js-bold">BILL NO.</td>
                <td>{job.billNo && job.billNo !== "-" ? job.billNo : ""}</td>
              </tr>
              <tr>
                <td className="js-bold">AMC DATE</td>
                <td>{job.amcDate && job.amcDate !== "-" ? job.amcDate : ""}</td>
              </tr>
              <tr>
                <td className="js-bold">DATE IN</td>
                <td>{job.date || ""}</td>
              </tr>
              <tr>
                <td className="js-bold">DATE OUT</td>
                <td>{job.status === "Completed" ? job.date : ""}</td>
              </tr>
              <tr>
                <td className="js-bold">PRODUCT</td>
                <td>{job.productType || job.product}</td>
              </tr>
            </tbody>
          </table>

          {isFridgeOrWCJob ? (
            <>
              <table className="js-table" style={{ borderTop: "none" }}>
                <tbody>
                  <tr>
                    <td
                      colSpan="4"
                      style={{
                        borderTop: "none",
                        background: "rgba(250,250,250,0.65)",
                      }}
                    >
                      <span className="js-bold">FAULT / PROBLEM DETAILS :- </span>
                      <span>{job.faultDetails || job.desc || ""}</span>
                    </td>
                  </tr>
                  <tr className="js-sec-hdr">
                    <td colSpan="4">
                      {isWaterCoolerJob
                        ? "WATER COOLER TECHNICAL DETAILS"
                        : "DEEP FREEZER / REFRIGERATOR TECHNICAL DETAILS"}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ width: "25%" }} className="js-bold">
                      UNIT MODEL NO.
                    </td>
                    <td style={{ width: "25%" }}>
                      {job.unitModel && job.unitModel !== "-"
                        ? job.unitModel
                        : ""}
                    </td>
                    <td style={{ width: "25%" }} className="js-bold">
                      UNIT SERIAL NO.
                    </td>
                    <td style={{ width: "25%" }}>
                      {job.unitSerial && job.unitSerial !== "-"
                        ? job.unitSerial
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">UNIT CAPACITY (IN LITRES)</td>
                    <td>
                      {job.unitCapacity && job.unitCapacity !== "-"
                        ? job.unitCapacity
                        : ""}
                    </td>
                    <td className="js-bold">CONDENSER IN / OUT</td>
                    <td>
                      {job.condenserInOut && job.condenserInOut !== "-"
                        ? job.condenserInOut
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">COMPRESSOR MODEL NO.</td>
                    <td>
                      {job.compressorModel && job.compressorModel !== "-"
                        ? job.compressorModel
                        : ""}
                    </td>
                    <td className="js-bold">COMPRESSOR SERIAL NO.</td>
                    <td>
                      {job.compressorSerial && job.compressorSerial !== "-"
                        ? job.compressorSerial
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">COMPRESSOR AMPERE</td>
                    <td>
                      {job.compressorAmpere && job.compressorAmpere !== "-"
                        ? job.compressorAmpere
                        : ""}
                    </td>
                    <td className="js-bold">UNIT AMPERE</td>
                    <td>
                      {job.ampere && job.ampere !== "-" ? job.ampere : ""}
                    </td>
                  </tr>

                  {isWaterCoolerJob && (
                    <>
                      <tr>
                        <td className="js-bold">TANK SIZE (LITRES)</td>
                        <td>
                          {job.wcTankSize && job.wcTankSize !== "-"
                            ? job.wcTankSize
                            : ""}
                        </td>
                        <td className="js-bold">NUMBER OF TAPS (टोटी)</td>
                        <td>
                          {job.wcTapCount && job.wcTapCount !== "-"
                            ? job.wcTapCount
                            : ""}
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">WATER OVERFLOW SYSTEM</td>
                        <td>
                          {job.wcOverflowType && job.wcOverflowType !== "-"
                            ? job.wcOverflowType
                            : ""}
                        </td>
                        <td className="js-bold">CONDENSING COIL SIZE</td>
                        <td>
                          {job.wcCondensingCoilSize &&
                          job.wcCondensingCoilSize !== "-"
                            ? job.wcCondensingCoilSize
                            : ""}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              <table
                className="js-table"
                style={{ borderTop: "none", flex: 1 }}
              >
                <tbody>
                  <tr className="js-sec-hdr">
                    <td style={{ width: "82%", borderTop: "none" }}>
                      WORK / ACTION TAKEN AND USE PART
                    </td>
                    <td style={{ width: "18%", borderTop: "none" }}>RATE</td>
                  </tr>
                  <tr>
                    <td style={{ height: "110px" }}>
                      <div>1. {job.desc || ""}</div>
                      {Array.isArray(job.usedParts) && job.usedParts.length > 0 ? (
                        job.usedParts.map((p, i) => {
                          const q = parseFloat(p.qty) || 0;
                          const a = parseFloat(p.amount) || 0;
                          return (
                            <div key={i} style={{ marginTop: "4px" }}>
                              {i + 2}. {p.partName || "Part"} (Qty: {q} × ₹{a})
                            </div>
                          );
                        })
                      ) : (
                        job.sparePartName &&
                        job.sparePartName !== "-" && (
                          <div style={{ marginTop: "4px" }}>
                            2. Part ({job.sparePartOption}): {job.sparePartName}{" "}
                            {job.sparePartModel && job.sparePartModel !== "-"
                              ? `(${job.sparePartModel})`
                              : ""}
                          </div>
                        )
                      )}
                      <PartPhotoEvidence job={job} />
                      <MachinePhotoEvidence job={job} />
                      {serviceChargeVal > 0 && (
                        <div style={{ marginTop: "4px" }}>
                          <strong>Service Charge:</strong> ₹
                          {serviceChargeVal.toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td>
                      {Array.isArray(job.usedParts) &&
                        job.usedParts.length > 0 &&
                        job.usedParts.map((p, i) => {
                          const rowAmt =
                            (parseFloat(p.qty) || 0) *
                            (parseFloat(p.amount) || 0);
                          return <div key={i}>₹{rowAmt.toFixed(2)}</div>;
                        })}
                      {totalBillVal > 0 && (
                        <div
                          style={{
                            marginTop: "6px",
                            borderTop: "1px solid #000",
                            paddingTop: "3px",
                            fontWeight: "bold",
                          }}
                        >
                          Total: ₹{totalBillVal.toFixed(2)}
                        </div>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="js-table" style={{ borderTop: "none" }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%", borderTop: "none" }}>
                      <div style={{ marginBottom: "8px" }}>
                        <strong>TECHNICIAN:</strong> {job.staffName || ""}
                      </div>
                      <div style={{ marginBottom: "8px" }}>
                        <strong>STATUS:</strong> {job.status}
                      </div>
                      <div>
                        <strong>REMARK:</strong>{" "}
                        {job.feedback && job.feedback !== "-"
                          ? job.feedback
                          : ""}
                      </div>
                    </td>
                    <td style={{ width: "50%", borderTop: "none" }}>
                      <div className="js-bold">CUSTOMER SIGNATURE</div>
                      {job.signatureURL ? (
                        <div style={{ margin: "6px 0" }}>
                          <img
                            src={job.signatureURL}
                            alt="Customer Signature"
                            style={{
                              maxHeight: "65px",
                              maxWidth: "100%",
                              objectFit: "contain",
                            }}
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            height: "55px",
                            borderBottom: "1px dashed #64748b",
                            margin: "6px 0",
                          }}
                        ></div>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <>
              <table className="js-table" style={{ borderTop: "none" }}>
                <tbody>
                  <tr>
                    <td
                      rowSpan="3"
                      style={{
                        width: "45%",
                        borderTop: "none",
                        verticalAlign: "top",
                        background: "rgba(250,250,250,0.65)",
                      }}
                    >
                      <div
                        className="js-bold"
                        style={{
                          borderBottom: "1px solid #94a3b8",
                          paddingBottom: "3px",
                          marginBottom: "4px",
                        }}
                      >
                        FAULT / PROBLEM DETAILS :-
                      </div>
                      <div style={{ fontSize: "11px", lineHeight: "1.35" }}>
                        {job.faultDetails || job.desc || ""}
                      </div>
                    </td>
                    <td
                      style={{
                        width: "18%",
                        verticalAlign: "middle",
                        textAlign: "center",
                        borderTop: "none",
                      }}
                      className="js-bold"
                    >
                      INDOOR
                    </td>
                    <td style={{ width: "37%", padding: 0, borderTop: "none" }}>
                      <div
                        style={{
                          borderBottom: "1px solid #000",
                          padding: "4px 6px",
                          textAlign: "left",
                        }}
                      >
                        <span className="faint-label">Model:</span>
                        <span>
                          {job.indoorModel && job.indoorModel !== "-"
                            ? job.indoorModel
                            : ""}
                        </span>
                      </div>
                      <div style={{ padding: "4px 6px", textAlign: "left" }}>
                        <span className="faint-label">Serial:</span>
                        <span>
                          {job.indoorSerial && job.indoorSerial !== "-"
                            ? job.indoorSerial
                            : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td
                      style={{ verticalAlign: "middle", textAlign: "center" }}
                      className="js-bold"
                    >
                      OUT DOOR
                    </td>
                    <td style={{ padding: 0 }}>
                      <div
                        style={{
                          borderBottom: "1px solid #000",
                          padding: "4px 6px",
                          textAlign: "left",
                        }}
                      >
                        <span className="faint-label">Model:</span>
                        <span>
                          {job.outdoorModel && job.outdoorModel !== "-"
                            ? job.outdoorModel
                            : ""}
                        </span>
                      </div>
                      <div style={{ padding: "4px 6px", textAlign: "left" }}>
                        <span className="faint-label">Serial:</span>
                        <span>
                          {job.outdoorSerial && job.outdoorSerial !== "-"
                            ? job.outdoorSerial
                            : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td
                      style={{ verticalAlign: "middle", textAlign: "center" }}
                      className="js-bold"
                    >
                      COMPRESSOR
                    </td>
                    <td style={{ padding: 0 }}>
                      <div
                        style={{
                          borderBottom: "1px solid #000",
                          padding: "4px 6px",
                          textAlign: "left",
                        }}
                      >
                        <span className="faint-label">Model:</span>
                        <span>
                          {job.compressorModel && job.compressorModel !== "-"
                            ? job.compressorModel
                            : ""}
                        </span>
                      </div>
                      <div style={{ padding: "4px 6px", textAlign: "left" }}>
                        <span className="faint-label">Serial:</span>
                        <span>
                          {job.compressorSerial && job.compressorSerial !== "-"
                            ? job.compressorSerial
                            : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table
                className="js-table"
                style={{ borderTop: "none", flex: 1 }}
              >
                <tbody>
                  <tr className="js-sec-hdr">
                    <td style={{ width: "82%", borderTop: "none" }}>
                      WORK / ACTION TAKEN AND USE PART
                    </td>
                    <td style={{ width: "18%", borderTop: "none" }}>RATE</td>
                  </tr>
                  <tr>
                    <td style={{ height: "75px" }}>
                      <div>1. {job.desc || ""}</div>
                      {Array.isArray(job.usedParts) && job.usedParts.length > 0 ? (
                        job.usedParts.map((p, i) => {
                          const q = parseFloat(p.qty) || 0;
                          const a = parseFloat(p.amount) || 0;
                          return (
                            <div key={i} style={{ marginTop: "3px" }}>
                              {i + 2}. {p.partName || "Part"} (Qty: {q} × ₹{a})
                            </div>
                          );
                        })
                      ) : (
                        job.sparePartName &&
                        job.sparePartName !== "-" && (
                          <div style={{ marginTop: "4px" }}>
                            2. Part ({job.sparePartOption}): {job.sparePartName}{" "}
                            {job.sparePartModel && job.sparePartModel !== "-"
                              ? `(${job.sparePartModel})`
                              : ""}
                          </div>
                        )
                      )}
                      <PartPhotoEvidence job={job} />
                      <MachinePhotoEvidence job={job} />
                      {serviceChargeVal > 0 && (
                        <div style={{ marginTop: "3px" }}>
                          <strong>Service Charge:</strong> ₹
                          {serviceChargeVal.toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td>
                      {Array.isArray(job.usedParts) &&
                        job.usedParts.length > 0 &&
                        job.usedParts.map((p, i) => {
                          const rowAmt =
                            (parseFloat(p.qty) || 0) *
                            (parseFloat(p.amount) || 0);
                          return <div key={i}>₹{rowAmt.toFixed(2)}</div>;
                        })}
                      {totalBillVal > 0 && (
                        <div
                          style={{
                            marginTop: "6px",
                            borderTop: "1px solid #000",
                            paddingTop: "2px",
                            fontWeight: "bold",
                          }}
                        >
                          Total: ₹{totalBillVal.toFixed(2)}
                        </div>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="js-table" style={{ borderTop: "none" }}>
                <tbody>
                  <tr>
                    <td
                      style={{ width: "30%", borderTop: "none" }}
                      className="js-bold"
                    >
                      FILTER CLEAN
                    </td>
                    <td style={{ width: "15%", borderTop: "none" }}>
                      {job.filterClean && job.filterClean !== "-"
                        ? job.filterClean
                        : ""}
                    </td>
                    <td
                      rowSpan="2"
                      style={{
                        width: "18%",
                        verticalAlign: "middle",
                        textAlign: "center",
                        borderTop: "none",
                      }}
                      className="js-bold"
                    >
                      IN-DOOR
                      <br />
                      MOTOR
                    </td>
                    <td
                      style={{ width: "37%", padding: 0, borderTop: "none" }}
                      rowSpan="2"
                    >
                      <div
                        style={{
                          borderBottom: "1px solid #000",
                          padding: "4px 6px",
                          textAlign: "left",
                        }}
                      >
                        <span className="faint-label">Model:</span>
                        <span>
                          {job.indoorMotorModel && job.indoorMotorModel !== "-"
                            ? job.indoorMotorModel
                            : ""}
                        </span>
                      </div>
                      <div style={{ padding: "4px 6px", textAlign: "left" }}>
                        <span className="faint-label">Serial:</span>
                        <span>
                          {job.indoorMotorSerial &&
                          job.indoorMotorSerial !== "-"
                            ? job.indoorMotorSerial
                            : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">STAND TYPE</td>
                    <td>
                      {job.standType && job.standType !== "-"
                        ? job.standType
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">SWING / FLAPPER</td>
                    <td>
                      {job.swingFlapper && job.swingFlapper !== "-"
                        ? job.swingFlapper
                        : ""}
                    </td>
                    <td
                      rowSpan="2"
                      style={{ verticalAlign: "middle", textAlign: "center" }}
                      className="js-bold"
                    >
                      OUT-DOOR
                      <br />
                      MOTOR
                    </td>
                    <td rowSpan="2" style={{ padding: 0 }}>
                      <div
                        style={{
                          borderBottom: "1px solid #000",
                          padding: "4px 6px",
                          textAlign: "left",
                        }}
                      >
                        <span className="faint-label">Model:</span>
                        <span>
                          {job.outdoorMotorModel &&
                          job.outdoorMotorModel !== "-"
                            ? job.outdoorMotorModel
                            : ""}
                        </span>
                      </div>
                      <div style={{ padding: "4px 6px", textAlign: "left" }}>
                        <span className="faint-label">Serial:</span>
                        <span>
                          {job.outdoorMotorSerial &&
                          job.outdoorMotorSerial !== "-"
                            ? job.outdoorMotorSerial
                            : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">STABILIZER</td>
                    <td>
                      {job.stabilizer && job.stabilizer !== "-"
                        ? job.stabilizer
                        : ""}
                    </td>
                  </tr>

                  {isSinglePhaseJob ? (
                    <>
                      <tr>
                        <td className="js-bold">REMOTE</td>
                        <td>
                          {job.remoteStatus && job.remoteStatus !== "-"
                            ? job.remoteStatus
                            : ""}
                        </td>
                        <td colSpan="2" style={{ padding: "4px 6px" }}>
                          <strong>POWER SUPPLY:</strong> Single Phase (1-Phase)
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">ROOM TEMP.</td>
                        <td>
                          {job.roomTemp && job.roomTemp !== "-"
                            ? job.roomTemp
                            : ""}
                        </td>
                        <td colSpan="2" style={{ padding: "4px 6px" }}>
                          <strong>TECHNICIAN:</strong> {job.staffName || ""} |{" "}
                          <strong>STATUS:</strong> {job.status}
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">VOLTAGE</td>
                        <td>
                          {job.voltage && job.voltage !== "-" ? job.voltage : ""}
                        </td>
                        <td colSpan="2" rowSpan="9" style={{ padding: "6px" }}>
                          <div className="js-bold">CUSTOMER SIGN &amp; REMARK</div>
                          {job.signatureURL ? (
                            <div
                              style={{
                                margin: "6px 0",
                                borderBottom: "1px dashed #64748b",
                                paddingBottom: "4px",
                              }}
                            >
                              <img
                                src={job.signatureURL}
                                alt="Customer Signature"
                                style={{
                                  maxHeight: "65px",
                                  maxWidth: "100%",
                                  objectFit: "contain",
                                }}
                              />
                            </div>
                          ) : (
                            <div
                              style={{
                                height: "45px",
                                borderBottom: "1px dashed #64748b",
                                margin: "6px 0",
                              }}
                            ></div>
                          )}
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>REMARK:</strong>{" "}
                            {job.feedback && job.feedback !== "-"
                              ? job.feedback
                              : ""}
                          </div>
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>MOBILE:</strong> {job.customerPhone}
                          </div>
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>DATE:</strong> {job.date}
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">UNIT AMPERE</td>
                        <td>
                          {job.ampere && job.ampere !== "-" ? job.ampere : ""}
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">COMPRESSOR AMPERE</td>
                        <td>
                          {job.compressorAmpere && job.compressorAmpere !== "-"
                            ? job.compressorAmpere
                            : ""}
                        </td>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr>
                        <td className="js-bold">REMOTE</td>
                        <td>
                          {job.remoteStatus && job.remoteStatus !== "-"
                            ? job.remoteStatus
                            : ""}
                        </td>
                        <td colSpan="2" style={{ padding: 0 }}>
                          <div style={{ display: "flex" }}>
                            <div
                              style={{
                                flex: 1,
                                borderRight: "1px solid #000",
                                padding: "4px 6px",
                              }}
                            >
                              <strong>R:</strong>{" "}
                              {job.phaseR && job.phaseR !== "-"
                                ? job.phaseR
                                : ""}
                            </div>
                            <div
                              style={{
                                flex: 1,
                                borderRight: "1px solid #000",
                                padding: "4px 6px",
                              }}
                            >
                              <strong>Y:</strong>{" "}
                              {job.phaseY && job.phaseY !== "-"
                                ? job.phaseY
                                : ""}
                            </div>
                            <div style={{ flex: 1, padding: "4px 6px" }}>
                              <strong>B:</strong>{" "}
                              {job.phaseB && job.phaseB !== "-"
                                ? job.phaseB
                                : ""}
                            </div>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">ROOM TEMP.</td>
                        <td>
                          {job.roomTemp && job.roomTemp !== "-"
                            ? job.roomTemp
                            : ""}
                        </td>
                        <td colSpan="2" style={{ padding: 0 }}>
                          <div style={{ display: "flex" }}>
                            <div
                              style={{
                                flex: 1,
                                borderRight: "1px solid #000",
                                padding: "4px 6px",
                              }}
                            >
                              <strong>R:</strong>{" "}
                              {job.ampR && job.ampR !== "-" ? job.ampR : ""}
                            </div>
                            <div
                              style={{
                                flex: 1,
                                borderRight: "1px solid #000",
                                padding: "4px 6px",
                              }}
                            >
                              <strong>Y:</strong>{" "}
                              {job.ampY && job.ampY !== "-" ? job.ampY : ""}
                            </div>
                            <div style={{ flex: 1, padding: "4px 6px" }}>
                              <strong>B:</strong>{" "}
                              {job.ampB && job.ampB !== "-" ? job.ampB : ""}
                            </div>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">VOLTAGE</td>
                        <td>
                          {job.voltage && job.voltage !== "-" ? job.voltage : ""}
                        </td>
                        <td colSpan="2" style={{ padding: "4px 6px" }}>
                          <strong>TECHNICIAN:</strong> {job.staffName || ""} |{" "}
                          <strong>STATUS:</strong> {job.status}
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">UNIT AMPERE</td>
                        <td>
                          {job.ampere && job.ampere !== "-" ? job.ampere : ""}
                        </td>
                        <td colSpan="2" rowSpan="8" style={{ padding: "6px" }}>
                          <div className="js-bold">CUSTOMER SIGN &amp; REMARK</div>
                          {job.signatureURL ? (
                            <div
                              style={{
                                margin: "6px 0",
                                borderBottom: "1px dashed #64748b",
                                paddingBottom: "4px",
                              }}
                            >
                              <img
                                src={job.signatureURL}
                                alt="Customer Signature"
                                style={{
                                  maxHeight: "65px",
                                  maxWidth: "100%",
                                  objectFit: "contain",
                                }}
                              />
                            </div>
                          ) : (
                            <div
                              style={{
                                height: "45px",
                                borderBottom: "1px dashed #64748b",
                                margin: "6px 0",
                              }}
                            ></div>
                          )}
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>REMARK:</strong>{" "}
                            {job.feedback && job.feedback !== "-"
                              ? job.feedback
                              : ""}
                          </div>
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>MOBILE:</strong> {job.customerPhone}
                          </div>
                          <div style={{ fontSize: "11px", marginTop: "4px" }}>
                            <strong>DATE:</strong> {job.date}
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="js-bold">COMPRESSOR AMPERE</td>
                        <td>
                          {job.compressorAmpere && job.compressorAmpere !== "-"
                            ? job.compressorAmpere
                            : ""}
                        </td>
                      </tr>
                    </>
                  )}

                  <tr>
                    <td className="js-bold">DRAIN WITH SIZE</td>
                    <td>
                      {job.drainSize && job.drainSize !== "-"
                        ? job.drainSize
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">COPPER PIPE SIZE</td>
                    <td>
                      {job.copperPipeSize && job.copperPipeSize !== "-"
                        ? job.copperPipeSize
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">OUTDOOR CLEAN</td>
                    <td>
                      {job.outdoorClean && job.outdoorClean !== "-"
                        ? job.outdoorClean
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">SUCTION PRESSURE</td>
                    <td>
                      {job.sectionPressure && job.sectionPressure !== "-"
                        ? job.sectionPressure
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">WIRE SIZE &amp; CORE</td>
                    <td>
                      {job.wireSizeCore && job.wireSizeCore !== "-"
                        ? job.wireSizeCore
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td className="js-bold">INSULATION</td>
                    <td>
                      {job.insulation && job.insulation !== "-"
                        ? job.insulation
                        : ""}
                    </td>
                  </tr>
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      {Array.isArray(job.sitePhotoUrls) && job.sitePhotoUrls.length > 0 && (
        <div
          className="no-print"
          style={{
            padding: "8px",
            border: "1px solid #cbd5e1",
            borderTop: "none",
            background: "#fff",
          }}
        >
          <div style={{ fontSize: "11px", fontWeight: "bold", marginBottom: "6px" }}>
            SITE &amp; PART PHOTOS:
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {job.sitePhotoUrls.map((url, idx) => (
              <img
                key={idx}
                src={url}
                alt={`Site ${idx + 1}`}
                style={{
                  width: "80px",
                  height: "80px",
                  objectFit: "cover",
                  border: "1px solid #334155",
                  borderRadius: "4px",
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ==========================================
// 3. MAIN APPLICATION COMPONENT
// ==========================================
export default function App() {
  const [activeTab, setActiveTab] = useState("home");
  const [jobSheets, setJobSheets] = useState([]);
  const [savingJob, setSavingJob] = useState(false);
  const [jobSaveProgress, setJobSaveProgress] = useState("");
  const [backgroundSaveStatus, setBackgroundSaveStatus] = useState("");
  const [loginLogs, setLoginLogs] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [registeredStaff, setRegisteredStaff] = useState([]);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffProducts, setNewStaffProducts] = useState([]);
  const [editingStaffProducts, setEditingStaffProducts] = useState(null);
  const [instaWebhookInput, setInstaWebhookInput] = useState(
    () => localStorage.getItem("hrs_instagram_webhook_url") || ""
  );
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const [spareStock, setSpareStock] = useState([
    {
      name: "Compressor 1.5 Ton",
      qty: "5",
      desc: "Rotary Compressor",
      rate: "6500",
    },
    {
      name: "AC Capacitor 36 MFD",
      qty: "12",
      desc: "Dual Run Capacitor",
      rate: "450",
    },
  ]);

  const [custPhone, setCustPhone] = useState("");
  const [custLoggedIn, setCustLoggedIn] = useState(false);
  const [customerLoginByUid, setCustomerLoginByUid] = useState(false);
  const [custNameInput, setCustNameInput] = useState("");
  const [custAddressInput, setCustAddressInput] = useState("");
  const [categoryType, setCategoryType] = useState("HVAC & Refrigeration");
  const [productType, setProductType] = useState("Split AC");
  const [problemDesc, setProblemDesc] = useState("");
  const [custPhotos, setCustPhotos] = useState([]);
  const [customerMachineLookup, setCustomerMachineLookup] = useState("");
  const [customerFoundMachine, setCustomerFoundMachine] = useState(null);
  const [customerLookupStatus, setCustomerLookupStatus] = useState("");
  const [customerLookupBusy, setCustomerLookupBusy] = useState(false);
  // Unique ID selects a MACHINE, not a previous job: complaints are separate events.
  const lookupCustomerMachine = async () => {
    const id = customerMachineLookup.trim().toUpperCase();
    if (!id) { setCustomerLookupStatus("कृपया मशीन Unique ID डालें।"); return; }
    setCustomerLookupBusy(true);
    setCustomerLookupStatus("मशीन खोजी जा रही है…");
    setCustomerFoundMachine(null);
    try {
      const snap = await getDoc(doc(db, "machine_master", id));
      if (!snap.exists()) { setCustomerLookupStatus("इस Unique ID की मशीन नहीं मिली। नंबर जाँचें।"); return; }
      const machine = { ...snap.data(), uniqueId: snap.id };
      setCustomerFoundMachine(machine);
      setCustNameInput(machine.customerName || machine.companyName || "");
      setCustAddressInput(machine.address || machine.customerAddress || "");
      if (machine.categoryType) setCategoryType(machine.categoryType);
      if (machine.productType) setProductType(machine.productType);
      setCustomerLookupStatus("✅ मशीन मिल गई। अब केवल समस्या लिखें और जरूरत हो तो फोटो जोड़ें।");
    } catch (err) { setCustomerLookupStatus("खोज नहीं हो पाई: " + (err?.message || String(err))); }
    finally { setCustomerLookupBusy(false); }
  };

  const handleCustPhotoChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const previews = files.map((file) => ({
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
      uploadedUrl: "",
    }));

    setCustPhotos((prev) => [...prev, ...previews]);

    previews.forEach(async (item) => {
      try {
        const compressedBlob = await compressImage(item.file);
        const storageRef = ref(
          storage,
          `complaint_photos/${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${item.name}`
        );
        await uploadBytesResumable(storageRef, compressedBlob);
        const downloadUrl = await getDownloadURL(storageRef);

        setCustPhotos((prev) =>
          prev.map((p) =>
            p.previewUrl === item.previewUrl
              ? { ...p, uploadedUrl: downloadUrl }
              : p
          )
        );
      } catch (err) {
        console.error("Background photo upload error:", err);
      }
    });
  };

  const savedStaffSession = (() => {
    try {
      return JSON.parse(localStorage.getItem("mq_active_staff_session") || "null");
    } catch {
      return null;
    }
  })();

  const [staffPhoneInput, setStaffPhoneInput] = useState(
    savedStaffSession?.phone || ""
  );
  const [otpStep, setOtpStep] = useState(1);
  const [enteredOtp, setEnteredOtp] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [staffLoggedIn, setStaffLoggedIn] = useState(Boolean(savedStaffSession));
  const [currentStaffName, setCurrentStaffName] = useState(
    savedStaffSession?.name || ""
  );
  const [isAuthorizedStaff, setIsAuthorizedStaff] = useState(
    savedStaffSession ? Boolean(savedStaffSession.isAuthorized) : false
  );
  const [staffGpsLocation, setStaffGpsLocation] = useState("Fetching GPS...");
  const [staffSubTab, setStaffSubTab] = useState("menu");
  const [manqubeHelpOpen, setManqubeHelpOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);

  const [slideIndex, setSlideIndex] = useState(0);
  const [checkpointStage, setCheckpointStage] = useState(null);

  const [adminUser, setAdminUser] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [adminLoggedIn, setAdminLoggedIn] = useState(false);
  const [adminMainTab, setAdminMainTab] = useState("menu");
  const [masterRecords, setMasterRecords] = useState([]);
  const [masterSaving, setMasterSaving] = useState("");
  const [masterNotice, setMasterNotice] = useState("");
  const [masterSearch, setMasterSearch] = useState("");
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "machine_master"), (snap) => {
      setMasterRecords(snap.docs.map((d) => ({...d.data(), uniqueId: d.id})));
    }, (err) => console.warn("Machine master sync:", err.message));
    return () => unsub();
  }, []);
  // Permanent ID: customer/company initial + area initial + product initial +
  // two capacity digits + a two-digit serial (01, 02, ...).
  const idInitial = value => {
    const name = String(value || "").trim();
    return name.match(/[A-Za-z]/)?.[0]?.toUpperCase() || "";
  };
  // First three Latin letters of the customer/company name. Spaces and punctuation are ignored.
  const idCustomerCode = value => String(value || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  const machineIdPrefix = (job, capacityInput = "") => {
    const company = job.companyName || job.company || job.customerName;
    const area = job.area || job.areaName || job.locality || job.customerArea ||
      (String(job.customerAddress || job.address || "").split(",").map(x=>x.trim()).find(x=>/[A-Za-z]/.test(x)) || "");
    // Use the selected product / sub-option, never the broad service category.
    const product = job.subOption || job.productName || job.subCategory || job.productType || job.product || "";
    const capacity = String(capacityInput || job.capacity || job.unitCapacity || job.coolerCapacity || "").trim();
    const digits = capacity.match(/\d+/)?.[0] || "";
    if (idCustomerCode(company).length !== 3 || !idInitial(area) || !idInitial(product)) return "";
    return idCustomerCode(company) + idInitial(area) + idInitial(product) +
      (digits ? digits.padStart(2,"0").slice(0,2) : "--");
  };
  // Automatically allocate or reuse a machine ID when a staff Job Sheet is saved.
  // Firestore transaction protects the sequence when several staff save simultaneously.
  const attachMachineIdentity = async (record) => {
    const complaintNo = String(record.jobSheetNo || "").trim();
    if (!complaintNo) throw new Error("Job Sheet नंबर उपलब्ध नहीं है");
    const prefix = machineIdPrefix({
      ...record,
      companyName: record.companyName || record.customerName,
      area: record.area || record.customerAddress,
      subOption: record.subOption || record.productType || record.product,
      capacity: record.capacity || record.unitCapacity || record.coolerSpec?.capacity
    });
    const preferredId = String(record.uniqueId || "").trim().toUpperCase();
    return runTransaction(db, async tx => {
      const jobRef = doc(db, "jobs", complaintNo);
      const linkRef = doc(db, "machine_job_links", complaintNo);
      const jobSnap = await tx.get(jobRef);
      const linkSnap = await tx.get(linkRef);
      const savedId = linkSnap.exists() ? linkSnap.data().uniqueId : jobSnap.data()?.uniqueId;
      const uniqueId = savedId || preferredId;
      if (uniqueId) {
        const masterRef = doc(db, "machine_master", uniqueId);
        const masterSnap = await tx.get(masterRef);
        if (!masterSnap.exists()) throw new Error("Unique ID का मास्टर रिकॉर्ड नहीं मिला: " + uniqueId);
        const merged = {...record, uniqueId, qrValue: uniqueId};
        tx.set(jobRef, merged, {merge:true});
        tx.set(linkRef, {uniqueId,sourceJobSheetNo:complaintNo,updatedAt:serverTimestamp()}, {merge:true});
        tx.set(masterRef, {
          customerName:record.customerName||"",mobile:record.customerPhone||"",
          address:record.customerAddress||"",lastJobSheetNo:complaintNo,
          ...(Object.keys(record.machinePhotoUrls || {}).length ? {machinePhotoUrls: record.machinePhotoUrls} : {}),
          updatedAt:serverTimestamp()
        }, {merge:true});
        return merged;
      }
      if (!prefix) throw new Error("ग्राहक/कंपनी के 3 अंग्रेजी अक्षर, एरिया और प्रोडक्ट का नाम आवश्यक है।");
      const counterRef = doc(db, "machine_id_counters", prefix);
      const counterSnap = await tx.get(counterRef);
      const next = Number(counterSnap.exists() ? counterSnap.data().last || 0 : 0) + 1;
      const generated = prefix + String(next).padStart(2,"0");
      const masterRef = doc(db, "machine_master", generated);
      const existing = await tx.get(masterRef);
      if (existing.exists()) throw new Error("Unique ID टकरा गई, दोबारा सेव करें: " + generated);
      const merged = {...record, uniqueId:generated, qrValue:generated};
      tx.set(counterRef,{last:next},{merge:true});
      tx.set(masterRef,{
        uniqueId:generated,sourceJobSheetNo:complaintNo,lastJobSheetNo:complaintNo,
        companyName:record.companyName||record.customerName||"",
        area:record.area||record.customerAddress||"",
        productType:record.productType||"",categoryType:record.categoryType||"",
        capacity:record.unitCapacity||record.coolerSpec?.capacity||"",
        customerName:record.customerName||"",mobile:record.customerPhone||"",
        address:record.customerAddress||"",
        unitModel:record.unitModel||"",unitSerial:record.unitSerial||"",
        indoorModel:record.indoorModel||"",indoorSerial:record.indoorSerial||"",
        outdoorModel:record.outdoorModel||"",outdoorSerial:record.outdoorSerial||"",
        compressorModel:record.compressorModel||"",compressorSerial:record.compressorSerial||"",
        indoorMotorModel:record.indoorMotorModel||"",indoorMotorSerial:record.indoorMotorSerial||"",
        outdoorMotorModel:record.outdoorMotorModel||"",outdoorMotorSerial:record.outdoorMotorSerial||"",
        machinePhotoUrls: record.machinePhotoUrls || {},
        createdAt:serverTimestamp(),updatedAt:serverTimestamp()
      });
      tx.set(linkRef,{uniqueId:generated,sourceJobSheetNo:complaintNo,createdAt:serverTimestamp()});
      tx.set(jobRef,merged,{merge:true});
      return merged;
    });
  };

  const generateMachineId = async (job) => {
    if (!adminLoggedIn || job.status !== "Completed") return;
    const complaintNo = String(job.jobSheetNo || job.id || "").trim();
    if (!complaintNo) { setMasterNotice("Job Sheet नंबर नहीं मिला।"); return; }
    const company = String(job.companyName || job.company || job.customerName || "").trim();
    const area = String(job.area || job.areaName || job.locality || job.customerArea ||
      (String(job.customerAddress || "").split(",").map(x=>x.trim()).find(x=>/[A-Za-z]/.test(x)) || "")).trim();
    const product = String(job.subOption || job.productName || job.subCategory || job.productType || "").trim();
    const capacity = String(job.capacity || job.unitCapacity || job.coolerCapacity || "").trim();
    const prefix = machineIdPrefix({...job, companyName:company, area, subOption:product},capacity);
    if (!prefix) {
      setMasterNotice("कंपनी/ग्राहक के 3 अंग्रेजी अक्षर, एरिया या प्रोडक्ट का पहला अंग्रेजी अक्षर रिकॉर्ड में नहीं मिला। पहले Job Sheet में यह विवरण ठीक करें।");
      return;
    }
    setMasterSaving(complaintNo);
    try {
      const result = await runTransaction(db, async tx => {
        const linkRef = doc(db,"machine_job_links",complaintNo);
        const linkSnap = await tx.get(linkRef);
        if (linkSnap.exists()) return linkSnap.data().uniqueId;
        const counterRef = doc(db,"machine_id_counters",prefix);
        const counterSnap = await tx.get(counterRef);
        let next = (counterSnap.exists() ? Number(counterSnap.data().last || 0) : 0) + 1;
        // Protect existing legacy IDs under the same prefix during migration.
        const knownMax = masterRecords.reduce((max,r)=> {
          const match = String(r.uniqueId||"").match(new RegExp("^"+prefix+"(\\d+)$"));
          return match ? Math.max(max,Number(match[1])) : max;
        },0);
        next = Math.max(next,knownMax+1);
        const uniqueId = prefix + String(next).padStart(2,"0");
        const masterRef = doc(db,"machine_master",uniqueId);
        const existing = await tx.get(masterRef);
        if (existing.exists()) throw new Error("ID पहले से मौजूद है; दोबारा Generate करें।");
        const record = {
          uniqueId, sourceJobSheetNo:complaintNo, companyName:company, area, productType:product, capacity,
          customerName:job.customerName||"", mobile:job.customerPhone||"", address:job.customerAddress||"",
          categoryType:job.categoryType||"", unitModel:job.unitModel||"", unitSerial:job.unitSerial||"",
          indoorModel:job.indoorModel||"", indoorSerial:job.indoorSerial||"",
          outdoorModel:job.outdoorModel||"", outdoorSerial:job.outdoorSerial||"",
          compressorModel:job.compressorModel||"", compressorSerial:job.compressorSerial||"",
          indoorMotorModel:job.indoorMotorModel||"", indoorMotorSerial:job.indoorMotorSerial||"",
          outdoorMotorModel:job.outdoorMotorModel||"", outdoorMotorSerial:job.outdoorMotorSerial||"",
          updatedAt:serverTimestamp()
        };
        tx.set(masterRef,record);
        tx.set(linkRef,{uniqueId,sourceJobSheetNo:complaintNo,createdAt:serverTimestamp()});
        tx.set(counterRef,{last:next},{merge:true});
        return uniqueId;
      });
      setMasterNotice("Unique ID सेव हुई: " + result);
    } catch(err) {setMasterNotice("ID नहीं बनी: " + err.message);}
    finally {setMasterSaving("");}
  };
  const [amcRecords, setAmcRecords] = useState([]);
  const [amcTab, setAmcTab] = useState("list");
  const [amcCompany, setAmcCompany] = useState("");
  const [amcCategory, setAmcCategory] = useState("");
  const [amcSelectedId, setAmcSelectedId] = useState("");
  const [amcStart, setAmcStart] = useState("");
  const [amcEnd, setAmcEnd] = useState("");
  const [amcServiceLimit, setAmcServiceLimit] = useState("4");
  const [amcMessage, setAmcMessage] = useState("");
  const [amcCompanyFilter, setAmcCompanyFilter] = useState("");
  const [amcCategoryFilter, setAmcCategoryFilter] = useState("");
  const [amcExpandedId, setAmcExpandedId] = useState("");
  const [amcBusy, setAmcBusy] = useState(false);
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "amc_contracts"), snap => {
      setAmcRecords(snap.docs.map(d => ({...d.data(), uniqueId: d.id})));
    }, err => setAmcMessage("AMC लोड नहीं हुआ: " + err.message));
    return () => unsub();
  }, []);
  const saveAmcContract = async () => {
    if (!adminLoggedIn) return;
    const id = amcSelectedId.trim().toUpperCase();
    const machine = masterRecords.find(m => m.uniqueId === id);
    if (!machine) { setAmcMessage("पहले मशीन की Job Sheet सेव करें ताकि Unique ID अपने-आप बन सके।"); return; }
    if (!amcStart || !amcEnd || amcEnd < amcStart) { setAmcMessage("AMC की सही शुरू और समाप्ति तारीख डालें।"); return; }
    const resolvedCompany = String(machine.companyName || machine.company || machine.customerName || "").trim();
    const resolvedCategory = String(machine.categoryType || machine.serviceCategory || machine.productType || "").trim();
    if (!resolvedCompany || !resolvedCategory) {
      setAmcMessage("इस Unique ID के मास्टर डेटा में कंपनी या कैटेगरी नहीं है। पहले Master रिकॉर्ड पूरा करें।");
      return;
    }
    setAmcBusy(true);
    try {
      await setDoc(doc(db,"amc_contracts",id), {
        uniqueId:id, company:resolvedCompany,
        category:resolvedCategory,
        startDate:amcStart, endDate:amcEnd,
        serviceLimit:Math.max(0,Number(amcServiceLimit)||0),
        customerName:machine.customerName||"", mobile:machine.mobile||"",
        updatedAt:serverTimestamp()
      }, {merge:true});
      setAmcMessage("AMC में Convert हुआ: " + id);
      setAmcCompanyFilter(resolvedCompany);
      setAmcCategoryFilter(resolvedCategory);
      setAmcExpandedId(id);
      setAmcTab("list");
    } catch(err) { setAmcMessage("AMC सेव नहीं हुई: " + err.message); }
    finally { setAmcBusy(false); }
  };
  const amcJobsFor = id => {
    const machine=masterRecords.find(m=>m.uniqueId===id);
    return jobSheets.filter(j => {
      const number=String(j.jobSheetNo||j.id||"");
      const jobId="NS"+number.replace(/[^a-zA-Z0-9_-]/g,"").toUpperCase();
      return String(j.uniqueId||"").toUpperCase()===id || jobId===id ||
        (machine && String(machine.sourceJobSheetNo||"")===number);
    });
  };
  const [adminJobSubTab, setAdminJobSubTab] = useState("completed");
  const [adminSpareSubTab, setAdminSpareSubTab] = useState("stock");
  const [selectedStaffFolder, setSelectedStaffFolder] = useState(null);
  const [expandedJobNo, setExpandedJobNo] = useState(null);

  const [attSelectedYear, setAttSelectedYear] = useState(null);
  const [attSelectedMonth, setAttSelectedMonth] = useState(null);
  const [attSelectedStaffPhone, setAttSelectedStaffPhone] = useState(null);

  const [manualInPhone, setManualInPhone] = useState("");
  const [manualInName, setManualInName] = useState("");

  const [newStockName, setNewStockName] = useState("");
  const [newStockQty, setNewStockQty] = useState("");
  const [newStockDesc, setNewStockDesc] = useState("");
  const [newStockRate, setNewStockRate] = useState("");

  const [inspectedJob, setInspectedJob] = useState(null);
  const [lastSubmittedJob, setLastSubmittedJob] = useState(null);

  const [staffAmcChoice, setStaffAmcChoice] = useState("");
  const [staffUniqueId, setStaffUniqueId] = useState("");
  const [staffMasterMessage, setStaffMasterMessage] = useState("");
  const [staffLookupInput, setStaffLookupInput] = useState("");
  const [staffLookupMatches, setStaffLookupMatches] = useState([]);
  const [staffLookupBusy, setStaffLookupBusy] = useState(false);
  const findStaffMaster = (key, value) => {
    if (!String(value || "").trim()) return null;
    try {
      const masters = JSON.parse(localStorage.getItem("mq_jobsheet_master_v2") || "{}");
      const normalized = String(value).trim().toLowerCase();
      return Object.values(masters).find((record) => record && typeof record === "object" &&
        String(record[key] || "").trim().toLowerCase() === normalized) || null;
    } catch { return null; }
  };
  const applyStaffMaster = (record) => {
    if (!record) return;
    setJobCustName(record.customerName || record.companyName || "");
    setJobCustAddress(record.address || record.customerAddress || "");
    setJobCustPhone(record.mobile || record.customerPhone || "");
    if (record.categoryType) setCategoryType(record.categoryType);
    if (record.productType) setProductType(record.productType);
    if (record.uniqueId) setStaffUniqueId(String(record.uniqueId).toUpperCase());
    setUnitModel(record.unitModel || ""); setUnitSerial(record.unitSerial || "");
    setIndoorModel(record.indoorModel || ""); setIndoorSerial(record.indoorSerial || "");
    setOutdoorModel(record.outdoorModel || ""); setOutdoorSerial(record.outdoorSerial || "");
    setCompressorModel(record.compressorModel || ""); setCompressorSerial(record.compressorSerial || "");
    setIndoorMotorModel(record.indoorMotorModel || ""); setIndoorMotorSerial(record.indoorMotorSerial || "");
    setOutdoorMotorModel(record.outdoorMotorModel || ""); setOutdoorMotorSerial(record.outdoorMotorSerial || "");
  };
  const [jobCustName, setJobCustName] = useState("");
  const [jobCustAddress, setJobCustAddress] = useState("");
  const [jobCustPhone, setJobCustPhone] = useState("");
  const [billNo, setBillNo] = useState("");
  const [amcDate, setAmcDate] = useState("");
  const [faultDetails, setFaultDetails] = useState("");

  const [unitModel, setUnitModel] = useState("");
  const [unitSerial, setUnitSerial] = useState("");
  const [unitCapacity, setUnitCapacity] = useState("");
  const [condenserInOut, setCondenserInOut] = useState("OK");

  const [wcTankSize, setWcTankSize] = useState("40");
  const [wcTapCount, setWcTapCount] = useState("2");
  const [wcOverflowType, setWcOverflowType] = useState("Float Ball");
  const [wcCondensingCoilSize, setWcCondensingCoilSize] = useState("");

  const [indoorModel, setIndoorModel] = useState("");
  const [indoorSerial, setIndoorSerial] = useState("");
  const [outdoorModel, setOutdoorModel] = useState("");
  const [outdoorSerial, setOutdoorSerial] = useState("");
  const [compressorModel, setCompressorModel] = useState("");
  const [compressorSerial, setCompressorSerial] = useState("");
  const [indoorMotorModel, setIndoorMotorModel] = useState("");
  const [indoorMotorSerial, setIndoorMotorSerial] = useState("");
  const [outdoorMotorModel, setOutdoorMotorModel] = useState("");
  const [outdoorMotorSerial, setOutdoorMotorSerial] = useState("");

  const [filterClean, setFilterClean] = useState("OK");
  const [standType, setStandType] = useState("Wall Stand");
  const [swingFlapper, setSwingFlapper] = useState("OK");
  const [stabilizer, setStabilizer] = useState("OK");
  const [remoteStatus, setRemoteStatus] = useState("OK");
  const [outdoorClean, setOutdoorClean] = useState("OK");

  const [sectionPressure, setSectionPressure] = useState("");
  const [roomTemp, setRoomTemp] = useState("");
  const [voltage, setVoltage] = useState("230V");
  const [ampere, setAmpere] = useState("");
  const [compressorAmpere, setCompressorAmpere] = useState("");
  const [drainSize, setDrainSize] = useState("");
  const [copperPipeSize, setCopperPipeSize] = useState("");
  const [wireSizeCore, setWireSizeCore] = useState("");
  const [insulation, setInsulation] = useState("OK");
  const [phaseR, setPhaseR] = useState("");
  const [phaseY, setPhaseY] = useState("");
  const [phaseB, setPhaseB] = useState("");
  const [ampR, setAmpR] = useState("");
  const [ampY, setAmpY] = useState("");
  const [ampB, setAmpB] = useState("");

  const [coolerWorkTypes, setCoolerWorkTypes] = useState(["Breakdown / Repair"]);
  const [coolerBodyMaterial, setCoolerBodyMaterial] = useState("GI / Metal");
  const [coolerSubType, setCoolerSubType] = useState("Desert Cooler");
  const [coolerCapacity, setCoolerCapacity] = useState("");
  const [coolerBrandModel, setCoolerBrandModel] = useState("");
  const [coolerSerialNo, setCoolerSerialNo] = useState("");
  const [coolerTotalQty, setCoolerTotalQty] = useState("1");

  const [coolerFanMotor, setCoolerFanMotor] = useState("OK");
  const [coolerWaterPump, setCoolerWaterPump] = useState("OK");
  const [coolerSwingBlade, setCoolerSwingBlade] = useState("OK");
  const [coolerPadType, setCoolerPadType] = useState("Honeycomb");
  const [coolerPadStatus, setCoolerPadStatus] = useState("Clean");
  const [coolerTankPlumbing, setCoolerTankPlumbing] = useState("OK");
  const [coolerElectrical, setCoolerElectrical] = useState("OK");
  const [coolerBodyPaint, setCoolerBodyPaint] = useState("OK");

  const [workDone, setWorkDone] = useState("");
  const [sparePartOption, setSparePartOption] = useState("Used Part");
  const [sparePartName, setSparePartName] = useState("");
  const [sparePartModel, setSparePartModel] = useState("");
  const [usedParts, setUsedParts] = useState([createEmptyPart()]);
  const partPhotoUploadsRef = useRef({});
  const partPhotoUrlsRef = useRef({});
  const machinePhotoUploadsRef = useRef({});
  const machinePhotoUrlsRef = useRef({});
  const [machinePhotoStatus, setMachinePhotoStatus] = useState({});
  const [machineScanStatus, setMachineScanStatus] = useState({});
  const [serviceChargeInput, setServiceChargeInput] = useState("");

  const [jobStatusType, setJobStatusType] = useState("Completed");
  const [pendingSubOption, setPendingSubOption] = useState("Part Pending");
  const [jobNote, setJobNote] = useState("");
  const [customerFeedback, setCustomerFeedback] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [sitePhotos, setSitePhotos] = useState([]);

  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [savedSignatureURL, setSavedSignatureURL] = useState("");
  const fullCanvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const isFillingJobSheet =
    activeTab === "staff" && staffLoggedIn && staffSubTab === "newJobForm";

  const isWaterCoolerSelected = checkIsWaterCooler(productType);
  const isAirCoolerSelected = productType === "Cooler";
  const isFridgeOrWCSelected = checkIsFridgeOrWaterCooler(productType);
  const isSinglePhaseSelected = checkIsSinglePhase(productType);
  // Only these HVAC products have independently identified indoor and outdoor units.
  // Historical combined VRV/VRF values are accepted for editing older records.
  const usesIndoorOutdoorIdentity = categoryType === "HVAC & Refrigeration" && [
    "Split AC", "Window AC", "Inverter AC", "Cassette AC", "Ductable AC",
    "VRF Unit", "VRV Unit", "VRV / VRF System", "AHU Unit",
    "Split / Window AC",
  ].includes(productType);
  const usesUnitIdentity = (categoryType === "HVAC & Refrigeration" && !usesIndoorOutdoorIdentity)
    || categoryType === "Electrical Work";


  // =========================================================
  // OFFLINE QUEUE & SERVER SYNC ENGINE
  // =========================================================
  const enqueueOfflinePayload = (payload) => {
    try {
      const q = JSON.parse(localStorage.getItem("mq_offline_sync_queue") || "[]");
      q.push(payload);
      localStorage.setItem("mq_offline_sync_queue", JSON.stringify(q));
      setPendingSyncCount(q.length);
    } catch (e) {
      console.error("Queue write error:", e);
    }
  };

  const flushOfflineQueueToServer = async () => {
    if (!navigator.onLine) return;
    let q = [];
    try {
      q = JSON.parse(localStorage.getItem("mq_offline_sync_queue") || "[]");
    } catch {
      q = [];
    }
    if (q.length === 0) {
      setPendingSyncCount(0);
      return;
    }

    const remaining = [];
    for (const item of q) {
      try {
        if (item.type === "ATTENDANCE_UPSERT") {
          const attRef = doc(db, "staff_attendance", item.docId);
          const snap = await getDoc(attRef);
          if (snap.exists()) {
            const existing = snap.data();
            const updates = {};
            if (!existing.inTime && item.inTime) updates.inTime = item.inTime;
            if (item.outTime) updates.outTime = item.outTime;
            if (item.point) updates.routePoints = arrayUnion(item.point);
            await updateDoc(attRef, updates);
          } else {
            await setDoc(attRef, {
              docId: item.docId,
              staffPhone: item.staffPhone,
              staffName: item.staffName,
              dateKey: item.dateKey,
              year: item.year,
              month: item.month,
              day: item.day,
              inTime: item.inTime || Date.now(),
              outTime: item.outTime || null,
              routePoints: item.point ? [item.point] : [],
            });
          }
        } else if (item.type === "JOB_SAVE") {
          await setDoc(doc(db, "jobs", item.jobSheetNo), item.record);
        }
      } catch (err) {
        remaining.push(item);
      }
    }
    localStorage.setItem("mq_offline_sync_queue", JSON.stringify(remaining));
    setPendingSyncCount(remaining.length);
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushOfflineQueueToServer();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    flushOfflineQueueToServer();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // =========================================================
  // STAFF AUTO IN / OUT & CONTINUOUS GPS ROUTE TRACKING
  // =========================================================
  const logStaffAttendancePoint = async (
    phone,
    name,
    coords,
    eventType = "ROUTE"
  ) => {
    if (!phone) return;
    const now = new Date();
    const dateKey = getTodayKey(now);
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const docId = `${phone}_${dateKey}`;
    const ts = now.getTime();

    const addressText = coords
      ? await fetchReadableAddress(coords.lat, coords.lng)
      : "Location Unavailable";

    const point = coords
      ? {
          lat: coords.lat,
          lng: coords.lng,
          address: addressText,
          timeText: formatTime12(ts),
          timestamp: ts,
          event: eventType,
        }
      : null;

    setAttendanceRecords((prev) => {
      const idx = prev.findIndex((r) => r.docId === docId);
      if (idx > -1) {
        const updated = [...prev];
        const cur = updated[idx];
        updated[idx] = {
          ...cur,
          inTime: cur.inTime || ts,
          outTime: eventType === "OUT" ? ts : cur.outTime,
          routePoints: point
            ? [...(cur.routePoints || []), point]
            : cur.routePoints || [],
        };
        return updated;
      } else {
        return [
          {
            docId,
            staffPhone: phone,
            staffName: name,
            dateKey,
            year,
            month,
            day,
            inTime: ts,
            outTime: eventType === "OUT" ? ts : null,
            routePoints: point ? [point] : [],
          },
          ...prev,
        ];
      }
    });

    const payload = {
      type: "ATTENDANCE_UPSERT",
      docId,
      staffPhone: phone,
      staffName: name,
      dateKey,
      year,
      month,
      day,
      inTime: eventType === "IN" ? ts : null,
      outTime: eventType === "OUT" ? ts : null,
      point,
    };

    if (navigator.onLine) {
      try {
        const attRef = doc(db, "staff_attendance", docId);
        const snap = await getDoc(attRef);
        if (snap.exists()) {
          const updates = {};
          if (!snap.data().inTime) updates.inTime = ts;
          if (eventType === "OUT") updates.outTime = ts;
          if (point) updates.routePoints = arrayUnion(point);
          await updateDoc(attRef, updates);
        } else {
          await setDoc(attRef, {
            docId,
            staffPhone: phone,
            staffName: name,
            dateKey,
            year,
            month,
            day,
            inTime: ts,
            outTime: eventType === "OUT" ? ts : null,
            routePoints: point ? [point] : [],
          });
        }
      } catch (e) {
        enqueueOfflinePayload(payload);
      }
    } else {
      enqueueOfflinePayload(payload);
    }
  };

  useEffect(() => {
    let watchId = null;
    let intervalId = null;
    let lastSavedCoords = null;

    const captureCurrentPos = (evType = "ROUTE") => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setStaffGpsLocation(
            `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)} (${
              navigator.onLine ? "GPS Live" : "Offline Saved"
            })`
          );

          if (staffLoggedIn && isAuthorizedStaff && staffPhoneInput) {
            const movedEnough =
              !lastSavedCoords ||
              Math.abs(lastSavedCoords.lat - lat) > 0.0008 ||
              Math.abs(lastSavedCoords.lng - lng) > 0.0008 ||
              evType === "IN";

            if (movedEnough) {
              lastSavedCoords = { lat, lng };
              logStaffAttendancePoint(
                staffPhoneInput,
                currentStaffName || `Staff (${staffPhoneInput})`,
                { lat, lng },
                evType
              );
            }
          }
        },
        () => {
          setStaffGpsLocation("Prayagraj (GPS Active)");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    };

    captureCurrentPos(staffLoggedIn && isAuthorizedStaff ? "IN" : "PING");

    if (staffLoggedIn && isAuthorizedStaff && staffPhoneInput) {
      if (navigator.geolocation) {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            setStaffGpsLocation(
              `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)} (${
                navigator.onLine ? "GPS Live" : "Offline Saved"
              })`
            );
            const moved =
              !lastSavedCoords ||
              Math.abs(lastSavedCoords.lat - lat) > 0.001 ||
              Math.abs(lastSavedCoords.lng - lng) > 0.001;
            if (moved) {
              lastSavedCoords = { lat, lng };
              logStaffAttendancePoint(
                staffPhoneInput,
                currentStaffName || `Staff (${staffPhoneInput})`,
                { lat, lng },
                "ROUTE"
              );
            }
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 30000 }
        );
      }
      intervalId = setInterval(() => captureCurrentPos("ROUTE"), 180000);
    }

    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
      if (intervalId !== null) clearInterval(intervalId);
    };
  }, [staffLoggedIn, isAuthorizedStaff, staffPhoneInput]);

  useEffect(() => {
    const unsubJobs = onSnapshot(
      collection(db, "jobs"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        setJobSheets(list);
      },
      (err) => console.log("Jobs sync info:", err.message)
    );

    const unsubLogs = onSnapshot(
      collection(db, "login_logs"),
      (snapshot) => {
        const logs = [];
        snapshot.forEach((d) => {
          logs.push(d.data());
        });
        setLoginLogs(logs);
      },
      (err) => console.log("Logs sync info:", err.message)
    );

    const unsubAttendance = onSnapshot(
      collection(db, "staff_attendance"),
      (snapshot) => {
        const att = [];
        snapshot.forEach((d) => {
          att.push({ id: d.id, ...d.data() });
        });
        setAttendanceRecords(att);
      },
      (err) => console.log("Attendance sync info:", err.message)
    );

    const unsubStaff = onSnapshot(
      collection(db, "registered_staff"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        setRegisteredStaff(list);
      },
      (err) => console.log("Staff list sync info:", err.message)
    );

    return () => {
      unsubJobs();
      unsubLogs();
      unsubAttendance();
      unsubStaff();
    };
  }, []);

  useEffect(() => {
    if (isSignatureModalOpen && fullCanvasRef.current) {
      const canvas = fullCanvasRef.current;
      canvas.width = window.innerWidth - 30;
      canvas.height = window.innerHeight - 160;
      const ctx = canvas.getContext("2d");
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#0f172a";
    }
  }, [isSignatureModalOpen]);

  // =========================================================
  // ADMIN STAFF LIST (WHITELIST + ASSIGNED PRODUCTS) & IN / OUT HANDLERS
  // =========================================================
  const handleAddRegisteredStaff = async (e) => {
    e.preventDefault();
    const cleanPhone = newStaffPhone.trim();
    const cleanName = newStaffName.trim();
    if (cleanPhone.length !== 10 || !/^\d{10}$/.test(cleanPhone)) {
      alert("कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें!");
      return;
    }
    if (!cleanName) {
      alert("कृपया स्टाफ का नाम दर्ज करें!");
      return;
    }

    const staffObj = {
      phone: cleanPhone,
      name: cleanName,
      assignedProducts: newStaffProducts,
      addedAt: new Date().toLocaleDateString("en-IN"),
    };

    try {
      await setDoc(doc(db, "registered_staff", cleanPhone), staffObj);
      setNewStaffName("");
      setNewStaffPhone("");
      setNewStaffProducts([]);
      alert(`✅ ${cleanName} (${cleanPhone}) को स्टाफ लिस्ट में जोड़ दिया गया!`);
    } catch (err) {
      alert("स्टाफ सेव करने में त्रुटि: " + err.message);
    }
  };

  const handleSaveStaffAssignedProducts = async (phone, productsList) => {
    try {
      await updateDoc(doc(db, "registered_staff", phone), {
        assignedProducts: productsList,
      });
      setRegisteredStaff((prev) =>
        prev.map((s) =>
          s.phone === phone ? { ...s, assignedProducts: productsList } : s
        )
      );
      alert("✅ स्टाफ के प्रोडक्ट्स सफलतापूर्वक अपडेट हो गए!");
    } catch (err) {
      alert("प्रोडक्ट्स सेव करने में त्रुटि: " + err.message);
    }
  };

  const handleDeleteRegisteredStaff = async (phone, name) => {
    if (
      !window.confirm(
        `क्या आप वाकई ${name} (${phone}) को स्टाफ लिस्ट से हटाना चाहते हैं?`
      )
    ) {
      return;
    }
    try {
      await deleteDoc(doc(db, "registered_staff", phone));
      alert(`🗑️ ${name} (${phone}) को स्टाफ लिस्ट से हटा दिया गया।`);
    } catch (err) {
      alert("हटाने में त्रुटि: " + err.message);
    }
  };

  const pendingLogoutRecords = attendanceRecords
    .filter((r) => r.inTime && !r.outTime)
    .sort((a, b) => (b.inTime || 0) - (a.inTime || 0));

  const handleAdminMarkStaffIn = async (e) => {
    e.preventDefault();
    const cleanPhone = manualInPhone.trim();
    if (cleanPhone.length < 10) {
      alert("कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें!");
      return;
    }

    const now = new Date();
    const dateKey = getTodayKey(now);
    const docId = `${cleanPhone}_${dateKey}`;
    const existing = attendanceRecords.find((r) => r.docId === docId);

    if (existing && existing.inTime && !existing.outTime) {
      alert("यह स्टाफ आज पहले से ही Duty IN (Active) है!");
      return;
    }

    const staffLabel = manualInName.trim()
      ? `${manualInName.trim()} (${cleanPhone})`
      : `Staff (${cleanPhone})`;

    const ts = now.getTime();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    const inPoint = {
      lat: null,
      lng: null,
      address: "Marked IN by Admin",
      timeText: formatTime12(ts),
      timestamp: ts,
      event: "IN",
    };

    setAttendanceRecords((prev) => {
      const idx = prev.findIndex((r) => r.docId === docId);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          staffName: staffLabel,
          inTime: updated[idx].inTime || ts,
          outTime: null,
          routePoints: [...(updated[idx].routePoints || []), inPoint],
        };
        return updated;
      }
      return [
        {
          docId,
          staffPhone: cleanPhone,
          staffName: staffLabel,
          dateKey,
          year,
          month,
          day,
          inTime: ts,
          outTime: null,
          routePoints: [inPoint],
        },
        ...prev,
      ];
    });

    const payload = {
      type: "ATTENDANCE_UPSERT",
      docId,
      staffPhone: cleanPhone,
      staffName: staffLabel,
      dateKey,
      year,
      month,
      day,
      inTime: ts,
      outTime: null,
      point: inPoint,
    };

    if (navigator.onLine) {
      try {
        const attRef = doc(db, "staff_attendance", docId);
        const snap = await getDoc(attRef);
        if (snap.exists()) {
          await updateDoc(attRef, {
            staffName: staffLabel,
            inTime: snap.data().inTime || ts,
            outTime: null,
            routePoints: arrayUnion(inPoint),
          });
        } else {
          await setDoc(attRef, {
            docId,
            staffPhone: cleanPhone,
            staffName: staffLabel,
            dateKey,
            year,
            month,
            day,
            inTime: ts,
            outTime: null,
            routePoints: [inPoint],
          });
        }
      } catch (err) {
        enqueueOfflinePayload(payload);
      }
    } else {
      enqueueOfflinePayload(payload);
    }

    setManualInPhone("");
    setManualInName("");
    alert(`✅ ${staffLabel} का Duty IN सफलतापूर्वक दर्ज हो गया!`);
  };

  const handleAdminMarkStaffOut = async (rec) => {
    if (!rec || !rec.docId) return;
    const now = new Date();
    const ts = now.getTime();

    const outPoint = {
      lat: null,
      lng: null,
      address: "Logged OUT by Admin",
      timeText: formatTime12(ts),
      timestamp: ts,
      event: "OUT",
    };

    setAttendanceRecords((prev) =>
      prev.map((item) =>
        item.docId === rec.docId
          ? {
              ...item,
              outTime: ts,
              routePoints: [...(item.routePoints || []), outPoint],
            }
          : item
      )
    );

    const payload = {
      type: "ATTENDANCE_UPSERT",
      docId: rec.docId,
      staffPhone: rec.staffPhone,
      staffName: rec.staffName,
      dateKey: rec.dateKey,
      year: rec.year,
      month: rec.month,
      day: rec.day,
      inTime: rec.inTime || null,
      outTime: ts,
      point: outPoint,
    };

    if (navigator.onLine) {
      try {
        const attRef = doc(db, "staff_attendance", rec.docId);
        await updateDoc(attRef, {
          outTime: ts,
          routePoints: arrayUnion(outPoint),
        });
      } catch (err) {
        enqueueOfflinePayload(payload);
      }
    } else {
      enqueueOfflinePayload(payload);
    }

    alert(
      `🔴 ${rec.staffName} (${rec.dateKey}) का Log Out समय (${formatTime12(
        ts
      )}) सेव हो गया!`
    );
  };

  const toggleCoolerWorkType = (type) => {
    setCoolerWorkTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const addPartRow = () => {
    setUsedParts((prev) => [...prev, createEmptyPart()]);
  };

  const updatePartRow = (index, field, value) => {
    setUsedParts((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const removePartRow = (index) => {
    setUsedParts((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : [createEmptyPart()]
    );
  };

  // Start upload when the photo is chosen; staff can fill other fields meanwhile.
  // Never put File/Blob objects into Firestore job documents.
  const handlePartPhotoChange = (index, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("कृपया सिर्फ पार्ट की फोटो चुनें।");
      return;
    }
    if (!navigator.onLine) {
      alert("फोटो Firebase पर सेव करने के लिए इंटरनेट चाहिए। इंटरनेट आने पर फिर से फोटो चुनें।");
      return;
    }
    const row = usedParts[index];
    if (!row) return;
    const rowId = row.rowId;
    const previewUrl = URL.createObjectURL(file);
    delete partPhotoUrlsRef.current[rowId];
    setUsedParts(prev => prev.map(p => p.rowId === rowId
      ? { ...p, photoUrl: "", previewUrl, photoStatus: "अपलोड चल रहा है..." }
      : p));
    const uploadPromise = (async () => {
      try {
        const blob = await compressImage(file);
        if (!blob) throw new Error("फोटो compress नहीं हो सकी");
        const photoRef = ref(storage, `job_photos/spare_part_${rowId}_${Date.now()}.jpg`);
        await uploadBytesResumable(photoRef, blob, { contentType: "image/jpeg" });
        const url = await getDownloadURL(photoRef);
        partPhotoUrlsRef.current[rowId] = url;
        setUsedParts(prev => prev.map(p => p.rowId === rowId
          ? { ...p, photoUrl: url, photoStatus: "फोटो अपलोड हो गई" }
          : p));
        return url;
      } catch (err) {
        console.error("Spare part photo upload failed:", err);
        setUsedParts(prev => prev.map(p => p.rowId === rowId
          ? { ...p, photoStatus: "फोटो अपलोड नहीं हुई, फिर से चुनें" }
          : p));
        throw err;
      } finally {
        URL.revokeObjectURL(previewUrl);
        if (partPhotoUploadsRef.current[rowId] === uploadPromise) {
          delete partPhotoUploadsRef.current[rowId];
        }
      }
    })();
    // A rejection is observed immediately to avoid an unhandled promise warning.
    uploadPromise.catch(() => {});
    partPhotoUploadsRef.current[rowId] = uploadPromise;
  };

  // Label photographs are read in memory, never uploaded as machine evidence.
  // Scanning is non-blocking: staff can enter details / move forward immediately.
  const handleMachineLabelScan = async (slide, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = slide.id;
    setMachineScanStatus(prev => ({ ...prev, [id]: "नेमप्लेट पढ़ी जा रही है… आप आगे काम कर सकते हैं।" }));
    try {
      const result = await scanMachineLabel(file, id);
      if (result.model) slide.setModel(result.model);
      if (result.serial) slide.setSerial(result.serial);
      setMachineScanStatus(prev => ({...prev, [id]: result.model || result.serial
        ? "नंबर मिले हैं। कृपया जाँच लें; गलत हों तो सुधारें।"
        : "नंबर नहीं पढ़े जा सके। हाथ से भरें; कोई नकली नंबर नहीं बनाया गया।" }));
    } catch (err) {
      setMachineScanStatus(prev => ({ ...prev, [id]: "स्कैन उपलब्ध नहीं है। नंबर हाथ से भरें।" }));
    }
  };

  const handleWholeMachinePhoto = (slideId, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("पूरी मशीन की फोटो चुनें।"); return;
    }
    const task = (async () => {
      try {
        setMachinePhotoStatus(prev => ({...prev, [slideId]: "फोटो अपलोड हो रही है…"}));
        const blob = await compressImage(file);
        if (!blob) throw new Error("Compression failed");
        const storageRef = ref(storage, `machine_photos/${slideId}_${Date.now()}_${Math.random().toString(36).slice(2,8)}.jpg`);
        await uploadBytesResumable(storageRef, blob, { contentType: "image/jpeg" });
        const url = await getDownloadURL(storageRef);
        machinePhotoUrlsRef.current[slideId] = url;
        setMachinePhotoStatus(prev => ({...prev, [slideId]: "मशीन की फोटो अपलोड हो गई ✓"}));
        return url;
      } catch (err) {
        setMachinePhotoStatus(prev => ({...prev, [slideId]: "अपलोड फेल हुआ। दोबारा फोटो लें।"}));
        throw err;
      } finally {
        if (machinePhotoUploadsRef.current[slideId] === task) delete machinePhotoUploadsRef.current[slideId];
      }
    })();
    task.catch(() => {});
    machinePhotoUploadsRef.current[slideId] = task;
  };

  const isUsedPartSelected = String(sparePartOption || "").includes("Used Part");

  const usedPartsTotal = isUsedPartSelected
    ? usedParts.reduce((sum, item) => {
        const q = parseFloat(item.qty) || 0;
        const amt = parseFloat(item.amount) || 0;
        return sum + q * amt;
      }, 0)
    : 0;

  const serviceChargeVal = parseFloat(serviceChargeInput) || 0;
  const grandTotalBill = usedPartsTotal + serviceChargeVal;

  const handleSitePhotosChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const previews = files.map((file) => ({
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
      uploadedUrl: "",
    }));
    setSitePhotos((prev) => [...prev, ...previews]);

    previews.forEach(async (item) => {
      try {
        const compressedBlob = await compressImage(item.file);
        const storageRef = ref(
          storage,
          `job_photos/${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${item.name}`
        );
        await uploadBytesResumable(storageRef, compressedBlob);
        const downloadUrl = await getDownloadURL(storageRef);

        setSitePhotos((prev) =>
          prev.map((p) =>
            p.previewUrl === item.previewUrl
              ? { ...p, uploadedUrl: downloadUrl }
              : p
          )
        );
      } catch (err) {
        console.error("Background site photo upload error:", err);
      }
    });
  };

  const removeSitePhoto = (index) => {
    setSitePhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const recordUserLogin = (identifier, userRole, displayName) => {
    const cleanId = identifier.trim();
    if (!cleanId) return;

    setLoginLogs((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.phone === cleanId && item.role === userRole
      );
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          loginCount: (updated[existingIndex].loginCount || 1) + 1,
          lastLoginText: new Date().toLocaleString(),
        };
        return updated;
      } else {
        return [
          {
            phone: cleanId,
            role: userRole,
            name: displayName,
            loginCount: 1,
            lastLoginText: new Date().toLocaleString(),
          },
          ...prev,
        ];
      }
    });

    const docId = userRole + "_" + cleanId.replace(/[^a-zA-Z0-9]/g, "_");
    const userRef = doc(db, "login_logs", docId);
    getDoc(userRef)
      .then((docSnap) => {
        if (docSnap.exists()) {
          updateDoc(userRef, {
            loginCount: increment(1),
            lastLogin: serverTimestamp(),
            lastLoginText: new Date().toLocaleString(),
          });
        } else {
          setDoc(userRef, {
            phone: cleanId,
            role: userRole,
            name: displayName,
            loginCount: 1,
            lastLogin: serverTimestamp(),
            lastLoginText: new Date().toLocaleString(),
          });
        }
      })
      .catch((err) => console.error(err));
  };

  const getCoordinates = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const startFullDrawing = (e) => {
    const canvas = fullCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { x, y } = getCoordinates(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const drawFull = (e) => {
    if (!isDrawing) return;
    const canvas = fullCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { x, y } = getCoordinates(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopFullDrawing = () => {
    setIsDrawing(false);
  };

  const clearFullSignature = () => {
    const canvas = fullCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveFullSignature = () => {
    const canvas = fullCanvasRef.current;
    if (canvas) {
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = 300;
      tempCanvas.height = 110;
      const tempCtx = tempCanvas.getContext("2d");
      tempCtx.drawImage(canvas, 0, 0, tempCanvas.width, tempCanvas.height);
      setSavedSignatureURL(tempCanvas.toDataURL("image/png"));
    }
    setIsSignatureModalOpen(false);
  };

  // The existing Customer Portal entry field accepts either a mobile or a machine ID.
  // No new visual panel is added. Unique ID access is complaint-only; it does not
  // grant permission to browse the customer's private job history or contact details.
  const handleCustomerLogin = async (e) => {
    e.preventDefault();
    const value = String(custPhone || "").trim();
    const phone = value.replace(/\D/g, "");
    setCustomerFoundMachine(null);
    setCustomerLookupStatus("");
    if (/^\d{10}$/.test(value)) {
      setCustPhone(phone);
      setCustomerLoginByUid(false);
      setCustLoggedIn(true);
      recordUserLogin(phone, "customer", "Customer (mobile)");
      return;
    }
    const id = value.toUpperCase();
    if (!/^[A-Z0-9_-]{4,48}$/.test(id)) {
      alert("सही 10 अंकों का मोबाइल नंबर या मशीन Unique ID दर्ज करें।");
      return;
    }
    try {
      setCustomerLookupBusy(true);
      const machineSnap = await getDoc(doc(db, "machine_master", id));
      if (!machineSnap.exists()) {
        alert("यह Unique ID नहीं मिली। कृपया नंबर जाँचें।");
        return;
      }
      const machine = {...machineSnap.data(), uniqueId: machineSnap.id};
      const linkedPhone = String(machine.customerPhone || machine.mobile || "").replace(/\D/g, "").slice(-10);
      const name = String(machine.customerName || machine.companyName || "").trim();
      const address = String(machine.address || machine.customerAddress || "").trim();
      if (!name || !address) {
        alert("इस मशीन के मास्टर रिकॉर्ड में ग्राहक का नाम या पता अधूरा है। एडमिन से अपडेट कराएँ।");
        return;
      }
      setCustPhone(linkedPhone);
      setCustomerLoginByUid(true);
      setCustomerFoundMachine(machine);
      setCustomerMachineLookup(machine.uniqueId);
      setCustNameInput(name);
      setCustAddressInput(address);
      if (machine.categoryType) setCategoryType(machine.categoryType);
      if (machine.productType) setProductType(machine.productType);
      setCustLoggedIn(true);
      // Never expose the master contact details or earlier jobs to a caller
      // who only knows the Unique ID.
    } catch (error) {
      alert("मशीन खोजने में समस्या: " + (error?.message || String(error)));
    } finally {
      setCustomerLookupBusy(false);
    }
  };

  const selectCategoryValue = (cat) => {
    setCategoryType(cat);
    if (cat === "HVAC & Refrigeration") setProductType("Split AC");
    else if (cat === "Electrical Work") {
      setProductType("Cooler");
      if (!workDone) setWorkDone("कूलर जनरल सर्विस एवं केमिकल/पानी से सफाई");
    } else if (cat === "Plumbing Work")
      setProductType("Pipe Fitting & Leakage Repair");
    else if (cat === "Civil Work") setProductType("Flooring & Tiling");
  };

  const handleCategoryChange = (e) => {
    selectCategoryValue(e.target.value);
  };

  const selectProductValue = (prod) => {
    setProductType(prod);
    if (prod === "Cooler" && !workDone) {
      setWorkDone("कूलर जनरल सर्विस एवं केमिकल/पानी से सफाई");
    }
  };

  const handleNewComplaint = async (e) => {
    e.preventDefault();
    if (!custNameInput.trim() || !custAddressInput.trim()) {
      alert("कृपया कस्टमर का पूरा नाम और पता दर्ज करें!");
      return;
    }

    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");

    const jobSheetNo = "COMP" + (custPhone.slice(-4) || "UNIT") + day + month + hours + minutes + String(now.getSeconds()).padStart(2,"0") + String(now.getMilliseconds()).padStart(3,"0");

    const currentPhotosSnapshot = [...custPhotos];
    const uploadedCustUrls = currentPhotosSnapshot
      .map((p) => p.uploadedUrl)
      .filter(Boolean);

    const newEntry = {
      jobSheetNo,
      customerName: custNameInput,
      customerPhone: customerLoginByUid ? (String(customerFoundMachine?.customerPhone || customerFoundMachine?.mobile || "").replace(/\D/g, "").slice(-10)) : custPhone,
      uniqueId: customerFoundMachine?.uniqueId || "",
      sourceMachineUniqueId: customerFoundMachine?.uniqueId || "",
      unitModel: customerFoundMachine?.unitModel || "",
      unitSerial: customerFoundMachine?.unitSerial || "",
      indoorModel: customerFoundMachine?.indoorModel || "",
      indoorSerial: customerFoundMachine?.indoorSerial || "",
      outdoorModel: customerFoundMachine?.outdoorModel || "",
      outdoorSerial: customerFoundMachine?.outdoorSerial || "",
      compressorModel: customerFoundMachine?.compressorModel || "",
      compressorSerial: customerFoundMachine?.compressorSerial || "",
      customerAddress: custAddressInput,
      product: "[" + categoryType + "] " + productType,
      faultDetails: problemDesc,
      desc: problemDesc,
      status: "Pending",
      pendingSubOption: "-",
      pendingBy: "",
      date:
        day + "/" + month + "/" + now.getFullYear() + " " + hours + ":" + minutes,
      staffName: "Not Assigned Yet",
      staffPhone: "-",
      location: "Online Booking",
      photoURL: uploadedCustUrls[0] || "",
      sitePhotoUrls: uploadedCustUrls,
      signatureURL: "",
      categoryType,
      productType,
      usedParts: [],
      sparePartOption: "-",
      sparePartName: "-",
      sparePartModel: "-",
    };

    // पहले Firestore में सेव की पुष्टि लें; गलती पर फॉर्म साफ न करें।
    try {
      await setDoc(doc(db, "jobs", jobSheetNo), newEntry);
    } catch (err) {
      alert("शिकायत सेव नहीं हुई। जानकारी सुरक्षित है। कारण: " + (err?.message || String(err)));
      return;
    }
    setJobSheets(prev => [newEntry, ...prev]);

    // ऑनलाइन कम्प्लेंट दर्ज होते ही Telegram और Instagram दोनों पर नोटिस भेजें
    if (navigator.onLine) {
      const onlineTgMsg =
        `🌐 <b>NEW ONLINE COMPLAINT</b>\n` +
        `<b>कम्प्लेंट नं.:</b> <code>${jobSheetNo}</code>\n` +
        `<b>कस्टमर:</b> ${custNameInput} (${custPhone})\n` +
        `<b>पता:</b> ${custAddressInput}\n` +
        `<b>उत्पाद:</b> ${newEntry.product}\n` +
        `<b>समस्या:</b> ${problemDesc}\n` +
        `<b>समय:</b> ${newEntry.date}`;
      sendStaffTelegramAlert(onlineTgMsg);
      sendInstagramNotice(
        "New Online Complaint",
        newEntry,
        `Customer (${custNameInput})`
      );
    }

    Promise.resolve()
      .then(() => {
        currentPhotosSnapshot.forEach(async (item) => {
          if (!item.uploadedUrl && item.file) {
            try {
              const compressedBlob = await compressImage(item.file);
              const storageRef = ref(
                storage,
                `complaint_photos/${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${item.name}`
              );
              await uploadBytesResumable(storageRef, compressedBlob);
              const url = await getDownloadURL(storageRef);
              await updateDoc(doc(db, "jobs", jobSheetNo), {
                photoURL: url,
                sitePhotoUrls: arrayUnion(url),
              });
            } catch (err) {
              console.error("Deferred complaint photo upload error:", err);
            }
          }
        });
      })
      .catch((err) => console.error(err));

    setProblemDesc("");
    if (!customerLoginByUid) { setCustNameInput(""); setCustAddressInput(""); }
    setCustPhotos([]);
    if (!customerLoginByUid) { setCustomerFoundMachine(null); setCustomerMachineLookup(""); }
    setCustomerLookupStatus("");
    alert(
      "शिकायत सफलतापूर्वक दर्ज हो गई!\nआपका कंप्लेंट नंबर है:\n" + jobSheetNo
    );
  };

  // कोई भी नंबर लॉगिन करके पूरा काम/स्लाइड चला सकेगा, लेकिन अंत में सेव नहीं करेगा (यदि रजिस्टर्ड स्टाफ नहीं है)
  const handleSendOtp = async (e) => {
    e.preventDefault();
    const cleanPhone = staffPhoneInput.trim();
    if (cleanPhone.length !== 10 || !/^\d{10}$/.test(cleanPhone)) {
      alert("कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें!");
      return;
    }

    let matchedStaff = registeredStaff.find((s) => s.phone === cleanPhone);

    if (!matchedStaff && navigator.onLine) {
      try {
        const snap = await getDoc(doc(db, "registered_staff", cleanPhone));
        if (snap.exists()) {
          matchedStaff = snap.data();
        }
      } catch (err) {
        console.log("Staff check error:", err.message);
      }
    }

    const authorized = Boolean(matchedStaff) || cleanPhone === "6393787949";
    setIsAuthorizedStaff(authorized);

    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    setGeneratedOtp(otp);
    setOtpStep(2);
    alert("आपके मोबाइल नंबर " + cleanPhone + " के लिए OTP है: " + otp);
  };

  const handleVerifyOtp = (e) => {
    e.preventDefault();
    if (enteredOtp === generatedOtp) {
      const cleanPhone = staffPhoneInput.trim();
      const foundStaff = registeredStaff.find((s) => s.phone === cleanPhone);
      const staffLabel = foundStaff
        ? `${foundStaff.name} (${cleanPhone})`
        : "Staff (" + cleanPhone + ")";
      setCurrentStaffName(staffLabel);
      setStaffLoggedIn(true);
      setStaffSubTab("menu");
      setOtpStep(1);
      setEnteredOtp("");

      localStorage.setItem(
        "mq_active_staff_session",
        JSON.stringify({
          phone: cleanPhone,
          name: staffLabel,
          isAuthorized: isAuthorizedStaff,
          loginTime: Date.now(),
        })
      );

      recordUserLogin(cleanPhone, "staff", staffLabel);

      if (isAuthorizedStaff) {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const lat = position.coords.latitude;
              const lng = position.coords.longitude;
              setStaffGpsLocation(
                `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)} (GPS Active)`
              );
              logStaffAttendancePoint(
                cleanPhone,
                staffLabel,
                { lat, lng },
                "IN"
              );
            },
            () => {
              setStaffGpsLocation("Prayagraj (GPS Default)");
              logStaffAttendancePoint(cleanPhone, staffLabel, null, "IN");
            }
          );
        } else {
          setStaffGpsLocation("Prayagraj (No GPS Support)");
          logStaffAttendancePoint(cleanPhone, staffLabel, null, "IN");
        }
      } else {
        setStaffGpsLocation("Preview / Non-Saving Mode");
      }
    } else {
      alert("गलत OTP! कृपया सही OTP दर्ज करें।");
    }
  };

  const handleStaffLogout = () => {
    const phone = staffPhoneInput;
    const name = currentStaffName || `Staff (${phone})`;

    const finalizeLogout = (coords) => {
      if (isAuthorizedStaff) {
        logStaffAttendancePoint(phone, name, coords, "OUT");
      }
      localStorage.removeItem("mq_active_staff_session");
      setStaffLoggedIn(false);
      setIsAuthorizedStaff(false);
      alert("आप सफलतापूर्वक लॉग आउट हो गए हैं।");
    };

    if (isAuthorizedStaff && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          finalizeLogout({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        () => finalizeLogout(null),
        { timeout: 4000 }
      );
    } else {
      finalizeLogout(null);
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (adminUser.toUpperCase() === "ADMIN" && adminPass === "123456789") {
      setAdminLoggedIn(true);
      setAdminMainTab("menu");
      recordUserLogin(
        adminUser.toUpperCase(),
        "office",
        "Office Admin (" + adminUser.toUpperCase() + ")"
      );
      alert("एडमिन / ऑफिस लॉगिन सफल!");
    } else {
      alert("गलत यूजरनेम या पासवर्ड!");
    }
  };

  const resetJobForm = () => {
    setSelectedComplaint(null);
    setJobCustName("");
    setJobCustPhone("");
    setJobCustAddress("");
    setBillNo("");
    setAmcDate("");
    setFaultDetails("");

    setUnitModel("");
    setUnitSerial("");
    setUnitCapacity("");
    setCondenserInOut("OK");
    setWcTankSize("40");
    setWcTapCount("2");
    setWcOverflowType("Float Ball");
    setWcCondensingCoilSize("");

    setIndoorModel("");
    setIndoorSerial("");
    setOutdoorModel("");
    setOutdoorSerial("");
    setCompressorModel("");
    setCompressorSerial("");
    setIndoorMotorModel("");
    setIndoorMotorSerial("");
    setOutdoorMotorModel("");
    setOutdoorMotorSerial("");
    setFilterClean("OK");
    setStandType("Wall Stand");
    setSwingFlapper("OK");
    setStabilizer("OK");
    setRemoteStatus("OK");
    setOutdoorClean("OK");
    setSectionPressure("");
    setRoomTemp("");
    setVoltage("230V");
    setAmpere("");
    setCompressorAmpere("");
    setDrainSize("");
    setCopperPipeSize("");
    setWireSizeCore("");
    setInsulation("OK");
    setPhaseR("");
    setPhaseY("");
    setPhaseB("");
    setAmpR("");
    setAmpY("");
    setAmpB("");

    setCoolerWorkTypes(["Breakdown / Repair"]);
    setCoolerBodyMaterial("GI / Metal");
    setCoolerSubType("Desert Cooler");
    setCoolerCapacity("");
    setCoolerBrandModel("");
    setCoolerSerialNo("");
    setCoolerTotalQty("1");
    setCoolerFanMotor("OK");
    setCoolerWaterPump("OK");
    setCoolerSwingBlade("OK");
    setCoolerPadType("Honeycomb");
    setCoolerPadStatus("Clean");
    setCoolerTankPlumbing("OK");
    setCoolerElectrical("OK");
    setCoolerBodyPaint("OK");

    setWorkDone("");
    setSparePartOption("Used Part");
    setSparePartName("");
    setSparePartModel("");
    setUsedParts([createEmptyPart()]);
    partPhotoUploadsRef.current = {};
    partPhotoUrlsRef.current = {};
    machinePhotoUploadsRef.current = {};
    machinePhotoUrlsRef.current = {};
    setMachinePhotoStatus({});
    setMachineScanStatus({});
    setServiceChargeInput("");
    setJobNote("");
    setCustomerFeedback("");
    setSavedSignatureURL("");
    setImageFile(null);
    setSitePhotos([]);
    setCategoryType("HVAC & Refrigeration");
    setProductType("Split AC");
    setJobStatusType("Completed");
    setPendingSubOption("Part Pending");
    setSlideIndex(0);
    setCheckpointStage(null);
  };

  const handleStaffMasterLookup = async (key, value) => {
    const v = String(value || "").trim();
    if (!v) return;
    let record = masterRecords.find((r) =>
      String(r[key] || "").trim().toLowerCase() === v.toLowerCase()
    );
    if (!record && key === "uniqueId") {
      try {
        const snap = await getDoc(doc(db, "machine_master", v.toUpperCase()));
        if (snap.exists()) record = snap.data();
      } catch (err) {
        setStaffMasterMessage("Firebase से रिकॉर्ड नहीं पढ़ पाए: " + err.message);
        return;
      }
    }
    if (!record && key === "mobile") {
      try {
        const results = await getDocs(query(collection(db, "machine_master"), where("mobile", "==", v)));
        if (!results.empty) record = results.docs[0].data();
      } catch (err) {
        console.warn("Mobile master lookup:", err);
      }
    }
    if (!record) record = findStaffMaster(key, v);
    if (record) {
      applyStaffMaster(record);
      setStaffMasterMessage("मास्टर रिकॉर्ड मिल गया। मॉडल और सीरियल नंबर जाँच लें।");
    } else {
      setStaffMasterMessage("रिकॉर्ड नहीं मिला। नई Job Sheet सेव करने पर ऐप Unique ID बनाएगा।");
    }
  };

  // एक शिकायत को एक मशीन से जोड़ें। पूरी हो चुकी जॉब को नई शिकायत समझकर न खोलें।
  const selectStaffLookupMatch = (item) => {
    if (item.kind === "complaint") {
      handleFillComplaintToNewJob(item.record);
      setStaffMasterMessage("✅ दर्ज शिकायत मिल गई — जानकारी भर दी गई है। मॉडल/सीरियल नंबर जाँच लें।");
    } else {
      resetJobForm();
      applyStaffMaster(item.record);
      setStaffLookupInput(String(item.record.uniqueId || ""));
      setStaffLookupMatches([]);
      setStaffMasterMessage("✅ मशीन रिकॉर्ड मिला — अब इस मशीन की नई जॉब शीट भरें।");
    }
    setSlideIndex(0);
  };

  const searchStaffJobRecords = async () => {
    const raw = staffLookupInput.trim();
    if (!raw) { setStaffMasterMessage("Unique ID, शिकायत नंबर या मोबाइल नंबर लिखें।"); return; }
    const term = raw.toUpperCase();
    setStaffLookupBusy(true);
    setStaffLookupMatches([]);
    setStaffMasterMessage("रिकॉर्ड खोज रहे हैं…");
    try {
      // केवल pending शिकायतों को भरने के लिए चुनें; पूर्ण जॉब का नंबर दुबारा इस्तेमाल न करें।
      const visibleJobs = filterJobsForCurrentStaff(jobSheets);
      const complaints = visibleJobs.filter(j => {
        if (j.status === "Completed") return false;
        return [j.uniqueId, j.jobSheetNo, j.id, j.customerPhone].some(v =>
          String(v || "").trim().toUpperCase() === term);
      }).map(record => ({kind:"complaint", record,
        key:"job:" + String(record.jobSheetNo || record.id),
        label:`शिकायत ${record.jobSheetNo || record.id || "-"} — ${record.customerName || "ग्राहक"} — ${record.productType || "मशीन"}`}));
      let machines = masterRecords.filter(m =>
        [m.uniqueId, m.mobile, m.customerPhone].some(v => String(v || "").trim().toUpperCase() === term));
      if (!machines.length && !/^\d{10}$/.test(term)) {
        const machineSnap = await getDoc(doc(db, "machine_master", term));
        if (machineSnap.exists()) machines = [{...machineSnap.data(),uniqueId:machineSnap.id}];
      }
      const options = [...complaints, ...machines.map(record => ({kind:"machine",record,
        key:"machine:" + String(record.uniqueId),
        label:`मशीन ${record.uniqueId || "-"} — ${record.customerName || record.companyName || "ग्राहक"} — ${record.productType || ""}`}))];
      const unique = options.filter((item,index) => options.findIndex(x => x.key === item.key) === index);
      setStaffLookupMatches(unique);
      if (unique.length === 0) setStaffMasterMessage("रिकॉर्ड नहीं मिला। नई शिकायत पहले दर्ज करें, या नई जॉब शीट के लिए आगे बढ़ें।");
      else if (unique.length === 1) selectStaffLookupMatch(unique[0]);
      else setStaffMasterMessage(`${unique.length} रिकॉर्ड मिले। सही शिकायत या मशीन चुनें।`);
    } catch(err) {
      setStaffMasterMessage("खोज में समस्या: " + (err?.message || String(err)) + "। चाहें तो मैन्युअल जानकारी भरें।");
    } finally { setStaffLookupBusy(false); }
  };

  const handleOpenBlankNewJob = () => {
    resetJobForm();
    setStaffAmcChoice(""); setStaffUniqueId(""); setStaffMasterMessage("");
    setStaffLookupInput(""); setStaffLookupMatches([]);
    setStaffSubTab("newJobForm");
  };

  const handleFillComplaintToNewJob = (comp) => {
    resetJobForm();
    setSelectedComplaint(comp);
    setStaffUniqueId(String(comp.uniqueId || "").trim().toUpperCase());
    setStaffLookupInput(String(comp.uniqueId || comp.jobSheetNo || ""));
    setStaffLookupMatches([]);
    setStaffAmcChoice("");
    setJobCustName(comp.customerName || "Customer");
    setJobCustPhone(comp.customerPhone || "");
    setJobCustAddress(comp.customerAddress || "");
    setCategoryType(comp.categoryType || "HVAC & Refrigeration");
    setProductType(comp.productType || "Split AC");
    const master = masterRecords.find(m => String(m.uniqueId || "").toUpperCase() === String(comp.uniqueId || "").toUpperCase());
    if (master) applyStaffMaster(master);
    else {
      setUnitModel(comp.unitModel || ""); setUnitSerial(comp.unitSerial || "");
      setIndoorModel(comp.indoorModel || ""); setIndoorSerial(comp.indoorSerial || "");
      setCompressorModel(comp.compressorModel || ""); setCompressorSerial(comp.compressorSerial || "");
      setOutdoorModel(comp.outdoorModel || ""); setOutdoorSerial(comp.outdoorSerial || "");
    }
    setFaultDetails(comp.faultDetails || comp.desc || "");
    // New service work must be entered by staff, not copied from complaint/history.
    setWorkDone("");
    setSparePartOption(
      comp.sparePartOption && comp.sparePartOption !== "-"
        ? comp.sparePartOption
        : "Used Part"
    );
    setSparePartName(
      comp.sparePartName && comp.sparePartName !== "-"
        ? comp.sparePartName
        : ""
    );
    setSparePartModel(
      comp.sparePartModel && comp.sparePartModel !== "-"
        ? comp.sparePartModel
        : ""
    );
    setSlideIndex(0);
    setCheckpointStage(null);
    setStaffSubTab("newJobForm");
  };

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    const compressedBlob = await compressImage(selectedFile);
    const compressedFile = new File([compressedBlob], selectedFile.name, {
      type: "image/jpeg",
    });

    setImageFile(compressedFile);
  };

  const handleJobSubmit = async () => {
    if (savingJob) return;
    if (!jobCustName || !jobCustPhone) {
      alert("कृपया कस्टमर का नाम और मोबाइल नंबर भरें!");
      setCheckpointStage(null);
      setSlideIndex(0);
      return;
    }

    // यदि लॉगिन किया गया नंबर रजिस्टर्ड स्टाफ में नहीं है, तो पूरा काम चलने के बाद भी सेव नहीं करेगा
    if (!isAuthorizedStaff) {
      alert(
        "⚠️ यह नंबर अधिकृत स्टाफ सूची में दर्ज नहीं है, इसलिए आपका कार्य सेव नहीं किया गया है।"
      );
      // फॉर्म सुरक्षित रहे; स्टाफ को एडमिन से अधिकृत कराना होगा।
      return;
    }

    // Validate first. Photo uploads are NOT part of the critical save path.
    // Capture tasks before resetJobForm clears current-job refs.
    const pendingPartPhotos = { ...partPhotoUploadsRef.current };
    const pendingMachinePhotos = { ...machinePhotoUploadsRef.current };
    const completedPartPhotos = { ...partPhotoUrlsRef.current };
    const completedMachinePhotos = { ...machinePhotoUrlsRef.current };
    const photoBackgroundCount = Object.keys(pendingPartPhotos).length + Object.keys(pendingMachinePhotos).length;
    if (!navigator.onLine) {
      alert("इंटरनेट उपलब्ध नहीं है। Unique ID और Firebase सेव की पुष्टि के लिए इंटरनेट जोड़ें। भरा फॉर्म यहीं सुरक्षित है।");
      return;
    }
    // Immediate checks: do not reserve an ID or report success for invalid input.
    const identityPrefix = machineIdPrefix({
      customerName: jobCustName, customerAddress: jobCustAddress,
      productType, unitCapacity, coolerCapacity,
    });
    if (!String(staffUniqueId || "").trim() && !identityPrefix) {
      alert("Unique ID नहीं बन सकती: ग्राहक के 3 अंग्रेजी अक्षर, एरिया का अंग्रेजी अक्षर और प्रोडक्ट चुनें। पहले यह जानकारी सुधारें।");
      return;
    }
    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");

    const jobSheetNo = "JS" + jobCustPhone.slice(-4) + day + month + hours + minutes
      + String(now.getSeconds()).padStart(2,"0") + String(now.getMilliseconds()).padStart(3,"0");

    const activeUsedParts = isUsedPartSelected
      ? usedParts.filter(
          (p) => p.partName.trim() || (parseFloat(p.amount) || 0) > 0 || completedPartPhotos[p.rowId]
        ).map(p => ({
          rowId: p.rowId,
          partName: p.partName,
          qty: p.qty,
          amount: p.amount,
          photoUrl: completedPartPhotos[p.rowId] || p.photoUrl || "",
        }))
      : [];

    // Keep identity photos only for units that still lack one or both numbers.
    const machineFields = usesIndoorOutdoorIdentity
      ? { indoorModel: [indoorModel, indoorSerial], compressorModel: [compressorModel, compressorSerial], outdoorModel: [outdoorModel, outdoorSerial] }
      : usesUnitIdentity
        ? { unitModel: [unitModel, unitSerial] }
        : {};
    const retainedMachinePhotos = Object.fromEntries(Object.entries(completedMachinePhotos)
      .filter(([key]) => !machineFields[key] || machineFields[key].some(value => !String(value || "").trim())));

    // Required machine identity: when a primary unit has incomplete numbers,
    // keep a full-unit photograph. Other components are optional unless identified.
    const primaryMachineKeys = usesUnitIdentity ? ["unitModel"] : [];
    // A blank optional component is not proof that a machine label is missing.
    // Require photo for the actual whole unit or a component with at least one supplied number.
    const missingPhotoKeys = Object.entries(machineFields).filter(([key, pair]) => {
      const values = pair.map(v => String(v || "").trim()).filter(v => v && v !== "-");
      const incomplete = values.length < 2;
      const relevant = primaryMachineKeys.includes(key) || values.length > 0;
      return incomplete && relevant && !retainedMachinePhotos[key] && !pendingMachinePhotos[key];
    }).map(([key]) => key);
    if (missingPhotoKeys.length) {
      alert("इन मशीनों में मॉडल/सीरियल नंबर अधूरा है। उनकी पूरी फोटो लें, फिर सेव करें: " + missingPhotoKeys.join(", "));
      setCheckpointStage(null);
      return;
    }

    const sitePhotosSnapshot = [...sitePhotos];
    const uploadedPhotoUrls = sitePhotosSnapshot
      .map((p) => p.uploadedUrl)
      .filter(Boolean);

    const existingComplaintPhotos = Array.isArray(selectedComplaint?.sitePhotoUrls)
      ? selectedComplaint.sitePhotoUrls
      : [];

    const combinedPhotoUrls = Array.from(
      new Set([...existingComplaintPhotos, ...uploadedPhotoUrls])
    );

    const finalStatus =
      jobStatusType === "Completed"
        ? "Completed"
        : pendingSubOption === "Part Pending"
        ? "Part Pending"
        : "Pending";

    const activeStaffLabel = currentStaffName || "Staff (Unknown)";

    const firstPartName =
      activeUsedParts.length > 0
        ? activeUsedParts[0].partName || "Used Part"
        : sparePartName || "-";

    const updatedRecord = {
      jobSheetNo,
      sourceComplaintNo: selectedComplaint?.jobSheetNo || "",
      amc: selectedComplaint?.amc || "NO",
      uniqueId: staffUniqueId.trim(),
      billNo: billNo || "-",
      amcDate: amcDate || "-",
      customerName: jobCustName,
      customerPhone: jobCustPhone,
      customerAddress: jobCustAddress,
      categoryType,
      productType,
      product: "[" + categoryType + "] " + productType,
      faultDetails: faultDetails || workDone || "-",
      desc:
        workDone ||
        (isAirCoolerSelected
          ? "कूलर जनरल सर्विस एवं केमिकल/पानी से सफाई"
          : "General Service / Repair"),
      status: finalStatus,
      pendingSubOption: jobStatusType === "Pending" ? pendingSubOption : "-",
      // Pending होने पर करने वाले स्टाफ का नाम सेव रहेगा, Complete होने पर अपने आप हट जाएगा
      pendingBy: finalStatus === "Completed" ? "" : activeStaffLabel,
      date:
        day + "/" + month + "/" + now.getFullYear() + " " + hours + ":" + minutes,
      staffName: activeStaffLabel,
      staffPhone: staffPhoneInput || "0000000000",
      location: staffGpsLocation,
      photoURL: combinedPhotoUrls[0] || "",
      sitePhotoUrls: combinedPhotoUrls,
      machinePhotoUrls: retainedMachinePhotos,
      signatureURL: savedSignatureURL,

      unitModel: usesUnitIdentity ? unitModel || "-" : "-",
      unitSerial: usesUnitIdentity ? unitSerial || "-" : "-",
      unitCapacity: isFridgeOrWCSelected ? unitCapacity || "-" : "-",
      condenserInOut: isFridgeOrWCSelected ? condenserInOut || "-" : "-",

      wcTankSize: isWaterCoolerSelected ? `${wcTankSize} Ltr` : "-",
      wcTapCount: isWaterCoolerSelected ? `${wcTapCount} Tap` : "-",
      wcOverflowType: isWaterCoolerSelected ? wcOverflowType || "-" : "-",
      wcCondensingCoilSize: isWaterCoolerSelected
        ? wcCondensingCoilSize || "-"
        : "-",

      indoorModel: usesIndoorOutdoorIdentity ? indoorModel || "-" : "-",
      indoorSerial: usesIndoorOutdoorIdentity ? indoorSerial || "-" : "-",
      outdoorModel: usesIndoorOutdoorIdentity ? outdoorModel || "-" : "-",
      outdoorSerial: usesIndoorOutdoorIdentity ? outdoorSerial || "-" : "-",
      compressorModel: usesIndoorOutdoorIdentity ? compressorModel || "-" : "-",
      compressorSerial: usesIndoorOutdoorIdentity ? compressorSerial || "-" : "-",
      indoorMotorModel: "-",
      indoorMotorSerial: "-",
      outdoorMotorModel: "-",
      outdoorMotorSerial: "-",
      filterClean:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? filterClean
          : "-",
      standType:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? standType
          : "-",
      swingFlapper:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? swingFlapper
          : "-",
      stabilizer:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? stabilizer
          : "-",
      remoteStatus:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? remoteStatus
          : "-",
      outdoorClean:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? outdoorClean
          : "-",
      sectionPressure:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? sectionPressure || "-"
          : "-",
      roomTemp:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? roomTemp || "-"
          : "-",
      voltage:
        categoryType !== "Civil Work" && !isFridgeOrWCSelected
          ? voltage || "-"
          : "-",
      ampere: categoryType !== "Civil Work" ? ampere || "-" : "-",
      compressorAmpere:
        categoryType === "HVAC & Refrigeration" ? compressorAmpere || "-" : "-",
      drainSize:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? drainSize || "-"
          : "-",
      copperPipeSize:
        categoryType === "HVAC & Refrigeration" && !isFridgeOrWCSelected
          ? copperPipeSize || "-"
          : "-",
      wireSizeCore:
        categoryType !== "Civil Work" && !isFridgeOrWCSelected
          ? wireSizeCore || "-"
          : "-",
      insulation:
        categoryType !== "Civil Work" && !isFridgeOrWCSelected
          ? insulation
          : "-",
      phaseR: !isSinglePhaseSelected && phaseR ? phaseR : "-",
      phaseY: !isSinglePhaseSelected && phaseY ? phaseY : "-",
      phaseB: !isSinglePhaseSelected && phaseB ? phaseB : "-",
      ampR: !isSinglePhaseSelected && ampR ? ampR : "-",
      ampY: !isSinglePhaseSelected && ampY ? ampY : "-",
      ampB: !isSinglePhaseSelected && ampB ? ampB : "-",
      coolerSpec: isAirCoolerSelected
        ? {
            workTypes: coolerWorkTypes,
            bodyMaterial: coolerBodyMaterial,
            coolerSubType: coolerSubType,
            capacity: coolerCapacity,
            brandModel: unitModel,
            serialNo: unitSerial,
            totalQty: coolerTotalQty,
          }
        : null,
      coolerChecklist: isAirCoolerSelected
        ? {
            fanMotor: coolerFanMotor,
            waterPump: coolerWaterPump,
            swingBlade: coolerSwingBlade,
            padType: coolerPadType,
            padStatus: coolerPadStatus,
            tankPlumbing: coolerTankPlumbing,
            electrical: coolerElectrical,
            bodyPaint: coolerBodyPaint,
          }
        : null,
      usedParts: activeUsedParts,
      partsTotal: usedPartsTotal,
      serviceCharge: serviceChargeVal,
      totalAmount: grandTotalBill,
      sparePartOption: sparePartOption,
      sparePartName: firstPartName,
      sparePartModel: sparePartModel || "-",
      note: jobNote || "-",
      feedback: customerFeedback || "OK",
    };

    setSavingJob(true);
    setJobSaveProgress("Firebase पर जॉब सेव और Unique ID बना रहे हैं…");

    // Generate/reuse machine ID and save the Job Sheet in one Firestore transaction.
    // Offline saves remain queued; the ID is assigned when the record is synced online.
    if (navigator.onLine) {
      try {
        // This transaction commits the primary jobs document before the UI reports success.
        const identified = await attachMachineIdentity(updatedRecord);
        Object.assign(updatedRecord, identified);
      } catch (err) {
        console.error("Final job save failed", err);
        alert("जॉब शीट सर्वर पर सेव नहीं हुई। भरा हुआ डेटा सुरक्षित है। कारण: " + (err?.message || String(err)));
        setSavingJob(false);
        setJobSaveProgress("");
        return;
      }
    } else {
      updatedRecord.machineIdPending = !updatedRecord.uniqueId;
    }

    const fileToUpload = imageFile;
    // Once Firestore transaction succeeds, never block PDF/Print waiting for photos.
    // Attach each in-flight photo to the permanent job (and machine master) when ready.
    // Tasks continue while this page stays open; browser termination may interrupt them.
    const backgroundTasks = [];
    const failedPhotos = [];
    const pendingPartEntries = Object.entries(pendingPartPhotos);
    const pendingMachineEntries = Object.entries(pendingMachinePhotos).filter(([key]) =>
      !machineFields[key] || machineFields[key].some(v => !String(v || "").trim()));
    if (pendingPartEntries.length) {
      backgroundTasks.push(Promise.allSettled(pendingPartEntries.map(async ([rowId, uploadTask]) => {
        const url = await uploadTask;
        if (!url) throw new Error("स्पेयर पार्ट " + rowId + " की फोटो नहीं मिली");
        return {rowId, url};
      })).then(async results => {
        const newUrls = {};
        results.forEach((result, i) => {
          if (result.status === "fulfilled") newUrls[result.value.rowId] = result.value.url;
          else failedPhotos.push("स्पेयर पार्ट फोटो " + (i + 1));
        });
        if (Object.keys(newUrls).length) {
          const revised = activeUsedParts.map(part => ({...part, photoUrl:newUrls[part.rowId] || part.photoUrl || ""}));
          await updateDoc(doc(db,"jobs",jobSheetNo), {usedParts:revised});
          setLastSubmittedJob(prev => prev?.jobSheetNo === jobSheetNo ? {...prev, usedParts:revised} : prev);
        }
      }));
    }
    if (pendingMachineEntries.length) {
      backgroundTasks.push(Promise.allSettled(pendingMachineEntries.map(async ([key, uploadTask]) => {
        const url = await uploadTask;
        if (!url) throw new Error("मशीन " + key + " की फोटो नहीं मिली");
        return {key,url};
      })).then(async results => {
        const newUrls = {...retainedMachinePhotos};
        results.forEach((result, i) => {
          if (result.status === "fulfilled") newUrls[result.value.key] = result.value.url;
          else failedPhotos.push("मशीन फोटो " + (i + 1));
        });
        if (results.some(r => r.status === "fulfilled")) {
          await updateDoc(doc(db,"jobs",jobSheetNo), {machinePhotoUrls:newUrls});
          await updateDoc(doc(db,"machine_master",updatedRecord.uniqueId), {machinePhotoUrls:newUrls});
          setLastSubmittedJob(prev => prev?.jobSheetNo === jobSheetNo ? {...prev,machinePhotoUrls:newUrls} : prev);
        }
      }));
    }
    if (backgroundTasks.length) {
      setBackgroundSaveStatus("⏳ " + photoBackgroundCount + " फोटो बैकग्राउंड में सेव हो रही हैं। ऐप खुला रखें।");
      Promise.allSettled(backgroundTasks).then(results => {
        if (results.some(r => r.status === "rejected") || failedPhotos.length) {
          const errors = [...failedPhotos, ...results.filter(r=>r.status === "rejected").map(r=>r.reason?.message || "Firebase फोटो अपडेट")];
          setBackgroundSaveStatus("⚠️ जॉब सेव है, लेकिन कुछ फोटो सेव नहीं हुईं: " + errors.join(", ") + ". फोटो पुनः अपलोड करें।");
        } else {
          setBackgroundSaveStatus("✅ सभी बैकग्राउंड मशीन/पार्ट फोटो सेव हो गई हैं।");
        }
      });
    } else {
      setBackgroundSaveStatus("✅ जॉब और उपलब्ध फोटो सेव हैं।");
    }

    const filteredList = jobSheets.filter((j) => j.jobSheetNo !== jobSheetNo);
    setJobSheets([updatedRecord, ...filteredList]);
    setLastSubmittedJob(updatedRecord);
    resetJobForm();
    setStaffSubTab("menu");

    const statusBadge =
      finalStatus === "Completed"
        ? "✅ COMPLETED"
        : `⏳ ${finalStatus.toUpperCase()}`;

    const partsText =
      activeUsedParts.length > 0
        ? `\n<b>इस्तेमाल हुए पार्ट्स:</b> ${activeUsedParts
            .map((p) => {
              const q = parseFloat(p.qty) || 0;
              const a = parseFloat(p.amount) || 0;
              return `${p.partName || "Part"} (${q} × ₹${a} = ₹${(q * a).toFixed(2)})`;
            })
            .join(", ")}`
        : sparePartName && sparePartName !== "-"
        ? `\n<b>पार्ट (${sparePartOption}):</b> ${sparePartName} (${sparePartModel || "-"})`
        : "";

    const telegramMsg =
      `🛠️ <b>STAFF JOB UPDATE</b>\n` +
      `<b>स्टेटस:</b> ${statusBadge}\n` +
      `<b>जॉब / कंप्लेंट नं.:</b> <code>${updatedRecord.jobSheetNo}</code>\n` +
      `<b>कस्टमर:</b> ${updatedRecord.customerName} (${updatedRecord.customerPhone})\n` +
      `<b>पता:</b> ${updatedRecord.customerAddress || "-"}\n` +
      `<b>उत्पाद:</b> ${updatedRecord.product}\n` +
      `<b>किया गया कार्य:</b> ${updatedRecord.desc}${partsText}\n` +
      `<b>सर्विस चार्ज:</b> ₹${serviceChargeVal.toFixed(2)}\n` +
      `<b>कुल बिल:</b> ₹${grandTotalBill.toFixed(2)}\n` +
      `<b>रिमार्क:</b> ${updatedRecord.feedback}\n` +
      `<b>स्टाफ:</b> ${updatedRecord.staffName}\n` +
      `<b>लोकेशन:</b> ${updatedRecord.location}\n` +
      `<b>समय:</b> ${updatedRecord.date}`;

    if (navigator.onLine) {
      sendStaffTelegramAlert(telegramMsg);
      const instaEventTitle =
        finalStatus === "Completed"
          ? "Job Completed"
          : finalStatus === "Part Pending"
          ? "Job Part Pending"
          : `Job Pending (${pendingSubOption})`;
      sendInstagramNotice(instaEventTitle, updatedRecord, activeStaffLabel);
    }

    if (!navigator.onLine) {
      enqueueOfflinePayload({
        type: "JOB_SAVE",
        jobSheetNo,
        record: updatedRecord,
      });
      setSavingJob(false);
      setJobSaveProgress("");
      alert("इंटरनेट नहीं है। जॉब मोबाइल की लंबित सूची में रखी गई है, सर्वर पर सेव की पुष्टि अभी नहीं हुई। ऐप फिर खोलकर सिंक जाँचें।");
      return;
    }

    setSavingJob(false);
    setJobSaveProgress("");
    setBackgroundSaveStatus(prev => "✅ Firebase पर जॉब सेव हुई | Unique ID: " + updatedRecord.uniqueId + " | Job No: " + jobSheetNo + " | " + (backgroundTasks.length ? prev : "उपलब्ध फोटो सेव हैं।"));
    // Archive/photos are secondary; they must never disguise failure of the main job save.
    {
        addDoc(collection(db, "jobSheets"), {
          ...updatedRecord,
          createdAt: serverTimestamp(),
        }).catch((err) => console.error("jobSheets archive error:", err));

        if (fileToUpload) {
          const storageRef = ref(
            storage,
            "job_photos/" + Date.now() + "_" + fileToUpload.name
          );
          const uploadTask = uploadBytesResumable(storageRef, fileToUpload);
          uploadTask.on(
            "state_changed",
            null,
            (err) => console.error("Photo upload bg error:", err),
            () => {
              getDownloadURL(uploadTask.snapshot.ref).then((url) => {
                updateDoc(doc(db, "jobs", jobSheetNo), {
                  photoURL: url,
                  sitePhotoUrls: arrayUnion(url),
                });
              });
            }
          );
        }

        sitePhotosSnapshot.forEach(async (item) => {
          if (!item.uploadedUrl && item.file) {
            try {
              const compressedBlob = await compressImage(item.file);
              const sRef = ref(
                storage,
                `job_photos/${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${item.name}`
              );
              await uploadBytesResumable(sRef, compressedBlob);
              const url = await getDownloadURL(sRef);
              await updateDoc(doc(db, "jobs", jobSheetNo), {
                photoURL: url,
                sitePhotoUrls: arrayUnion(url),
              });
            } catch (e) {
              console.error("Deferred site photo upload error:", e);
            }
          }
        });
      }
  };

  const handleAddStockItem = (e) => {
    e.preventDefault();
    if (!newStockName.trim() || !newStockQty.trim() || !newStockRate.trim()) {
      alert("कृपया पार्ट का नाम, मात्रा और रेट भरें!");
      return;
    }
    const newItem = {
      name: newStockName,
      qty: newStockQty,
      desc: newStockDesc || "-",
      rate: newStockRate,
    };
    setSpareStock([newItem, ...spareStock]);
    setNewStockName("");
    setNewStockQty("");
    setNewStockDesc("");
    setNewStockRate("");
    alert("स्पेयर पार्ट स्टॉक में सफलतापूर्वक जोड़ दिया गया!");
  };

  // लॉगिन किए हुए स्टाफ के असाइन किए गए प्रोडक्ट्स के अनुसार जॉब फिल्टर करना
  const loggedInStaffProfile = registeredStaff.find(
    (s) => s.phone === staffPhoneInput.trim()
  );
  const staffAllowedProducts = Array.isArray(
    loggedInStaffProfile?.assignedProducts
  )
    ? loggedInStaffProfile.assignedProducts
    : [];

  const filterJobsForCurrentStaff = (jobsArray) => {
    if (staffAllowedProducts.length === 0) return jobsArray;
    return jobsArray.filter((job) => {
      const pType = String(job.productType || "").toLowerCase();
      const pFull = String(job.product || "").toLowerCase();
      return staffAllowedProducts.some((allowed) => {
        const aLower = allowed.toLowerCase();
        return pType === aLower || pFull.includes(aLower);
      });
    });
  };

  const onlineComplaintsList = jobSheets.filter(
    (j) => j.status === "Pending" && j.location === "Online Booking"
  );
  const pendingJobsList = jobSheets.filter(
    (j) => j.status === "Pending" || j.status === "Part Pending"
  );
  const completedJobsList = jobSheets.filter((j) => j.status === "Completed");
  const partPendingJobsList = jobSheets.filter(
    (j) =>
      j.status === "Part Pending" ||
      j.sparePartOption === "Pending Part" ||
      j.sparePartOption === "Pending"
  );

  // स्टाफ पोर्टल के लिए फिल्टर की हुई लिस्ट (ताकि 100 कम्प्लेंट में से केवल वही दिखे जो उसे आता है)
  const staffOnlineComplaintsList = filterJobsForCurrentStaff(onlineComplaintsList);
  const staffPendingJobsList = filterJobsForCurrentStaff(pendingJobsList);
  const staffCompletedJobsList = filterJobsForCurrentStaff(completedJobsList);
  const staffPartPendingJobsList = filterJobsForCurrentStaff(partPendingJobsList);

  const completedByStaff = completedJobsList.reduce((acc, job) => {
    const sName = job.staffName || "Unknown Staff";
    if (!acc[sName]) acc[sName] = [];
    acc[sName].push(job);
    return acc;
  }, {});

  const pendingByStaff = pendingJobsList.reduce((acc, job) => {
    const sName = job.staffName || "Unknown Staff";
    if (!acc[sName]) acc[sName] = [];
    acc[sName].push(job);
    return acc;
  }, {});

  const partsPendingByName = partPendingJobsList.reduce((acc, job) => {
    const pName =
      job.sparePartName && job.sparePartName !== "-"
        ? job.sparePartName
        : "General Part Pending";
    if (!acc[pName]) acc[pName] = [];
    acc[pName].push(job);
    return acc;
  }, {});

  const availableYears = Array.from(
    new Set([
      String(new Date().getFullYear()),
      ...attendanceRecords.map((r) => r.year).filter(Boolean),
    ])
  ).sort((a, b) => b.localeCompare(a));

  const subOptionsByCategory = {
    "HVAC & Refrigeration": [
      { value: "Split AC", label: "Split AC (स्प्लिट एसी)" },
      { value: "Window AC", label: "Window AC (विंडो एसी)" },
      { value: "Inverter AC", label: "Inverter AC" },
      { value: "Cassette AC", label: "Cassette AC (कैसेट एसी)" },
      { value: "Ductable AC", label: "Ductable AC (डक्टेबल एसी)" },
      { value: "VRF Unit", label: "VRF Unit" },
      { value: "VRV Unit", label: "VRV Unit" },
      { value: "VRV / VRF System", label: "VRV / VRF System (पुराना रिकॉर्ड)" },
      { value: "AHU Unit", label: "AHU Unit" },
      { value: "Chiller Unit", label: "Chiller Unit (चिलर)" },
      { value: "Refrigerator / Deep Freezer", label: "Refrigerator / Deep Freezer" },
      { value: "Water Cooler", label: "Water Cooler" },
    ],
    "Electrical Work": [
      { value: "Cooler", label: "Cooler (कूलर)" },
      { value: "House Wiring & Panel", label: "House Wiring & Panel" },
      { value: "DB / MCB / MCCB Work", label: "DB / MCB / MCCB Work" },
      { value: "Earthing & Lightning Arrester", label: "Earthing & Lightning Arrester" },
      { value: "Three Phase Industrial Panel", label: "Three Phase Industrial Panel" },
      { value: "Inverter / UPS / Battery Setup", label: "Inverter / UPS / Battery Setup" },
    ],
    "Plumbing Work": [
      { value: "Pipe Fitting & Leakage Repair", label: "Pipe Fitting & Leakage Repair" },
      { value: "Sanitary & Bathroom Fitting", label: "Sanitary & Bathroom Fitting" },
      { value: "Water Tank Installation", label: "Water Tank Installation" },
      { value: "Boring & Submersible Pump Work", label: "Boring & Submersible Pump Work" },
      { value: "Drainage & Sewer Line Fitting", label: "Drainage & Sewer Line Fitting" },
      { value: "Pressure Pump Installation", label: "Pressure Pump Installation" },
    ],
    "Civil Work": [
      { value: "Flooring & Tiling", label: "Flooring & Tiling" },
      { value: "Brickwork & Plastering", label: "Brickwork & Plastering" },
      { value: "RCC Roof & Pillar Casting", label: "RCC Roof & Pillar Casting" },
      { value: "Waterproofing & Leakage Solution", label: "Waterproofing & Leakage Solution" },
      { value: "Foundation & Excavation", label: "Foundation & Excavation" },
      { value: "Wall Putty & Painting", label: "Wall Putty & Painting" },
    ],
  };

  // =========================================================
  // SLIDE-BY-SLIDE WIZARD ARRAY (WORK & BILLING SPLIT IN 3 PARTS)
  // =========================================================
  const buildAllSlides = () => {
    const slides = [
      {
        id: "recordLookup", title: "पुरानी शिकायत / Unique ID से रिकॉर्ड खोजें", type: "recordLookup",
      },
      {
        id: "custName",
        title: "ग्राहक / संस्था का नाम लिखें (Customer Name)",
        type: "text",
        placeholder: "जैसे: Green Leaf Enterprises / रेलवे ऑफिस / ग्राहक का नाम",
        value: jobCustName,
        setter: setJobCustName,
        required: true,
      },
      {
        id: "custAddress",
        title: "लोकेशन / साइट का पूरा पता लिखें (Address)",
        type: "textarea",
        placeholder: "जैसे: नैनी / झूंसी / प्रयागराज...",
        value: jobCustAddress,
        setter: setJobCustAddress,
        required: true,
      },
      {
        id: "billNo",
        title: "बिल नंबर दर्ज करें (Bill No. - वैकल्पिक)",
        type: "text",
        placeholder: "यदि बिल बन चुका है तो नंबर लिखें, वरना आगे बढ़ें",
        value: billNo,
        setter: setBillNo,
      },
      {
        id: "category",
        title: "काम की मुख्य श्रेणी चुनें (Category)",
        type: "choice",
        options: [
          {
            value: "HVAC & Refrigeration",
            label: "❄️ HVAC & Refrigeration (AC, Fridge, Chiller, Water Cooler)",
          },
          {
            value: "Electrical Work",
            label: "⚡ Electrical Work (Cooler, Wiring, Panel, Earthing)",
          },
          {
            value: "Plumbing Work",
            label: "🚰 Plumbing Work (Pipe, Tank, Pump)",
          },
          {
            value: "Civil Work",
            label: "🏗️ Civil Work (Flooring, Plaster, Waterproofing)",
          },
        ],
        value: categoryType,
        onSelect: (val) => selectCategoryValue(val),
      },
      {
        id: "product",
        title: `${categoryType} का उपकरण चुनें`,
        type: "choice",
        options: subOptionsByCategory[categoryType] || [],
        value: productType,
        onSelect: (val) => selectProductValue(val),
      },
      {
        id: "fault",
        title: `${productType} की समस्या / फॉल्ट विवरण लिखें`,
        type: "faultStep",
      },
    ];

    if (isFridgeOrWCSelected) {
      slides.push(
        {
          id: "unitModel", title: "यूनिट — मॉडल और सीरियल नंबर", type: "machinePair",
          modelValue: unitModel, serialValue: unitSerial,
          setModel: setUnitModel, setSerial: setUnitSerial,
        },
        {
          id: "unitCapacity",
          title: "यूनिट कैपेसिटी (Litres में) लिखें",
          type: "text",
          placeholder: "जैसे: 300 Ltr / 500 Ltr",
          value: unitCapacity,
          setter: setUnitCapacity,
        },
        {
          id: "condenserInOut",
          title: "कंडेंसर की स्थिति चुनें (Condenser In / Out)",
          type: "choice",
          options: [
            { value: "OK", label: "OK (सही है)" },
            { value: "In", label: "In (इन)" },
            { value: "Out", label: "Out (आउट)" },
            { value: "Clean / Serviced", label: "Clean / Serviced (सर्विस की गई)" },
            { value: "Choked / Damaged", label: "Choked / Damaged (चोक / खराब)" },
          ],
          value: condenserInOut,
          onSelect: setCondenserInOut,
        },
        {
          id: "compAmp",
          title: "कंप्रेसर एम्पीयर दर्ज करें (Compressor Ampere)",
          type: "text",
          placeholder: "जैसे: 2.4 A",
          value: compressorAmpere,
          setter: setCompressorAmpere,
        },
        {
          id: "unitAmp",
          title: "यूनिट एम्पीयर दर्ज करें (Unit Ampere)",
          type: "text",
          placeholder: "जैसे: 2.8 A",
          value: ampere,
          setter: setAmpere,
        }
      );

      if (isWaterCoolerSelected) {
        slides.push(
          {
            id: "wcTankSize",
            title: "Water Cooler टंकी का साइज चुनें (Litres)",
            type: "choice",
            options: [
              { value: "20", label: "20 Litres" },
              { value: "40", label: "40 Litres" },
              { value: "60", label: "60 Litres" },
              { value: "80", label: "80 Litres" },
              { value: "120", label: "120 Litres" },
              { value: "150", label: "150 Litres" },
            ],
            value: wcTankSize,
            onSelect: setWcTankSize,
          },
          {
            id: "wcTapCount",
            title: "Water Cooler में टोटी कितनी है?",
            type: "choice",
            options: [
              { value: "1", label: "1 टोटी (1 Tap)" },
              { value: "2", label: "2 टोटी (2 Taps)" },
              { value: "3", label: "3 टोटी (3 Taps)" },
            ],
            value: wcTapCount,
            onSelect: setWcTapCount,
          },
          {
            id: "wcOverflow",
            title: "Water Overflow सिस्टम चुनें",
            type: "choice",
            options: [
              { value: "Switch", label: "Switch (स्विच)" },
              { value: "Float Ball", label: "Float Ball (फ्लोट बॉल)" },
              { value: "Electric Unit", label: "Electric Unit (इलेक्ट्रिक यूनिट)" },
            ],
            value: wcOverflowType,
            onSelect: setWcOverflowType,
          },
          {
            id: "wcCoilSize",
            title: "कंडेंसिंग कॉइल साइज लिखें (Condensing Coil Size)",
            type: "text",
            placeholder: "जैसे: 12×14×2 Row",
            value: wcCondensingCoilSize,
            setter: setWcCondensingCoilSize,
          }
        );
      }
    } else if (isAirCoolerSelected) {
      slides.push(
        {
          id: "unitModel", title: "यूनिट का मॉडल नंबर और यूनिट का सीरियल नंबर", type: "machinePair",
          modelValue: unitModel, serialValue: unitSerial,
          setModel: setUnitModel, setSerial: setUnitSerial,
        },
        {
          id: "coolerBodyMat",
          title: "कूलर की बॉडी किस चीज़ की है? (Body Type)",
          type: "choice",
          options: [
            { value: "GI / Metal", label: "जी. आई. / लोहा (GI / Metal)" },
            { value: "Fiber / Plastic", label: "फाइबर / प्लास्टिक (Fiber / Plastic)" },
          ],
          value: coolerBodyMaterial,
          onSelect: setCoolerBodyMaterial,
        },
        {
          id: "coolerSubType",
          title: "कूलर का प्रकार चुनें (Cooler Sub-Type)",
          type: "choice",
          options: [
            { value: "Desert Cooler", label: "डेजर्ट कूलर (Desert Cooler)" },
            { value: "Duct Cooler", label: "डक्ट कूलर (Duct Cooler)" },
            { value: "Tower Cooler", label: "टावर कूलर (Tower Cooler)" },
            { value: "Room / Personal Cooler", label: "रूम कूलर (Room Cooler)" },
          ],
          value: coolerSubType,
          onSelect: setCoolerSubType,
        },
        {
          id: "coolerCap",
          title: "कूलर की क्षमता / टैंक साइज़ लिखें",
          type: "text",
          placeholder: "जैसे: 70 Ltr / 100 Ltr",
          value: coolerCapacity,
          setter: setCoolerCapacity,
        },
        {
          id: "coolerQty",
          title: "कुल कूलर की संख्या दर्ज करें",
          type: "text",
          placeholder: "1",
          value: coolerTotalQty,
          setter: setCoolerTotalQty,
        },
        {
          id: "coolerFan",
          title: "फैन मोटर की स्थिति चुनें (Fan Motor)",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Jam / Bearing Bad", label: "जाम / बेयरिंग खराब" },
            { value: "Winding Burnt", label: "वाइंडिंग जली हुई" },
            { value: "Capacitor Bad", label: "कैपेसिटर खराब" },
          ],
          value: coolerFanMotor,
          onSelect: setCoolerFanMotor,
        },
        {
          id: "coolerPump",
          title: "वाटर पंप की स्थिति चुनें (Submersible Pump)",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Not Pumping", label: "पानी नहीं उठा रहा" },
            { value: "Replace Required", label: "बदलना आवश्यक" },
          ],
          value: coolerWaterPump,
          onSelect: setCoolerWaterPump,
        },
        {
          id: "coolerSwing",
          title: "स्विंग मोटर एवं ब्लेड की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Swing Bad", label: "स्विंग खराब" },
            { value: "Blade Broken", label: "फैन ब्लेड टूटा / असंतुलित" },
          ],
          value: coolerSwingBlade,
          onSelect: setCoolerSwingBlade,
        },
        {
          id: "coolerPadType",
          title: "कूलिंग पैड का प्रकार चुनें (Cooling Pad Type)",
          type: "choice",
          options: [
            { value: "Honeycomb", label: "हनीकॉम्ब (Honeycomb)" },
            { value: "Wood Wool", label: "वुड वूल / घास (Wood Wool)" },
          ],
          value: coolerPadType,
          onSelect: setCoolerPadType,
        },
        {
          id: "coolerPadStat",
          title: "कूलिंग पैड की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "Clean", label: "साफ (Clean)" },
            { value: "Replaceable", label: "बदलने योग्य (Replaceable)" },
          ],
          value: coolerPadStatus,
          onSelect: setCoolerPadStatus,
        },
        {
          id: "coolerTank",
          title: "वाटर टैंक एवं प्लंबिंग की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Leakage", label: "लीकेज है (Leakage)" },
            { value: "Float Valve Bad", label: "फ्लोट वाल्व खराब" },
            { value: "Drain / Pipe Jam", label: "ड्रेन / पाइप जाम" },
          ],
          value: coolerTankPlumbing,
          onSelect: setCoolerTankPlumbing,
        },
        {
          id: "coolerElec",
          title: "इलेक्ट्रिकल एवं वायरिंग की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Rotary Switch Bad", label: "रोटरी स्विच खराब" },
            { value: "Wiring Burnt", label: "वायरिंग कटी / जली" },
            { value: "Plug / Earthing Checked", label: "प्लग / अर्थिंग चेक" },
          ],
          value: coolerElectrical,
          onSelect: setCoolerElectrical,
        },
        {
          id: "coolerPaint",
          title: "बॉडी एवं पेंट की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "सही (OK)" },
            { value: "Rusting", label: "जंग (Rusting)" },
            { value: "Welding Required", label: "वेल्डिंग जरूरत" },
            { value: "Painting Required", label: "प्राइमर एवं पेंटिंग आवश्यक" },
          ],
          value: coolerBodyPaint,
          onSelect: setCoolerBodyPaint,
        }
      );
    } else {
      slides.push(
        ...(usesIndoorOutdoorIdentity ? [
          {
            id: "indoorModel", title: "इंडोर का मॉडल नंबर और इंडोर का सीरियल नंबर", type: "machinePair",
            modelValue: indoorModel, serialValue: indoorSerial,
            setModel: setIndoorModel, setSerial: setIndoorSerial,
          },
          {
            id: "compressorModel", title: "कंप्रेसर का मॉडल नंबर और कंप्रेसर का सीरियल नंबर", type: "machinePair",
            modelValue: compressorModel, serialValue: compressorSerial,
            setModel: setCompressorModel, setSerial: setCompressorSerial,
          },
          {
            id: "outdoorModel", title: "आउटडोर का मॉडल नंबर और आउटडोर का सीरियल नंबर", type: "machinePair",
            modelValue: outdoorModel, serialValue: outdoorSerial,
            setModel: setOutdoorModel, setSerial: setOutdoorSerial,
          },
        ] : usesUnitIdentity ? [
          {
            id: "unitModel", title: "यूनिट का मॉडल नंबर और यूनिट का सीरियल नंबर", type: "machinePair",
            modelValue: unitModel, serialValue: unitSerial,
            setModel: setUnitModel, setSerial: setUnitSerial,
          },
        ] : []),
        {
          id: "filterClean",
          title: "Filter Clean की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK (साफ किया)" },
            { value: "Not OK", label: "Not OK / Damaged" },
            { value: "NA", label: "N/A" },
          ],
          value: filterClean,
          onSelect: setFilterClean,
        },
        {
          id: "standType",
          title: "Stand Type चुनें",
          type: "choice",
          options: [
            { value: "Wall Stand", label: "Wall Stand" },
            { value: "Floor Stand", label: "Floor Stand" },
            { value: "Hanging / Ceiling", label: "Hanging / Ceiling" },
            { value: "Not Required", label: "Not Required" },
          ],
          value: standType,
          onSelect: setStandType,
        },
        {
          id: "swingFlapper",
          title: "Swing / Flapper की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK (सही काम कर रहा है)" },
            { value: "Not Working", label: "Not Working" },
            { value: "Broken", label: "Broken" },
          ],
          value: swingFlapper,
          onSelect: setSwingFlapper,
        },
        {
          id: "stabilizer",
          title: "Stabilizer की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK" },
            { value: "Faulty", label: "Faulty" },
            { value: "Not Installed", label: "Not Installed" },
          ],
          value: stabilizer,
          onSelect: setStabilizer,
        },
        {
          id: "remoteStatus",
          title: "Remote की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK" },
            { value: "Not Working", label: "Not Working" },
            { value: "Missing", label: "Missing" },
          ],
          value: remoteStatus,
          onSelect: setRemoteStatus,
        },
        {
          id: "outdoorClean",
          title: "Outdoor Clean की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK (सर्विस की गई)" },
            { value: "Pending", label: "Pending" },
            { value: "NA", label: "N/A" },
          ],
          value: outdoorClean,
          onSelect: setOutdoorClean,
        },
        {
          id: "roomTemp",
          title: "Room Temp (°C) दर्ज करें",
          type: "text",
          placeholder: "जैसे: 24°C",
          value: roomTemp,
          setter: setRoomTemp,
        },
        {
          id: "suctionPressure",
          title: "Suction Pressure दर्ज करें",
          type: "text",
          placeholder: "जैसे: 120 PSI",
          value: sectionPressure,
          setter: setSectionPressure,
        },
        {
          id: "drainSize",
          title: "Drain With Size दर्ज करें",
          type: "text",
          placeholder: "जैसे: 1 inch PVC",
          value: drainSize,
          setter: setDrainSize,
        },
        {
          id: "copperPipeSize",
          title: "Copper Pipe Size दर्ज करें",
          type: "text",
          placeholder: "जैसे: 1/4 & 1/2",
          value: copperPipeSize,
          setter: setCopperPipeSize,
        },
        {
          id: "wireSizeCore",
          title: "Wire Size & Core दर्ज करें",
          type: "text",
          placeholder: "जैसे: 2.5 sqmm 3 Core",
          value: wireSizeCore,
          setter: setWireSizeCore,
        },
        {
          id: "insulation",
          title: "Insulation की स्थिति चुनें",
          type: "choice",
          options: [
            { value: "OK", label: "OK" },
            { value: "Damaged", label: "Damaged" },
            { value: "Replaced", label: "Replaced" },
          ],
          value: insulation,
          onSelect: setInsulation,
        },
        {
          id: "voltage",
          title: "Voltage दर्ज करें",
          type: "text",
          placeholder: isSinglePhaseSelected ? "जैसे: 230V" : "जैसे: 415V / 230V",
          value: voltage,
          setter: setVoltage,
        },
        {
          id: "compressorAmpere",
          title: "Compressor Ampere दर्ज करें",
          type: "text",
          placeholder: "जैसे: 6.5 A",
          value: compressorAmpere,
          setter: setCompressorAmpere,
        },
        {
          id: "unitAmpere",
          title: "Unit Ampere दर्ज करें",
          type: "text",
          placeholder: "जैसे: 7.2 A",
          value: ampere,
          setter: setAmpere,
        }
      );

      if (!isSinglePhaseSelected) {
        slides.push(
          {
            id: "phaseR",
            title: "R-Phase Voltage दर्ज करें",
            type: "text",
            placeholder: "R Voltage",
            value: phaseR,
            setter: setPhaseR,
          },
          {
            id: "phaseY",
            title: "Y-Phase Voltage दर्ज करें",
            type: "text",
            placeholder: "Y Voltage",
            value: phaseY,
            setter: setPhaseY,
          },
          {
            id: "phaseB",
            title: "B-Phase Voltage दर्ज करें",
            type: "text",
            placeholder: "B Voltage",
            value: phaseB,
            setter: setPhaseB,
          },
          {
            id: "ampR",
            title: "R-Phase Ampere दर्ज करें",
            type: "text",
            placeholder: "R Ampere",
            value: ampR,
            setter: setAmpR,
          },
          {
            id: "ampY",
            title: "Y-Phase Ampere दर्ज करें",
            type: "text",
            placeholder: "Y Ampere",
            value: ampY,
            setter: setAmpY,
          },
          {
            id: "ampB",
            title: "B-Phase Ampere दर्ज करें",
            type: "text",
            placeholder: "B Ampere",
            value: ampB,
            setter: setAmpB,
          }
        );
      }
    }

    // भाग 1: किया गया कार्य
    slides.push({
      id: "workDoneOnly",
      title: "किया गया कार्य (Work Done)",
      type: "textarea",
      placeholder: isAirCoolerSelected
        ? "कूलर जनरल सर्विस एवं केमिकल/पानी से सफाई"
        : "किया गया कार्य लिखें...",
      value: workDone,
      setter: setWorkDone,
    });

    // भाग 2: स्पेयर पार्ट विकल्प
    slides.push({
      id: "sparePartChoiceOnly",
      title: "स्पेयर पार्ट विकल्प चुनें",
      type: "choice",
      options: [
        { value: "Used Part", label: "Used Part (इस्तेमाल किया गया)" },
        { value: "Pending Part", label: "Pending Part (पार्ट मंगवाना है)" },
        { value: "No Part Used", label: "No Part Used (कोई पार्ट नहीं लगा)" },
      ],
      value: sparePartOption,
      onSelect: setSparePartOption,
    });

    // भाग 3: स्पेयर पार्ट्स विवरण, सर्विस चार्ज एवं टोटल बिल
    slides.push({
      id: "workBilling",
      title: "स्पेयर पार्ट्स विवरण, सर्विस चार्ज एवं टोटल बिल",
      type: "partsAndBillStep",
    });

    // अंतिम चरण: स्टेटस, फोटो और हस्ताक्षर
    slides.push({
      id: "statusSign",
      title: "जॉब स्टेटस, फोटो और कस्टमर हस्ताक्षर (Final Step)",
      type: "statusSignStep",
    });

    return slides;
  };

  const allJobSlides = buildAllSlides();
  const safeSlideIndex = Math.min(slideIndex, allJobSlides.length - 1);
  const currentSlide = allJobSlides[safeSlideIndex];

  const getSlideDisplayValue = (slide) => {
    if (!slide) return "-";
    if (slide.type === "faultStep") {
      const wt =
        isAirCoolerSelected && coolerWorkTypes.length > 0
          ? `[${coolerWorkTypes.join(", ")}] `
          : "";
      return `${wt}${faultDetails || "-"}`;
    }
    if (slide.type === "partsAndBillStep") {
      const partsSummary = isUsedPartSelected
        ? usedParts
            .filter((p) => p.partName.trim())
            .map((p) => `${p.partName} (${p.qty}×₹${p.amount || 0})`)
            .join(", ")
        : sparePartOption === "Pending Part"
        ? `Pending: ${sparePartName || "-"}`
        : "No Part Used";
      return `${partsSummary || "No Parts"} | सर्विस चार्ज: ₹${serviceChargeVal.toFixed(
        2
      )} | कुल बिल: ₹${grandTotalBill.toFixed(2)}`;
    }
    if (slide.type === "choice") {
      const found = (slide.options || []).find((o) => o.value === slide.value);
      return found ? found.label : slide.value || "-";
    }
    return slide.value && String(slide.value).trim() !== ""
      ? String(slide.value)
      : "-";
  };

  const advanceAfterIndex = (idx) => {
    const workBillingIdx = allJobSlides.findIndex(
      (s) => s.id === "workBilling"
    );
    if (allJobSlides[idx]?.id === "category") {
      setCheckpointStage(1);
    } else if (allJobSlides[idx]?.id === "outdoorMotorSerial") {
      setCheckpointStage(2);
    } else if (idx === workBillingIdx) {
      setCheckpointStage(3);
    } else {
      setSlideIndex(Math.min(allJobSlides.length - 1, idx + 1));
    }
  };

  const goNextSlide = () => {
    if (currentSlide?.required) {
      if (currentSlide.id === "custName" && !jobCustName.trim()) {
        alert("कृपया कस्टमर का नाम लिखें!");
        return;
      }
      if (currentSlide.id === "custPhone" && jobCustPhone.trim().length < 10) {
        alert("कृपया सही 10 अंकों का मोबाइल नंबर लिखें!");
        return;
      }
      if (currentSlide.id === "custAddress" && !jobCustAddress.trim()) {
        alert("कृपया साइट का पता लिखें!");
        return;
      }
    }
    advanceAfterIndex(safeSlideIndex);
  };

  // पीछे का तीर हमेशा पिछला पॉइंट खोले, बीच की summary पर न रोके।
  const goPrevSlide = () => {
    setCheckpointStage(null);
    setSlideIndex((prev) => Math.max(0, prev - 1));
  };

  // Summary के किसी भी पॉइंट पर टैप करने से वही पॉइंट खुलेगा।
  const openJobSlideForCorrection = (index) => {
    setCheckpointStage(null);
    setSlideIndex(Math.max(0, Math.min(allJobSlides.length - 1, index)));
  };

  const goBackFromSummary = () => {
    const previousIndex = checkpointStage === 1
      ? allJobSlides.findIndex((slide) => slide.id === "category")
      : checkpointStage === 2
      ? allJobSlides.findIndex((slide) => slide.id === "outdoorMotorSerial")
      : allJobSlides.findIndex((slide) => slide.id === "workBilling");
    openJobSlideForCorrection(previousIndex >= 0 ? previousIndex : 0);
  };

  const handleContinueFromSummary = () => {
    const stage = checkpointStage;
    setCheckpointStage(null);
    if (stage === 1) setSlideIndex(Math.max(0, allJobSlides.findIndex(s => s.id === "product")));
    else if (stage === 2) setSlideIndex(Math.max(0, allJobSlides.findIndex(s => s.id === "faultDetails")));
    else if (stage === 3) {
      const finalIdx = allJobSlides.findIndex((s) => s.id === "statusSign");
      setSlideIndex(finalIdx >= 0 ? finalIdx : allJobSlides.length - 1);
    }
  };

  if (activeTab === "printSheet") {
    return (
      <div style={{ padding: "12px", background: "#f4f6f9", minHeight: "100vh" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            style={{
              marginBottom: "10px",
              padding: "8px 14px",
              background: "#475569",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              fontWeight: "bold",
              cursor: "pointer",
            }}
          >
            ← मुख्य मेनू (Home) पर वापस जाएं
          </button>
          <JobSheet />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        fontFamily: "sans-serif",
        maxWidth: "800px",
        margin: "0 auto",
        padding: "15px",
        background: "#f4f6f9",
        minHeight: "100vh",
      }}
    >
      {/* ADMIN: STAFF PRODUCTS ASSIGNMENT MODAL */}
      {editingStaffProducts && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(15, 23, 42, 0.65)",
            zIndex: 9998,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "15px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              maxWidth: "480px",
              width: "100%",
              padding: "18px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              maxHeight: "85vh",
            }}
          >
            <h3 style={{ margin: "0 0 4px 0", color: "#0f766e", fontSize: "17px" }}>
              📦 {editingStaffProducts.name} — Products चुनें
            </h3>
            <p style={{ margin: "0 0 12px 0", fontSize: "12px", color: "#475569" }}>
              जिन प्रोडक्ट्स पर आप टिक करेंगे, इस स्टाफ को केवल उन्हीं प्रोडक्ट्स की कम्प्लेंट व जॉब्स दिखेंगी (ताकि लिस्ट लंबी न हो)।
            </p>

            <div
              style={{
                display: "flex",
                gap: "8px",
                marginBottom: "8px",
              }}
            >
              <button
                type="button"
                onClick={() =>
                  setEditingStaffProducts({
                    ...editingStaffProducts,
                    assignedProducts: [...ALL_ASSIGNABLE_PRODUCTS],
                  })
                }
                style={{
                  padding: "4px 10px",
                  fontSize: "11px",
                  background: "#e0f2fe",
                  color: "#0369a1",
                  border: "1px solid #bae6fd",
                  borderRadius: "4px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                सभी चुनें (Select All)
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingStaffProducts({
                    ...editingStaffProducts,
                    assignedProducts: [],
                  })
                }
                style={{
                  padding: "4px 10px",
                  fontSize: "11px",
                  background: "#fee2e2",
                  color: "#b91c1c",
                  border: "1px solid #fecaca",
                  borderRadius: "4px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                सभी हटाएं (Clear All)
              </button>
            </div>

            <div
              style={{
                flex: 1,
                overflowY: "auto",
                border: "1.5px solid #cbd5e1",
                borderRadius: "8px",
                padding: "10px",
                background: "#f8fafc",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              {ALL_ASSIGNABLE_PRODUCTS.map((prod) => {
                const currentList = editingStaffProducts.assignedProducts || [];
                const checked = currentList.includes(prod);
                return (
                  <label
                    key={prod}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "8px 10px",
                      background: checked ? "#f0fdfa" : "#ffffff",
                      border: checked
                        ? "1.5px solid #14b8a6"
                        : "1px solid #e2e8f0",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "13px",
                      fontWeight: checked ? "bold" : "normal",
                      color: "#0f172a",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const nextList = e.target.checked
                          ? [...currentList, prod]
                          : currentList.filter((item) => item !== prod);
                        setEditingStaffProducts({
                          ...editingStaffProducts,
                          assignedProducts: nextList,
                        });
                      }}
                      style={{ width: "17px", height: "17px" }}
                    />
                    <span>{prod}</span>
                  </label>
                );
              })}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "14px",
              }}
            >
              <button
                type="button"
                onClick={() => setEditingStaffProducts(null)}
                style={{
                  padding: "10px 16px",
                  background: "#e2e8f0",
                  color: "#334155",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveStaffAssignedProducts(
                    editingStaffProducts.phone,
                    editingStaffProducts.assignedProducts || []
                  );
                  setEditingStaffProducts(null);
                }}
                style={{
                  padding: "10px 18px",
                  background: "#0f766e",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                ✅ Products सेव करें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* फुल-स्क्रीन सिग्नेचर मॉडल */}
      {isSignatureModalOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "#ffffff",
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "15px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "2px solid #e2e8f0",
              paddingBottom: "10px",
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: "#0f172a", fontSize: "18px" }}>
                ✍️ कस्टमर हस्ताक्षर (Customer Signature)
              </h3>
              <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#64748b" }}>
                नीचे खाली बॉक्स में हस्ताक्षर करें
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsSignatureModalOpen(false)}
              style={{
                padding: "6px 12px",
                background: "#ef4444",
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                fontWeight: "bold",
                cursor: "pointer",
              }}
            >
              ✕ बंद करें
            </button>
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              margin: "10px 0",
            }}
          >
            <canvas
              ref={fullCanvasRef}
              onMouseDown={startFullDrawing}
              onMouseMove={drawFull}
              onMouseUp={stopFullDrawing}
              onMouseLeave={stopFullDrawing}
              onTouchStart={startFullDrawing}
              onTouchMove={drawFull}
              onTouchEnd={stopFullDrawing}
              style={{
                border: "2px dashed #2563eb",
                borderRadius: "8px",
                background: "#f8fafc",
                touchAction: "none",
                cursor: "crosshair",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={clearFullSignature}
              style={{
                flex: 1,
                padding: "14px",
                background: "#f59e0b",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                fontWeight: "bold",
                fontSize: "15px",
                cursor: "pointer",
              }}
            >
              🔄 साफ करें (Clear)
            </button>
            <button
              type="button"
              onClick={saveFullSignature}
              style={{
                flex: 2,
                padding: "14px",
                background: "#166534",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                fontWeight: "bold",
                fontSize: "15px",
                cursor: "pointer",
              }}
            >
              ✔ हस्ताक्षर सेव करें (Done)
            </button>
          </div>
        </div>
      )}

      {!isFillingJobSheet && (
        <>
          {/* TOP HEADER WITH CENTER LOGO */}
          <div
            className="no-print"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 16px",
              background: "#fff",
              borderRadius: "10px",
              marginBottom: "16px",
              boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
            }}
          >
            <div style={{ width: "80px" }}></div>
            <div style={{ textAlign: "center" }}>
              <AppCubeLogo size={66} />
            </div>
            <div style={{ textAlign: "right", fontSize: "11px", width: "80px" }}>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: "14px",
                  background: isOnline ? "#dcfce7" : "#fef3c7",
                  color: isOnline ? "#166534" : "#92400e",
                  fontWeight: "bold",
                  display: "inline-block",
                }}
              >
                {isOnline ? "🟢 Online" : "🟠 Offline"}
              </span>
              {pendingSyncCount > 0 && (
                <div
                  style={{
                    marginTop: "4px",
                    color: "#b45309",
                    fontWeight: "bold",
                  }}
                >
                  Sync: {pendingSyncCount}
                </div>
              )}
            </div>
          </div>

          {activeTab !== "home" && (
            <div
              className="no-print"
              style={{
                marginBottom: "15px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                width: "100%",
                boxSizing: "border-box",
                gap: "8px",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTab("home");
                  setAdminMainTab("menu");
                  setInspectedJob(null);
                  setLastSubmittedJob(null);
                  setSelectedStaffFolder(null);
                  setExpandedJobNo(null);
                  setAttSelectedYear(null);
                  setAttSelectedMonth(null);
                  setAttSelectedStaffPhone(null);
                }}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "8px 14px",
                  backgroundColor: "#475569",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  fontSize: "13px",
                }}
              >
                ⬅ मुख्य मेनू (Home) पर वापस जाएं
              </button>

              {(inspectedJob || lastSubmittedJob) && <button
                type="button"
                onClick={() => setActiveTab("printSheet")}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "8px 14px",
                  backgroundColor: "#1e3a8a",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  fontSize: "13px",
                }}
              >
                🖨️ Print Job Sheet
              </button>}
            </div>
          )}
        </>
      )}

      {activeTab === "home" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            marginTop: "4px",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "4px" }}>
            <h3 style={{ margin: "0 0 5px 0", color: "#1e293b", fontSize: "20px" }}>
              पोर्टल चुनें (Select Portal)
            </h3>
            <p style={{ margin: "0", fontSize: "13px", color: "#64748b" }}>
              कृपया आगे बढ़ने के लिए अपना संबंधित पोर्टल चुनें:
            </p>
          </div>

          <div
            onClick={() => setActiveTab("complaint")}
            style={{
              background: "#fff",
              borderLeft: "5px solid #2563eb",
              padding: "20px 18px",
              borderRadius: "10px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
              cursor: "pointer",
            }}
          >
            <h3
              style={{
                margin: "0 0 6px 0",
                color: "#2563eb",
                fontSize: "18px",
                textAlign: "center",
              }}
            >
              👤 कस्टमर पोर्टल (Customer Portal)
            </h3>
            <p
              style={{
                margin: "0",
                fontSize: "13px",
                color: "#475569",
                textAlign: "center",
              }}
            >
              अपनी शिकायत दर्ज करें और पुरानी जॉब-शीट्स देखें
            </p>
          </div>

          <div
            onClick={() => setActiveTab("staff")}
            style={{
              background: "#fff",
              borderLeft: "5px solid #166534",
              padding: "20px 18px",
              borderRadius: "10px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
              cursor: "pointer",
            }}
          >
            <h3
              style={{
                margin: "0 0 6px 0",
                color: "#166534",
                fontSize: "18px",
                textAlign: "center",
              }}
            >
              🛠️ फ़ील्ड स्टाफ पोर्टल
            </h3>
            <p
              style={{
                margin: "0",
                fontSize: "13px",
                color: "#475569",
                textAlign: "left",
              }}
            >
              मोबाइल नंबर, OTP
            </p>
          </div>

          <div
            onClick={() => {
              setActiveTab("admin");
              setAdminMainTab("menu");
            }}
            style={{
              background: "#fff",
              borderLeft: "5px solid #d97706",
              padding: "20px 18px",
              borderRadius: "10px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
              cursor: "pointer",
            }}
          >
            <h3
              style={{
                margin: "0 0 6px 0",
                color: "#d97706",
                fontSize: "18px",
                textAlign: "center",
              }}
            >
              📊 एडमिन &amp; ऑफिस स्टाफ पैनल (Office Login)
            </h3>
            <p
              style={{
                margin: "0",
                fontSize: "13px",
                color: "#475569",
                textAlign: "left",
              }}
            >
              स्टाफ-वाइज जॉब फोल्डर, स्पेयर पार्ट्स स्टॉक
            </p>
          </div>
        </div>
      )}

      {/* 1. कस्टमर पोर्टल */}
      {activeTab === "complaint" && (
        <div
          style={{
            background: "#fff",
            padding: "15px",
            borderRadius: "8px",
            boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
          }}
        >
          <h3>कस्टमर पोर्टल</h3>
          {!custLoggedIn ? (
            <form
              onSubmit={handleCustomerLogin}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <p style={{ margin: "0", fontSize: "13px", color: "#64748b" }}>
                शिकायत के लिए मोबाइल नंबर या मशीन Unique ID दर्ज करें:
              </p>
              <input
                type="text"
                maxLength="48"
                placeholder="मोबाइल नंबर / Unique ID दर्ज करें"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                style={inputStyle}
                required
              />
              <button
                type="submit"
                style={{
                  padding: "12px",
                  backgroundColor: "#007bff",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                आगे बढ़ें
              </button>
            </form>
          ) : (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "#f1f5f9",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  fontSize: "14px",
                  marginBottom: "15px",
                }}
              >
                <span>
                  {customerLoginByUid ? "मशीन की शिकायत दर्ज करें" : <>स्वागत है! मोबाइल: <strong>{custPhone}</strong></>}
                </span>
                <button
                  type="button"
                  onClick={() => { setCustLoggedIn(false); setCustomerLoginByUid(false); setCustPhone(""); setCustomerFoundMachine(null); setCustNameInput(""); setCustAddressInput(""); }}
                  style={{
                    padding: "4px 8px",
                    background: "#dc3545",
                    color: "#fff",
                    border: "none",
                    borderRadius: "4px",
                    fontSize: "11px",
                    cursor: "pointer",
                  }}
                >
                  लॉगआउट
                </button>
              </div>

              <form
                onSubmit={handleNewComplaint}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  borderBottom: "1px solid #e2e8f0",
                  paddingBottom: "15px",
                  marginBottom: "15px",
                }}
              >
                <h4 style={{ margin: "0", color: "#007bff" }}>
                  नई शिकायत दर्ज करें (New Complaint)
                </h4>

                {!customerFoundMachine && <>
                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  कस्टमर का पूरा नाम (Customer Name):
                </label>
                <input
                  type="text"
                  placeholder="अपना पूरा नाम दर्ज करें"
                  value={custNameInput}
                  readOnly={Boolean(customerFoundMachine)}
                  onChange={(e) => setCustNameInput(e.target.value)}
                  style={inputStyle}
                  required
                />

                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  कस्टमर का पूरा पता (Full Address):
                </label>
                <textarea
                  rows="2"
                  placeholder="लोकेशन/पता विस्तार से लिखें..."
                  value={custAddressInput}
                  readOnly={Boolean(customerFoundMachine)}
                  onChange={(e) => setCustAddressInput(e.target.value)}
                  style={inputStyle}
                  required
                />

                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  मुख्य श्रेणी (Main Category):
                </label>
                <select
                  value={categoryType}
                  disabled={Boolean(customerFoundMachine)}
                  onChange={handleCategoryChange}
                  style={inputStyle}
                >
                  <option value="HVAC & Refrigeration">
                    HVAC &amp; Refrigeration (एसी, फ्रिज, चिलर, VRV)
                  </option>
                  <option value="Electrical Work">
                    Electrical Work (कूलर, इलेक्ट्रिकल कार्य)
                  </option>
                  <option value="Plumbing Work">Plumbing Work (प्लंबिंग)</option>
                  <option value="Civil Work">Civil Work (सिविल कार्य)</option>
                </select>

                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  संबंधित कार्य / उत्पाद (Sub-Option):
                </label>
                <select
                  value={productType}
                  disabled={Boolean(customerFoundMachine)}
                  onChange={(e) => setProductType(e.target.value)}
                  style={inputStyle}
                >
                  {productType === "Split / Window AC" && (
                    <option value="Split / Window AC">Split / Window AC (पुराना रिकॉर्ड)</option>
                  )}
                  {(subOptionsByCategory[categoryType] || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                </>}

                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  समस्या का विवरण:
                </label>
                <textarea
                  rows="3"
                  placeholder="क्या समस्या आ रही है विस्तार से लिखें..."
                  value={problemDesc}
                  onChange={(e) => setProblemDesc(e.target.value)}
                  style={inputStyle}
                  required
                />

                <label style={{ fontWeight: "bold", fontSize: "13px" }}>
                  यूनिट / समस्या की फोटो अपलोड करें:
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleCustPhotoChange}
                  style={{ padding: "6px" }}
                />

                {custPhotos.length > 0 && (
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {custPhotos.map((p, idx) => (
                      <div key={idx} style={{ position: "relative" }}>
                        <img
                          src={p.previewUrl}
                          alt={`फोटो ${idx + 1}`}
                          style={{
                            width: "72px",
                            height: "72px",
                            objectFit: "cover",
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustPhotos((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          style={{
                            position: "absolute",
                            top: "-6px",
                            right: "-6px",
                            width: "20px",
                            height: "20px",
                            borderRadius: "50%",
                            border: "none",
                            background: "#dc2626",
                            color: "#fff",
                            fontSize: "11px",
                            cursor: "pointer",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  style={{
                    padding: "12px",
                    backgroundColor: "#166534",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    fontWeight: "bold",
                    cursor: "pointer",
                  }}
                >
                  शिकायत सबमिट करें
                </button>
              </form>

              {!customerLoginByUid && <div>
                <h4 style={{ margin: "0 0 10px 0" }}>
                  आपकी शिकायतें और जॉब हिस्ट्री:
                </h4>
                {jobSheets.filter((j) => j.customerPhone === custPhone).length ===
                0 ? (
                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                    कोई पुरानी शिकायत या जॉब शीट नहीं मिली।
                  </p>
                ) : (
                  jobSheets
                    .filter((j) => j.customerPhone === custPhone)
                    .map((job) => {
                      const vState = getJobCardVisualState(job);
                      return (
                        <div
                          key={job.jobSheetNo}
                          style={{
                            border: `1.5px solid ${vState.cardBorder}`,
                            padding: "10px",
                            borderRadius: "6px",
                            marginBottom: "10px",
                            background: vState.cardBg,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "13px",
                              fontWeight: "bold",
                            }}
                          >
                            <span>
                              {job.jobSheetNo} ({job.customerName})
                            </span>
                            <span
                              style={{
                                color:
                                  job.status === "Completed"
                                    ? "#166534"
                                    : vState.type === "partPending"
                                    ? "#c2410c"
                                    : "#a16207",
                              }}
                            >
                              {job.status}
                            </span>
                          </div>
                          <div style={{ fontSize: "13px", marginTop: "4px" }}>
                            {job.product} - {job.desc}
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              color: "#475569",
                              marginTop: "4px",
                            }}
                          >
                            पता: {job.customerAddress} | तारीख: {job.date}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>}
            </div>
          )}
        </div>
      )}

      {/* 2. फ़ील्ड स्टाफ पोर्टल */}
      {activeTab === "staff" && (
        <div
          style={{
            background: isFillingJobSheet ? "transparent" : "#fff",
            padding: isFillingJobSheet ? "0" : "15px",
            borderRadius: isFillingJobSheet ? "0" : "8px",
            boxShadow: isFillingJobSheet
              ? "none"
              : "0 2px 5px rgba(0,0,0,0.05)",
          }}
        >
          {!isFillingJobSheet && (
            <div className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, overflowWrap: "anywhere" }}>
                {staffLoggedIn ? (currentStaffName?.trim() || "स्टाफ") : "फ़ील्ड स्टाफ लॉगिन"}
              </h3>
              {staffLoggedIn && (
                <button
                  type="button"
                  onClick={() => setManqubeHelpOpen((wasOpen) => !wasOpen)}
                  aria-expanded={manqubeHelpOpen}
                  style={{ padding: "10px 12px", background: "#1d4ed8", color: "#fff", border: 0, borderRadius: "8px", fontWeight: 700, cursor: "pointer", fontSize: "13px" }}
                >
                  🤖 MANQUBE AI HELP
                </button>
              )}
            </div>
          )}
          {!isFillingJobSheet && staffLoggedIn && manqubeHelpOpen && (
            <div className="no-print" style={{ padding: "12px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px", marginBottom: "12px" }}>
              <div style={{ fontWeight: 700, marginBottom: "8px" }}>MANQUBE AI HELP</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" }}>
                {[
                  ["💬", "AI Chat"],
                  ["🎤", "AI Voice"],
                  ["📹", "AI Video"],
                ].map(([symbol, label]) => (
                  <button key={label} type="button" disabled title="MANQUBE AI सर्वर जुड़ने पर उपलब्ध होगा"
                    style={{ padding: "12px 5px", border: "1px solid #cbd5e1", background: "#fff", borderRadius: "8px", opacity: 0.65, cursor: "not-allowed", fontWeight: 600, fontSize: "12px" }}>
                    {symbol} {label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: "12px", color: "#475569", marginTop: "8px" }}>
                AI सर्वर कनेक्ट होने के बाद चैट, वॉइस और वीडियो चालू होंगे।
              </div>
            </div>
          )}
          {!staffLoggedIn ? (
            <div>
              {otpStep === 1 ? (
                <form
                  onSubmit={handleSendOtp}
                  style={{ display: "flex", flexDirection: "column", gap: "12px" }}
                >
                  <p style={{ margin: "0", fontSize: "13px", color: "#64748b" }}>
                    अपना मोबाइल नंबर दर्ज करें:
                  </p>
                  <input
                    type="tel"
                    maxLength="10"
                    placeholder="10 अंकों का मोबाइल नंबर"
                    value={staffPhoneInput}
                    onChange={(e) => setStaffPhoneInput(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <button
                    type="submit"
                    style={{
                      padding: "12px",
                      backgroundColor: "#166534",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    OTP भेजें
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={handleVerifyOtp}
                  style={{ display: "flex", flexDirection: "column", gap: "12px" }}
                >
                  <div style={{ fontSize: "13px", color: "#475569" }}>
                    नंबर <strong>{staffPhoneInput}</strong> पर OTP भेजा गया है।
                  </div>
                  <label style={{ fontWeight: "bold" }}>OTP दर्ज करें:</label>
                  <input
                    type="text"
                    maxLength="4"
                    placeholder="4 अंकों का OTP"
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <button
                    type="submit"
                    style={{
                      padding: "12px",
                      backgroundColor: "#166534",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    OTP सत्यापित करें और लॉगिन करें
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div>
              {!isFillingJobSheet && (
                <div
                  className="no-print"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "15px",
                    background: "#f8fafc",
                    padding: "10px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "13px" }}>
                      स्टाफ: <strong>{currentStaffName}</strong>
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: isAuthorizedStaff ? "#166534" : "#b45309",
                        fontWeight: "bold",
                      }}
                    >
                      {isAuthorizedStaff
                        ? "● Duty IN Active (GPS रूट रिकॉर्ड हो रहा है)"
                        : "● Guest / Unregistered Login (अंत में सेव नहीं होगा)"}
                    </div>
                    {staffAllowedProducts.length > 0 && (
                      <div
                        style={{
                          fontSize: "11px",
                          color: "#0f766e",
                          marginTop: "2px",
                        }}
                      >
                        📦 Assigned Products: {staffAllowedProducts.join(", ")}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleStaffLogout}
                    style={{
                      padding: "6px 12px",
                      background: "#ef4444",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      fontSize: "12px",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    लॉग आउट (Duty OUT)
                  </button>
                </div>
              )}

              {!isFillingJobSheet && lastSubmittedJob && backgroundSaveStatus && (
                <div role="status" aria-live="polite" className="no-print" style={{padding:"10px",margin:"8px 0",borderRadius:"8px",background:"#ecfdf5",color:"#065f46",fontWeight:"bold"}}>
                  {backgroundSaveStatus}
                </div>
              )}
              {!isFillingJobSheet && lastSubmittedJob && (
                <PrintableJobSheet
                  job={lastSubmittedJob}
                  onClose={() => setLastSubmittedJob(null)}
                />
              )}

              {staffSubTab === "menu" && (
                <div
                  className="no-print"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLastSubmittedJob(null);
                      handleOpenBlankNewJob();
                    }}
                    style={{
                      padding: "14px",
                      backgroundColor: "#166534",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "bold",
                      fontSize: "15px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    ➕ नई जॉब शीट भरें (New Job Sheet)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("onlineComplaints")}
                    style={{
                      padding: "14px",
                      backgroundColor: "#3b82f6",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "bold",
                      fontSize: "15px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    📋 ऑनलाइन शिकायतें देखें ({staffOnlineComplaintsList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("pending")}
                    style={{
                      padding: "14px",
                      backgroundColor: "#f59e0b",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "bold",
                      fontSize: "15px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    ⏳ पेंडिंग जॉब्स ({staffPendingJobsList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("completed")}
                    style={{
                      padding: "14px",
                      backgroundColor: "#0ea5e9",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "bold",
                      fontSize: "15px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    ✅ कम्पलीट जॉब्स ({staffCompletedJobsList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("partPending")}
                    style={{
                      padding: "14px",
                      backgroundColor: "#8b5cf6",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "bold",
                      fontSize: "15px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    ⚙️ स्पेयर पार्ट पेंडिंग ({staffPartPendingJobsList.length})
                  </button>
                </div>
              )}

              {staffSubTab === "onlineComplaints" && (
                <div>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("menu")}
                    style={{
                      marginBottom: "10px",
                      padding: "6px 12px",
                      background: "#64748b",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    ← पीछे जाएं
                  </button>
                  <h4>
                    ऑनलाइन प्राप्त शिकायतें ({staffOnlineComplaintsList.length})
                  </h4>
                  {staffOnlineComplaintsList.length === 0 ? (
                    <p style={{ color: "#64748b" }}>
                      आपके प्रोडक्ट्स के लिए कोई नई ऑनलाइन शिकायत उपलब्ध नहीं है।
                    </p>
                  ) : (
                    staffOnlineComplaintsList.map((job) => (
                      <div
                        key={job.jobSheetNo}
                        style={{
                          border: "1.5px solid #eab308",
                          padding: "10px",
                          borderRadius: "6px",
                          marginBottom: "10px",
                          background: "#fef9c3",
                        }}
                      >
                        <div>
                          <strong>कम्प्लेंट नं:</strong> {job.jobSheetNo}
                          <MachineUniqueIdLabel job={job} />
                        </div>
                        <div>
                          <strong>कस्टमर:</strong> {job.customerName} (
                          {job.customerPhone})
                        </div>
                        <div>
                          <strong>पता:</strong> {job.customerAddress}
                        </div>
                        <div>
                          <strong>उत्पाद:</strong> {job.product}
                        </div>
                        <div>
                          <strong>विवरण:</strong> {job.desc}
                        </div>
                        {Array.isArray(job.sitePhotoUrls) &&
                          job.sitePhotoUrls.length > 0 && (
                            <div
                              style={{
                                display: "flex",
                                gap: "6px",
                                flexWrap: "wrap",
                                marginTop: "6px",
                              }}
                            >
                              {job.sitePhotoUrls.map((url, idx) => (
                                <img
                                  key={idx}
                                  src={url}
                                  alt={`Complaint ${idx + 1}`}
                                  style={{
                                    width: "64px",
                                    height: "64px",
                                    objectFit: "cover",
                                    borderRadius: "4px",
                                    border: "1px solid #cbd5e1",
                                  }}
                                />
                              ))}
                            </div>
                          )}
                        <button
                          type="button"
                          onClick={() => handleFillComplaintToNewJob(job)}
                          style={{
                            marginTop: "8px",
                            padding: "6px 12px",
                            backgroundColor: "#166534",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "12px",
                            cursor: "pointer",
                          }}
                        >
                          इस शिकायत पर जॉब शीट भरें
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {staffSubTab === "pending" && (
                <div>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("menu")}
                    style={{
                      marginBottom: "10px",
                      padding: "6px 12px",
                      background: "#64748b",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    ← पीछे जाएं
                  </button>
                  <h4>पेंडिंग जॉब्स (Pending Jobs)</h4>
                  {staffPendingJobsList.length === 0 ? (
                    <p style={{ color: "#64748b" }}>कोई पेंडिंग जॉब नहीं है।</p>
                  ) : (
                    staffPendingJobsList.map((job) => {
                      const vState = getJobCardVisualState(job);
                      return (
                        <div
                          key={job.jobSheetNo}
                          style={{
                            border: `1.5px solid ${vState.cardBorder}`,
                            padding: "10px",
                            borderRadius: "6px",
                            marginBottom: "10px",
                            background: vState.cardBg,
                          }}
                        >
                          {/* बिना खोले ऊपर ही दिखेगा कि किसने Pending किया है */}
                          {vState.pendingByName && (
                            <div
                              style={{
                                background: vState.bannerBg,
                                color: vState.bannerText,
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "bold",
                                marginBottom: "6px",
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <span>⏳ Pending by: {vState.pendingByName}</span>
                              <span>
                                {vState.type === "partPending"
                                  ? "(Part Pending)"
                                  : "(Pending)"}
                              </span>
                            </div>
                          )}
                          <div>
                            <strong>नंबर:</strong> {job.jobSheetNo}
                          <MachineUniqueIdLabel job={job} />
                          </div>
                          <div>
                            <strong>कस्टमर:</strong> {job.customerName} (
                            {job.customerPhone})
                          </div>
                          <div>
                            <strong>उत्पाद:</strong> {job.product}
                          </div>
                          <div>
                            <strong>विवरण:</strong> {job.desc}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleFillComplaintToNewJob(job)}
                            style={{
                              marginTop: "8px",
                              padding: "6px 12px",
                              backgroundColor:
                                vState.type === "partPending"
                                  ? "#ea580c"
                                  : "#ca8a04",
                              color: "#fff",
                              border: "none",
                              borderRadius: "4px",
                              fontSize: "12px",
                              fontWeight: "bold",
                              cursor: "pointer",
                            }}
                          >
                            जारी रखें / अपडेट करें
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {staffSubTab === "completed" && (
                <div>
                  <button
                    type="button"
                    className="no-print"
                    onClick={() => setStaffSubTab("menu")}
                    style={{
                      marginBottom: "10px",
                      padding: "6px 12px",
                      background: "#64748b",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    ← पीछे जाएं
                  </button>
                  <h4 className="no-print">कम्पलीट जॉब्स (Completed Jobs)</h4>
                  {staffCompletedJobsList.length === 0 ? (
                    <p style={{ color: "#64748b" }}>
                      अभी तक कोई जॉब कम्पलीट नहीं हुई है।
                    </p>
                  ) : (
                    staffCompletedJobsList.map((job) => (
                      <div
                        key={job.jobSheetNo}
                        className="no-print"
                        style={{
                          border: "1.5px solid #cbd5e1",
                          padding: "10px",
                          borderRadius: "6px",
                          marginBottom: "10px",
                          background: "#ffffff", // Complete होने पर White background और ऊपर से नाम हट गया
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div>
                            <strong>जॉब नंबर:</strong> {job.jobSheetNo}
                          <MachineUniqueIdLabel job={job} />
                          </div>
                          <button
                            type="button"
                            onClick={() => setLastSubmittedJob(job)}
                            style={{
                              padding: "4px 8px",
                              background: "#0284c7",
                              color: "#fff",
                              border: "none",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: "bold",
                              cursor: "pointer",
                            }}
                          >
                            📄 जॉब शीट खोलें / प्रिंट करें
                          </button>
                        </div>
                        <div>
                          <strong>कस्टमर:</strong> {job.customerName} (
                          {job.customerPhone})
                        </div>
                        <div>
                          <strong>उत्पाद:</strong> {job.product}
                        </div>
                        <div>
                          <strong>कार्य विवरण:</strong> {job.desc}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {staffSubTab === "partPending" && (
                <div>
                  <button
                    type="button"
                    onClick={() => setStaffSubTab("menu")}
                    style={{
                      marginBottom: "10px",
                      padding: "6px 12px",
                      background: "#64748b",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    ← पीछे जाएं
                  </button>
                  <h4>स्पेयर पार्ट पेंडिंग</h4>
                  {staffPartPendingJobsList.length === 0 ? (
                    <p style={{ color: "#64748b" }}>
                      कोई स्पेयर पार्ट पेंडिंग जॉब नहीं है।
                    </p>
                  ) : (
                    staffPartPendingJobsList.map((job) => {
                      const vState = getJobCardVisualState(job);
                      return (
                        <div
                          key={job.jobSheetNo}
                          style={{
                            border: "1.5px solid #f97316",
                            padding: "10px",
                            borderRadius: "6px",
                            marginBottom: "10px",
                            background: "#ffedd5", // Part Pending Orange background
                          }}
                        >
                          {vState.pendingByName && (
                            <div
                              style={{
                                background: "#ea580c",
                                color: "#ffffff",
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "bold",
                                marginBottom: "6px",
                              }}
                            >
                              ⏳ Pending by: {vState.pendingByName} (Part Pending)
                            </div>
                          )}
                          <div>
                            <strong>नंबर:</strong> {job.jobSheetNo}
                          <MachineUniqueIdLabel job={job} />
                          </div>
                          <div>
                            <strong>कस्टमर:</strong> {job.customerName} (
                            {job.customerPhone})
                          </div>
                          <div>
                            <strong>मंगवाना है पार्ट:</strong> {job.sparePartName}{" "}
                            (मॉडल: {job.sparePartModel})
                          </div>
                          <button
                            type="button"
                            onClick={() => handleFillComplaintToNewJob(job)}
                            style={{
                              marginTop: "8px",
                              padding: "6px 12px",
                              backgroundColor: "#ea580c",
                              color: "#fff",
                              border: "none",
                              borderRadius: "4px",
                              fontSize: "12px",
                              fontWeight: "bold",
                              cursor: "pointer",
                            }}
                          >
                            पार्ट स्टेटस अपडेट करें
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* FOCUS MODE LARGE SLIDE-BY-SLIDE WIZARD + 3 CHECKPOINT SUMMARIES */}
              {staffSubTab === "newJobForm" && (
                <div>
                  {staffMasterMessage && <p role="status" style={{fontSize:13,color:"#166534"}}>{staffMasterMessage}</p>}
                  {checkpointStage !== null ? (
                    <div
                      style={{
                        background: "#ffffff",
                        border: "2px solid #166534",
                        borderRadius: "14px",
                        padding: "20px 16px",
                        boxShadow: "0 6px 18px rgba(0,0,0,0.08)",
                      }}
                    >
                      {/* Summary में भी ऊपर वही आगे/पीछे तीर; अलग Edit बटन की जरूरत नहीं। */}
                      <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr) 56px", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                        <button type="button" onClick={goBackFromSummary} title="पिछले पॉइंट पर जाएँ" aria-label="पिछला पॉइंट" style={{ width: "56px", height: "48px", border: 0, borderRadius: "10px", background: "#475569", color: "#fff", fontSize: "24px", cursor: "pointer" }}>←</button>
                        <div style={{ textAlign: "center", fontWeight: 700, color: "#1e3a8a", fontSize: "15px" }}>MQS जॉब शीट — जाँच / सुधार</div>
                        <button type="button" onClick={handleContinueFromSummary} title="अगले पॉइंट पर जाएँ" aria-label="अगला पॉइंट" style={{ width: "56px", height: "48px", border: 0, borderRadius: "10px", background: "#166534", color: "#fff", fontSize: "24px", cursor: "pointer" }}>→</button>
                      </div>
                      <div
                        style={{
                          background: "#dcfce7",
                          color: "#14532d",
                          padding: "12px 14px",
                          borderRadius: "10px",
                          marginBottom: "16px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "13px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                          }}
                        >
                          {checkpointStage === 1 &&
                            "✅ चरण 1 पूर्ण • पॉइंट 1 से 5 तक की समरी"}
                          {checkpointStage === 2 &&
                            "✅ चरण 2 पूर्ण • पॉइंट 1 से 15 तक की पूरी समरी"}
                          {checkpointStage === 3 &&
                            "✅ चरण 3 पूर्ण • पॉइंट 1 से स्पेयर पार्ट्स तक की पूरी समरी"}
                        </div>
                        <div
                          style={{
                            fontSize: "19px",
                            fontWeight: "bold",
                            marginTop: "4px",
                          }}
                        >
                          भरी गई जानकारी की जाँच करें — किसी पॉइंट पर टैप करके सुधारें
                        </div>
                      </div>

                      <div
                        style={{
                          border: "1.5px solid #cbd5e1",
                          borderRadius: "10px",
                          overflow: "hidden",
                          marginBottom: "18px",
                          userSelect: "none",
                        }}
                      >
                        {(() => {
                          const endSliceIndex =
                            checkpointStage === 1
                              ? 5
                              : checkpointStage === 2
                              ? 15
                              : allJobSlides.findIndex(
                                  (s) => s.id === "workBilling"
                                ) + 1;

                          return allJobSlides
                            .slice(0, endSliceIndex)
                            .map((s, idx) => (
                              <div
                                key={s.id}
                                role="button"
                                tabIndex={0}
                                title="यह पॉइंट खोलकर सुधारें"
                                onClick={() => openJobSlideForCorrection(idx)}
                                onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openJobSlideForCorrection(idx); } }}
                                style={{
                                  cursor: "pointer",
                                  padding: "12px 14px",
                                  borderBottom:
                                    idx < endSliceIndex - 1
                                      ? "1px solid #e2e8f0"
                                      : "none",
                                  background:
                                    idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "flex-start",
                                  gap: "12px",
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: "14px",
                                    color: "#475569",
                                    fontWeight: "bold",
                                    flex: 1,
                                  }}
                                >
                                  {idx + 1}. {s.title}
                                </div>
                                <div
                                  style={{
                                    fontSize: "15px",
                                    color: "#0f172a",
                                    fontWeight: "bold",
                                    textAlign: "right",
                                    flex: 1,
                                  }}
                                >
                                  {getSlideDisplayValue(s)}
                                </div>
                              </div>
                            ));
                        })()}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "12px",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          type="button"
                          onClick={handleContinueFromSummary}
                          style={{
                            flex: 2,
                            minWidth: "200px",
                            padding: "16px",
                            background: "#166534",
                            color: "#fff",
                            border: "none",
                            borderRadius: "10px",
                            fontSize: "18px",
                            fontWeight: "bold",
                            cursor: "pointer",
                            boxShadow: "0 4px 12px rgba(22,101,52,0.25)",
                          }}
                        >
                          {checkpointStage === 1 && "आगे बढ़ें (पॉइंट 6 से) →"}
                          {checkpointStage === 2 && "आगे बढ़ें (पॉइंट 16 से) →"}
                          {checkpointStage === 3 &&
                            "आगे बढ़ें (फोटो व हस्ताक्षर) →"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    currentSlide && (
                      <div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "56px minmax(0, 1fr) 56px",
                            alignItems: "center",
                            columnGap: "8px",
                            boxSizing: "border-box",
                            width: "calc(100vw - 20mm)",
                            maxWidth: "900px",
                            position: "relative",
                            left: "50%",
                            transform: "translateX(-50%)",
                            background: "#ffffff",
                            border: "2px solid #cbd5e1",
                            borderRadius: "12px",
                            padding: "10px 0",
                            marginBottom: "10px",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (safeSlideIndex === 0) {
                                setStaffSubTab("menu");
                              } else {
                                goPrevSlide();
                              }
                            }}
                            title={
                              safeSlideIndex === 0
                                ? "मेनू पर जाएं"
                                : "पिछली स्लाइड"
                            }
                            style={{
                              width: "56px",
                              height: "48px",
                              background: "#475569",
                              color: "#fff",
                              border: "none",
                              borderRadius: "10px",
                              fontSize: "24px",
                              fontWeight: "bold",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            ←
                          </button>

                          <div style={{ textAlign: "center", minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: "clamp(13px, 4vw, 18px)",
                                fontWeight: "bold",
                                color: "#1e3a8a",
                              }}
                            >
                              पॉइंट {safeSlideIndex + 1} / {allJobSlides.length}
                            </div>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#64748b",
                                fontWeight: "bold",
                              }}
                            >
                              {safeSlideIndex < 5
                                ? "चरण 1 (1–5)"
                                : safeSlideIndex < 15
                                ? "चरण 2 (6–15)"
                                : "चरण 3 (16 से स्पेयर पार्ट्स तक)"}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={goNextSlide}
                            disabled={
                              safeSlideIndex === allJobSlides.length - 1
                            }
                            title="अगली स्लाइड"
                            style={{
                              width: "56px",
                              height: "48px",
                              background:
                                safeSlideIndex === allJobSlides.length - 1
                                  ? "#cbd5e1"
                                  : "#166534",
                              color: "#fff",
                              border: "none",
                              borderRadius: "10px",
                              fontSize: "24px",
                              fontWeight: "bold",
                              cursor:
                                safeSlideIndex === allJobSlides.length - 1
                                  ? "not-allowed"
                                  : "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            →
                          </button>
                        </div>

                        <div
                          style={{
                            background: "#ffffff",
                            border: "2px solid #cbd5e1",
                            borderRadius: "14px",
                            padding: "16px 16px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            boxShadow: "0 6px 18px rgba(0,0,0,0.06)",
                          }}
                        >
                          <div>
                            <h3
                              style={{
                                margin: "0 0 14px 0",
                                color: "#0f172a",
                                fontSize: "21px",
                                lineHeight: "1.35",
                              }}
                            >
                              {currentSlide.title}
                            </h3>

                            {currentSlide.type === "recordLookup" && (
                              <div style={{display:"grid",gap:12}}>
                                <div style={{color:"#334155",fontSize:15}}>पहले शिकायत दर्ज की है तो उसका नंबर, मशीन की Unique ID या ग्राहक का मोबाइल नंबर डालें। एक ही मोबाइल की कई मशीनें हों तो सही मशीन चुनें।</div>
                                <input type="text" value={staffLookupInput}
                                  onChange={e => {setStaffLookupInput(e.target.value);setStaffLookupMatches([]);setStaffMasterMessage("");}}
                                  onKeyDown={e => {if(e.key === "Enter") {e.preventDefault();searchStaffJobRecords();}}}
                                  placeholder="Unique ID / शिकायत नंबर / मोबाइल नंबर"
                                  style={largeSlideInputStyle} />
                                <button type="button" onClick={searchStaffJobRecords} disabled={staffLookupBusy}
                                  style={{padding:16,background:"#0f766e",color:"white",border:0,borderRadius:10,fontWeight:700}}>
                                  {staffLookupBusy ? "खोज चल रही है…" : "🔎 रिकॉर्ड खोजें और जॉब शीट भरें"}
                                </button>
                                {staffMasterMessage && <div role="status" style={{fontSize:14,color:"#1e40af"}}>{staffMasterMessage}</div>}
                                {staffLookupMatches.map(item => (
                                  <button key={item.key} type="button" onClick={()=>selectStaffLookupMatch(item)}
                                    style={{padding:12,textAlign:"left",border:"1px solid #94a3b8",borderRadius:8,background:"#f1f5f9",color:"#0f172a"}}>
                                    {item.label}
                                  </button>
                                ))}
                                <button type="button" onClick={goNextSlide}
                                  style={{padding:14,background:"#166534",color:"white",border:0,borderRadius:10,fontWeight:700}}>
                                  नई जॉब शीट मैन्युअल भरें / आगे बढ़ें →
                                </button>
                              </div>
                            )}
                            {(currentSlide.type === "text" ||
                              currentSlide.type === "tel") && (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "14px",
                                }}
                              >
                                <input
                                  key={currentSlide.id}
                                  type={currentSlide.type}
                                  autoFocus
                                  maxLength={currentSlide.maxLength || undefined}
                                  placeholder={currentSlide.placeholder}
                                  value={currentSlide.value}
                                  onChange={(e) =>
                                    currentSlide.setter(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      goNextSlide();
                                    }
                                  }}
                                  style={largeSlideInputStyle}
                                />
                                <button
                                  type="button"
                                  onClick={goNextSlide}
                                  style={{
                                    padding: "16px",
                                    background: "#166534",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontSize: "18px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  {safeSlideIndex === 4
                                    ? "1 से 5 की पूरी समरी देखें →"
                                    : safeSlideIndex === 14
                                    ? "1 से 15 की पूरी समरी देखें →"
                                    : "आगे बढ़ें →"}
                                </button>
                              </div>
                            )}

                            {currentSlide.type === "machinePair" && (
                              <div style={{display:"grid",gap:"12px"}}>
                                <label>मॉडल नंबर
                                  <input style={inputStyle} value={currentSlide.modelValue || ""}
                                    onChange={e=>currentSlide.setModel(e.target.value)} placeholder="Model number" />
                                </label>
                                <label>सीरियल नंबर
                                  <input style={inputStyle} value={currentSlide.serialValue || ""}
                                    onChange={e=>currentSlide.setSerial(e.target.value)} placeholder="Serial number" />
                                </label>
                                <label style={{display:"grid",gap:"6px"}}>
                                  📷 नेमप्लेट स्कैन करें (फोटो सेव नहीं होगी)
                                  <input type="file" accept="image/*" capture="environment"
                                    onChange={e => handleMachineLabelScan(currentSlide, e)} />
                                </label>
                                {machineScanStatus[currentSlide.id] && <div role="status" style={{color:"#1e40af",fontSize:13}}>{machineScanStatus[currentSlide.id]}</div>}
                                {(!String(currentSlide.modelValue || "").trim() || !String(currentSlide.serialValue || "").trim()) && (
                                  <label style={{display:"grid",gap:"6px"}}>
                                    📷 मॉडल या सीरियल गायब है — पूरी मशीन की पहचान वाली फोटो लें
                                    <input type="file" accept="image/*" capture="environment"
                                      onChange={e => handleWholeMachinePhoto(currentSlide.id, e)} />
                                  </label>
                                )}
                                {machinePhotoStatus[currentSlide.id] && <div role="status" style={{fontSize:13,color:"#166534"}}>{machinePhotoStatus[currentSlide.id]}</div>}
                                <button type="button" onClick={goNextSlide} style={{padding:14,background:"#166534",color:"white",border:0,borderRadius:8,fontWeight:700}}>आगे बढ़ें →</button>
                              </div>
                            )}
                            {currentSlide.type === "textarea" && (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "14px",
                                }}
                              >
                                <textarea
                                  key={currentSlide.id}
                                  rows="4"
                                  autoFocus
                                  placeholder={currentSlide.placeholder}
                                  value={currentSlide.value}
                                  onChange={(e) =>
                                    currentSlide.setter(e.target.value)
                                  }
                                  style={largeSlideInputStyle}
                                />
                                <button
                                  type="button"
                                  onClick={goNextSlide}
                                  style={{
                                    padding: "16px",
                                    background: "#166534",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontSize: "18px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  {safeSlideIndex === 4
                                    ? "1 से 5 की पूरी समरी देखें →"
                                    : safeSlideIndex === 14
                                    ? "1 से 15 की पूरी समरी देखें →"
                                    : "आगे बढ़ें →"}
                                </button>
                              </div>
                            )}

                            {currentSlide.type === "choice" && (
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    currentSlide.options.length > 4
                                      ? "1fr 1fr"
                                      : "1fr",
                                  gap: "12px",
                                }}
                              >
                                {currentSlide.options.map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      if (currentSlide.id === "amcChoice") {
                                        // The next slide depends on the selected AMC value.
                                        // Update state and move to the next index; React will rebuild the slides.
                                        currentSlide.setter(opt.value);
                                        setSlideIndex((index) => index + 1);
                                      } else {
                                        if (typeof currentSlide.onSelect === "function") {
                                          currentSlide.onSelect(opt.value);
                                        } else if (typeof currentSlide.setter === "function") {
                                          currentSlide.setter(opt.value);
                                        }
                                        advanceAfterIndex(safeSlideIndex);
                                      }
                                    }}
                                    style={choiceBtnStyle(
                                      currentSlide.value === opt.value
                                    )}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            )}

                            {currentSlide.type === "faultStep" && (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "14px",
                                }}
                              >
                                {isAirCoolerSelected && (
                                  <div
                                    style={{
                                      background: "#f0f9ff",
                                      padding: "14px",
                                      borderRadius: "10px",
                                      border: "1.5px solid #bae6fd",
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: "15px",
                                        fontWeight: "bold",
                                        marginBottom: "8px",
                                        color: "#0369a1",
                                      }}
                                    >
                                      कार्य का प्रकार (Cooler Work Type):
                                    </div>
                                    <div
                                      style={{
                                        display: "flex",
                                        flexWrap: "wrap",
                                        gap: "12px",
                                        fontSize: "15px",
                                      }}
                                    >
                                      {[
                                        {
                                          id: "AMC",
                                          label: "AMC (वार्षिक रखरखाव)",
                                        },
                                        {
                                          id: "Breakdown / Repair",
                                          label: "ब्रेकडाउन / रिपेयर",
                                        },
                                        {
                                          id: "Installation",
                                          label: "Installation",
                                        },
                                        {
                                          id: "Un-installation",
                                          label: "Un-installation",
                                        },
                                        {
                                          id: "Body Repair & Painting",
                                          label: "बॉडी रिपेयर एवं पेंटिंग",
                                        },
                                      ].map((opt) => (
                                        <label
                                          key={opt.id}
                                          style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "6px",
                                            cursor: "pointer",
                                          }}
                                        >
                                          <input
                                            type="checkbox"
                                            style={{
                                              width: "18px",
                                              height: "18px",
                                            }}
                                            checked={coolerWorkTypes.includes(
                                              opt.id
                                            )}
                                            onChange={() =>
                                              toggleCoolerWorkType(opt.id)
                                            }
                                          />
                                          {opt.label}
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <textarea
                                  rows="4"
                                  autoFocus
                                  placeholder={
                                    isAirCoolerSelected
                                      ? "जैसे: Motor Jam, Pump Not Working, General Service..."
                                      : isFridgeOrWCSelected
                                      ? "जैसे: Cooling Not Proper, Gas Leakage, Overflow / Tap Fault..."
                                      : "जैसे: No Cooling, Water Leakage, General Service..."
                                  }
                                  value={faultDetails}
                                  onChange={(e) =>
                                    setFaultDetails(e.target.value)
                                  }
                                  style={largeSlideInputStyle}
                                />

                                <button
                                  type="button"
                                  onClick={goNextSlide}
                                  style={{
                                    padding: "16px",
                                    background: "#166534",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontSize: "18px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  आगे बढ़ें →
                                </button>
                              </div>
                            )}

                            {/* भाग 3: स्पेयर पार्ट्स विवरण, सर्विस चार्ज एवं टोटल बिल */}
                            {currentSlide.type === "partsAndBillStep" && (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "14px",
                                }}
                              >
                                <div
                                  style={{
                                    background: "#f8fafc",
                                    padding: "12px",
                                    borderRadius: "10px",
                                    border: "1.5px solid #cbd5e1",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "10px",
                                  }}
                                >
                                  {isUsedPartSelected ? (
                                    <div>
                                      <div
                                        style={{
                                          fontSize: "14px",
                                          fontWeight: "bold",
                                          marginBottom: "8px",
                                          color: "#334155",
                                        }}
                                      >
                                        स्पेयर पार्ट का नाम, क्वांटिटी और अमाउंट:
                                      </div>
                                      {usedParts.map((item, idx) => {
                                        const rowTotal =
                                          (parseFloat(item.qty) || 0) *
                                          (parseFloat(item.amount) || 0);
                                        return (
                                          <div
                                            key={idx}
                                            style={{
                                              marginBottom: "10px",
                                              paddingBottom: "8px",
                                              borderBottom:
                                                "1px dashed #cbd5e1",
                                            }}
                                          >
                                            <div
                                              style={{
                                                display: "flex",
                                                gap: "6px",
                                              }}
                                            >
                                              <input
                                                type="text"
                                                placeholder={
                                                  isAirCoolerSelected
                                                    ? "जैसे: Water Pump, Cooling Pad, Fan Motor..."
                                                    : isFridgeOrWCSelected
                                                    ? "जैसे: Tap, Float Valve, Relay, OLP, Gas..."
                                                    : "स्पेयर पार्ट का नाम"
                                                }
                                                value={item.partName}
                                                onChange={(e) =>
                                                  updatePartRow(
                                                    idx,
                                                    "partName",
                                                    e.target.value
                                                  )
                                                }
                                                style={{
                                                  ...inputStyle,
                                                  flex: 2,
                                                  minWidth: 0,
                                                }}
                                              />
                                              <input
                                                type="number"
                                                min="1"
                                                placeholder="Qty"
                                                value={item.qty}
                                                onChange={(e) =>
                                                  updatePartRow(
                                                    idx,
                                                    "qty",
                                                    e.target.value
                                                  )
                                                }
                                                style={{
                                                  ...inputStyle,
                                                  flex: 0.7,
                                                  minWidth: 0,
                                                }}
                                              />
                                              <input
                                                type="number"
                                                min="0"
                                                placeholder="Rate ₹"
                                                value={item.amount}
                                                onChange={(e) =>
                                                  updatePartRow(
                                                    idx,
                                                    "amount",
                                                    e.target.value
                                                  )
                                                }
                                                style={{
                                                  ...inputStyle,
                                                  flex: 1,
                                                  minWidth: 0,
                                                }}
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  removePartRow(idx)
                                                }
                                                style={{
                                                  padding: "8px 12px",
                                                  background: "#dc2626",
                                                  color: "#fff",
                                                  border: "none",
                                                  borderRadius: "6px",
                                                  fontWeight: "bold",
                                                  cursor: "pointer",
                                                }}
                                              >
                                                ✕
                                              </button>
                                            </div>
                                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
                                              <label style={{ padding: "7px 10px", background: "#e0f2fe", color: "#075985", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                                                📷 पार्ट की फोटो लें / चुनें
                                                <input type="file" accept="image/*" capture="environment"
                                                  onChange={(e) => handlePartPhotoChange(idx, e)}
                                                  style={{ display: "none" }}/>
                                              </label>
                                              {(item.previewUrl || item.photoUrl) && (
                                                <img src={item.photoUrl || item.previewUrl} alt="स्पेयर पार्ट फोटो"
                                                  style={{ width: 62, height: 56, objectFit: "cover", borderRadius: 5, border: "1px solid #cbd5e1" }}/>
                                              )}
                                              {item.photoStatus && <span style={{ fontSize: 12, color: item.photoUrl ? "#047857" : "#b45309" }}>
                                                {item.photoStatus}
                                              </span>}
                                            </div>
                                            <div
                                              style={{
                                                fontSize: "13px",
                                                color: "#475569",
                                                textAlign: "right",
                                                marginTop: "4px",
                                                fontWeight: "bold",
                                              }}
                                            >
                                              योग: ₹{rowTotal.toFixed(2)}
                                            </div>
                                          </div>
                                        );
                                      })}
                                      <div
                                        style={{
                                          display: "flex",
                                          justifyContent: "space-between",
                                          alignItems: "center",
                                        }}
                                      >
                                        <button
                                          type="button"
                                          onClick={addPartRow}
                                          style={{
                                            padding: "8px 14px",
                                            background: "#1e3a8a",
                                            color: "#fff",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "14px",
                                            fontWeight: "bold",
                                            cursor: "pointer",
                                          }}
                                        >
                                          + पार्ट जोड़ें
                                        </button>
                                        <strong style={{ fontSize: "15px" }}>
                                          पार्ट्स कुल: ₹
                                          {usedPartsTotal.toFixed(2)}
                                        </strong>
                                      </div>
                                    </div>
                                  ) : sparePartOption === "Pending Part" ? (
                                    <div
                                      style={{
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "8px",
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontSize: "14px",
                                          fontWeight: "bold",
                                          color: "#334155",
                                        }}
                                      >
                                        जो पार्ट मंगवाना है उसका विवरण लिखें:
                                      </div>
                                      <div
                                        style={{
                                          display: "flex",
                                          gap: "8px",
                                        }}
                                      >
                                        <input
                                          type="text"
                                          placeholder="Part Name"
                                          value={sparePartName}
                                          onChange={(e) =>
                                            setSparePartName(e.target.value)
                                          }
                                          style={{ ...inputStyle, flex: 1 }}
                                        />
                                        <input
                                          type="text"
                                          placeholder="Model / No."
                                          value={sparePartModel}
                                          onChange={(e) =>
                                            setSparePartModel(e.target.value)
                                          }
                                          style={{ ...inputStyle, flex: 1 }}
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <div
                                      style={{
                                        fontSize: "14px",
                                        color: "#475569",
                                        fontWeight: "bold",
                                      }}
                                    >
                                      कोई स्पेयर पार्ट इस्तेमाल नहीं हुआ (No Part Used)
                                    </div>
                                  )}
                                </div>

                                <div
                                  style={{
                                    background: "#f0fdf4",
                                    padding: "14px",
                                    borderRadius: "10px",
                                    border: "1.5px solid #86efac",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "10px",
                                  }}
                                >
                                  <label
                                    style={{
                                      fontSize: "15px",
                                      fontWeight: "bold",
                                      color: "#166534",
                                    }}
                                  >
                                    सर्विस / अन्य चार्ज (₹):
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="0.00"
                                    value={serviceChargeInput}
                                    onChange={(e) =>
                                      setServiceChargeInput(e.target.value)
                                    }
                                    style={{
                                      ...inputStyle,
                                      width: "100%",
                                      fontWeight: "bold",
                                    }}
                                  />

                                  <div
                                    style={{
                                      padding: "12px",
                                      borderRadius: "8px",
                                      background: "#ffffff",
                                      border: "1px solid #cbd5e1",
                                      fontSize: "15px",
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        marginBottom: "4px",
                                      }}
                                    >
                                      <span>स्पेयर पार्ट्स कुल:</span>
                                      <strong>
                                        ₹{usedPartsTotal.toFixed(2)}
                                      </strong>
                                    </div>
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        marginBottom: "4px",
                                      }}
                                    >
                                      <span>सर्विस / अन्य चार्ज:</span>
                                      <strong>
                                        ₹{serviceChargeVal.toFixed(2)}
                                      </strong>
                                    </div>
                                    <hr style={{ margin: "6px 0" }} />
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        fontSize: "17px",
                                        color: "#166534",
                                      }}
                                    >
                                      <strong>टोटल बिल (Total Amount):</strong>
                                      <strong>
                                        ₹{grandTotalBill.toFixed(2)}
                                      </strong>
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={goNextSlide}
                                  style={{
                                    padding: "16px",
                                    backgroundColor: "#166534",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontSize: "18px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  अब तक भरी पूरी समरी देखें →
                                </button>
                              </div>
                            )}

                            {currentSlide.type === "statusSignStep" && (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "12px",
                                }}
                              >
                                <label
                                  style={{
                                    fontSize: "15px",
                                    fontWeight: "bold",
                                  }}
                                >
                                  जॉब स्टेटस:
                                </label>
                                <select
                                  value={jobStatusType}
                                  onChange={(e) =>
                                    setJobStatusType(e.target.value)
                                  }
                                  style={inputStyle}
                                >
                                  <option value="Completed">
                                    Completed (पूर्ण)
                                  </option>
                                  <option value="Pending">
                                    Pending (लंबित)
                                  </option>
                                </select>

                                {jobStatusType === "Pending" && (
                                  <>
                                    <label
                                      style={{
                                        fontSize: "15px",
                                        fontWeight: "bold",
                                      }}
                                    >
                                      पेंडिंग का कारण:
                                    </label>
                                    <select
                                      value={pendingSubOption}
                                      onChange={(e) =>
                                        setPendingSubOption(e.target.value)
                                      }
                                      style={inputStyle}
                                    >
                                      <option value="Part Pending">
                                        Part Pending (पार्ट प्रतीक्षित — Orange)
                                      </option>
                                      <option value="Repeat Complaint">
                                        Repeat Complaint (अन्य वजह — Yellow)
                                      </option>
                                      <option value="Customer Busy">
                                        Customer Busy (अन्य वजह — Yellow)
                                      </option>
                                    </select>
                                  </>
                                )}

                                <label
                                  style={{
                                    fontSize: "15px",
                                    fontWeight: "bold",
                                  }}
                                >
                                  ग्राहक की टिप्पणी / फीडबैक (Customer Remark):
                                </label>
                                <input
                                  type="text"
                                  placeholder="जैसे: Working Fine / Good Service"
                                  value={customerFeedback}
                                  onChange={(e) =>
                                    setCustomerFeedback(e.target.value)
                                  }
                                  style={inputStyle}
                                />

                                <label
                                  style={{
                                    fontSize: "15px",
                                    fontWeight: "bold",
                                  }}
                                >
                                  साइट फोटो अपलोड करें (Single / Multiple):
                                </label>
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  multiple
                                  onChange={(e) => {
                                    handleFileChange(e);
                                    handleSitePhotosChange(e);
                                  }}
                                  style={{ padding: "8px" }}
                                />

                                {sitePhotos.length > 0 && (
                                  <div
                                    style={{
                                      display: "flex",
                                      gap: "8px",
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    {sitePhotos.map((p, idx) => (
                                      <div
                                        key={idx}
                                        style={{ position: "relative" }}
                                      >
                                        <img
                                          src={p.previewUrl}
                                          alt={`फोटो ${idx + 1}`}
                                          style={{
                                            width: "80px",
                                            height: "80px",
                                            objectFit: "cover",
                                            borderRadius: "8px",
                                            border: "1px solid #cbd5e1",
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => removeSitePhoto(idx)}
                                          style={{
                                            position: "absolute",
                                            top: "-6px",
                                            right: "-6px",
                                            width: "22px",
                                            height: "22px",
                                            borderRadius: "50%",
                                            border: "none",
                                            background: "#dc2626",
                                            color: "#fff",
                                            fontSize: "12px",
                                            cursor: "pointer",
                                          }}
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <label
                                  style={{
                                    fontSize: "15px",
                                    fontWeight: "bold",
                                    marginTop: "4px",
                                  }}
                                >
                                  ग्राहक / साइट इंचार्ज के हस्ताक्षर (Customer Signature):
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setIsSignatureModalOpen(true)}
                                  style={{
                                    padding: "16px",
                                    backgroundColor: savedSignatureURL
                                      ? "#0284c7"
                                      : "#2563eb",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontWeight: "bold",
                                    fontSize: "16px",
                                    cursor: "pointer",
                                  }}
                                >
                                  {savedSignatureURL
                                    ? "✍️ हस्ताक्षर बदलें (Edit Full-Screen Signature)"
                                    : "✍️ कस्टमर हस्ताक्षर करें (Open Full Screen)"}
                                </button>

                                {savedSignatureURL && (
                                  <div
                                    style={{
                                      border: "1px solid #cbd5e1",
                                      background: "#f8fafc",
                                      padding: "10px",
                                      borderRadius: "8px",
                                      textAlign: "center",
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: "13px",
                                        color: "#166534",
                                        marginBottom: "6px",
                                        fontWeight: "bold",
                                      }}
                                    >
                                      ✅ कस्टमर का हस्ताक्षर सेव हो चुका है:
                                    </div>
                                    <img
                                      src={savedSignatureURL}
                                      alt="Saved Signature Preview"
                                      style={{
                                        maxHeight: "85px",
                                        border: "1px solid #e2e8f0",
                                        background: "#fff",
                                      }}
                                    />
                                  </div>
                                )}

                                {jobSaveProgress && (
                                  <div role="status" aria-live="polite" style={{marginTop:"8px",padding:"10px",background:"#fef3c7",color:"#92400e",borderRadius:"8px",fontWeight:"bold"}}>
                                    ⏳ {jobSaveProgress}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={handleJobSubmit}
                                  disabled={savingJob}
                                  style={{
                                    marginTop: "12px",
                                    padding: "16px",
                                    backgroundColor: "#166534",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "10px",
                                    fontWeight: "bold",
                                    fontSize: "18px",
                                    cursor: "pointer",
                                  }}
                                >
                                  {savingJob ? "⏳ जॉब शीट सेव हो रही है…" : "✅ जॉब शीट फाइनल सेव करें"}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. एडमिन कंट्रोल पैनल (SINGLE-VIEW NAVIGATION) */}
      {activeTab === "admin" && (
        <div
          style={{
            background: "#fff",
            padding: "15px",
            borderRadius: "8px",
            boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
          }}
        >
          <h3 className="no-print">📊 एडमिन कंट्रोल पैनल</h3>
          {!adminLoggedIn ? (
            <form
              onSubmit={handleAdminLogin}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <label style={{ fontWeight: "bold" }}>यूजरनेम (Username):</label>
              <input
                type="text"
                placeholder="Admin"
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                style={inputStyle}
                required
              />
              <label style={{ fontWeight: "bold" }}>पासवर्ड (Password):</label>
              <input
                type="password"
                placeholder="Password"
                value={adminPass}
                onChange={(e) => setAdminPass(e.target.value)}
                style={inputStyle}
                required
              />
              <button
                type="submit"
                style={{
                  padding: "10px",
                  backgroundColor: "#166534",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                लॉगिन करें
              </button>
            </form>
          ) : (
            <div>
              {inspectedJob !== null ? (
                <PrintableJobSheet
                  job={inspectedJob}
                  onClose={() => setInspectedJob(null)}
                />
              ) : (
                <div>
                  {adminMainTab === "menu" ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMainTab("jobs");
                          setSelectedStaffFolder(null);
                          setExpandedJobNo(null);
                        }}
                        style={{
                          padding: "14px",
                          backgroundColor: "#166534",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        📋 जॉब शीट ({jobSheets.length})
                      </button>

                      <button type="button" onClick={() => {setAdminMainTab("amc");setAmcTab("list");}}
                        style={{padding:"14px",background:"#7c3aed",color:"white",border:0,borderRadius:"8px",fontWeight:"bold",textAlign:"left",cursor:"pointer"}}>
                        📅 AMC ({amcRecords.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminMainTab("spares")}
                        style={{
                          padding: "14px",
                          backgroundColor: "#0284c7",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        ⚙️ स्पेयर पार्ट ({spareStock.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAdminMainTab("attendance");
                          setAttSelectedYear(null);
                          setAttSelectedMonth(null);
                          setAttSelectedStaffPhone(null);
                        }}
                        style={{
                          padding: "14px",
                          backgroundColor: "#7c3aed",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        📅 अटेंडेंस व रूट ({attendanceRecords.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAdminMainTab("staffInOut");
                          setAttSelectedYear(null);
                          setAttSelectedMonth(null);
                          setAttSelectedStaffPhone(null);
                        }}
                        style={{
                          padding: "14px",
                          backgroundColor: "#d97706",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        ⏱️ Staff IN/OUT ({pendingLogoutRecords.length} Active)
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminMainTab("logins")}
                        style={{
                          padding: "14px",
                          backgroundColor: "#334155",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        🔐 लॉगिन हिस्ट्री ({loginLogs.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminMainTab("staffList")}
                        style={{
                          padding: "14px",
                          backgroundColor: "#0f766e",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        👷 स्टाफ लिस्ट &amp; Products ({registeredStaff.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminMainTab("instagramAlert")}
                        style={{
                          padding: "14px",
                          backgroundColor: "#be185d",
                          color: "#fff",
                          border: "none",
                          borderRadius: "8px",
                          fontWeight: "bold",
                          fontSize: "15px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        📲 Instagram नोटिस सेटिंग (Auto Alert)
                      </button>
                    </div>
                  ) : (
                    <div style={{ marginBottom: "12px" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMainTab("menu");
                          setSelectedStaffFolder(null);
                          setExpandedJobNo(null);
                          setAttSelectedYear(null);
                          setAttSelectedMonth(null);
                          setAttSelectedStaffPhone(null);
                        }}
                        style={{
                          padding: "8px 14px",
                          background: "#475569",
                          color: "#fff",
                          border: "none",
                          borderRadius: "6px",
                          fontWeight: "bold",
                          fontSize: "13px",
                          cursor: "pointer",
                        }}
                      >
                        ← एडमिन मेनू पर वापस जाएं
                      </button>
                    </div>
                  )}

                  {adminMainTab === "jobs" && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          marginBottom: "12px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setAdminJobSubTab("completed");
                            setSelectedStaffFolder(null);
                            setExpandedJobNo(null);
                          }}
                          style={{
                            flex: 1,
                            padding: "6px",
                            backgroundColor:
                              adminJobSubTab === "completed"
                                ? "#0284c7"
                                : "#f1f5f9",
                            color:
                              adminJobSubTab === "completed"
                                ? "#fff"
                                : "#334155",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "bold",
                            cursor: "pointer",
                          }}
                        >
                          कम्पलीट जॉब्स ({completedJobsList.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminJobSubTab("pending");
                            setSelectedStaffFolder(null);
                            setExpandedJobNo(null);
                          }}
                          style={{
                            flex: 1,
                            padding: "6px",
                            backgroundColor:
                              adminJobSubTab === "pending"
                                ? "#d97706"
                                : "#f1f5f9",
                            color:
                              adminJobSubTab === "pending" ? "#fff" : "#334155",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "bold",
                            cursor: "pointer",
                          }}
                        >
                          पेंडिंग जॉब्स ({pendingJobsList.length})
                        </button>
                      </div>

                      {adminJobSubTab === "completed" && (
                        <div>
                          {selectedStaffFolder === null ? (
                            <div>
                              <h4
                                style={{
                                  margin: "0 0 10px 0",
                                  fontSize: "13px",
                                  color: "#334155",
                                }}
                              >
                                📁 स्टाफ फोल्डर्स (कम्पलीट जॉब्स):
                              </h4>
                              {Object.keys(completedByStaff).length === 0 ? (
                                <p style={{ color: "#64748b", fontSize: "13px" }}>
                                  कोई कम्पलीट जॉब उपलब्ध नहीं है।
                                </p>
                              ) : (
                                Object.keys(completedByStaff).map((staffName) => (
                                  <div
                                    key={staffName}
                                    onClick={() => {
                                      setSelectedStaffFolder(staffName);
                                      setExpandedJobNo(null);
                                    }}
                                    style={{
                                      border: "1px solid #cbd5e1",
                                      padding: "12px",
                                      borderRadius: "6px",
                                      marginBottom: "8px",
                                      background: "#f8fafc",
                                      cursor: "pointer",
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                    }}
                                  >
                                    <div>
                                      📁 <strong>{staffName}</strong>
                                    </div>
                                    <span
                                      style={{
                                        background: "#0284c7",
                                        color: "#fff",
                                        padding: "2px 8px",
                                        borderRadius: "10px",
                                        fontSize: "11px",
                                      }}
                                    >
                                      {completedByStaff[staffName].length} जॉब्स
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStaffFolder(null);
                                  setExpandedJobNo(null);
                                }}
                                style={{
                                  marginBottom: "10px",
                                  padding: "6px 12px",
                                  background: "#64748b",
                                  color: "#fff",
                                  border: "none",
                                  borderRadius: "4px",
                                  cursor: "pointer",
                                }}
                              >
                                ← सभी स्टाफ फोल्डर्स पर वापस जाएं
                              </button>
                              <h4
                                style={{
                                  margin: "0 0 10px 0",
                                  color: "#166534",
                                }}
                              >
                                📁 स्टाफ: {selectedStaffFolder} (कम्पलीट जॉब्स)
                              </h4>
                              {completedByStaff[selectedStaffFolder].map(
                                (job) => {
                                  const isOpen =
                                    expandedJobNo === job.jobSheetNo;
                                  return (
                                    <div
                                      key={job.jobSheetNo}
                                      style={{
                                        border: "1.5px solid #cbd5e1",
                                        borderRadius: "6px",
                                        marginBottom: "8px",
                                        background: "#ffffff", // Complete होने पर White background
                                        overflow: "hidden",
                                      }}
                                    >
                                      <div
                                        onClick={() =>
                                          setExpandedJobNo(
                                            isOpen ? null : job.jobSheetNo
                                          )
                                        }
                                        style={{
                                          padding: "10px 12px",
                                          cursor: "pointer",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          gap: "8px",
                                          fontSize: "12.5px",
                                          whiteSpace: "nowrap",
                                          overflowX: "auto",
                                        }}
                                      >
                                        <div
                                          style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "8px",
                                          }}
                                        >
                                          <span style={{ color: "#475569" }}>
                                            {job.date}
                                          </span>
                                          <span style={{ color: "#94a3b8" }}>|</span>
                                          <strong style={{ color: "#0f172a" }}>
                                            {job.customerName}
                                          </strong>
                                          <span style={{ color: "#94a3b8" }}>|</span>
                                          <strong style={{ color: "#2563eb" }}>
                                            {job.jobSheetNo}
                                          </strong>
                                          <span style={{color:"#0f766e",fontWeight:700,whiteSpace:"normal"}}>
                                            ID: {String(job.uniqueId || "").trim() || "उपलब्ध नहीं"}
                                          </span>
                                        </div>
                                        <span
                                          style={{
                                            fontSize: "11px",
                                            color: "#166534",
                                            fontWeight: "bold",
                                          }}
                                        >
                                          {isOpen ? "▲" : "▼"}
                                        </span>
                                      </div>

                                      {isOpen && (
                                        <div
                                          style={{
                                            padding: "10px 12px",
                                            borderTop: "1px solid #e2e8f0",
                                            background: "#ffffff",
                                            fontSize: "12px",
                                            color: "#334155",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "5px",
                                          }}
                                        >
                                          <MachineUniqueIdLabel job={job} />
                                          <div>
                                            <strong>मोबाइल:</strong>{" "}
                                            {job.customerPhone}
                                          </div>
                                          <div>
                                            <strong>पता:</strong>{" "}
                                            {job.customerAddress || "-"}
                                          </div>
                                          <div>
                                            <strong>उत्पाद:</strong>{" "}
                                            {job.product}
                                          </div>
                                          <div>
                                            <strong>समस्या / फॉल्ट:</strong>{" "}
                                            {job.faultDetails || "-"}
                                          </div>
                                          <div>
                                            <strong>किया गया कार्य:</strong>{" "}
                                            {job.desc || "-"}
                                          </div>
                                          <div>
                                            <strong>कुल बिल:</strong> ₹
                                            {Number(
                                              job.totalAmount ||
                                                job.serviceCharge ||
                                                0
                                            ).toFixed(2)}
                                          </div>
                                          <div>
                                            <strong>कस्टमर रिमार्क:</strong>{" "}
                                            {job.feedback || "-"}
                                          </div>

                                          <PartPhotoEvidence job={job} />
                      <MachinePhotoEvidence job={job} />
                                          <div style={{ marginTop: "6px" }}>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setInspectedJob(job)
                                              }
                                              style={{
                                                padding: "6px 12px",
                                                background: "#0284c7",
                                                color: "#fff",
                                                border: "none",
                                                borderRadius: "4px",
                                                fontSize: "12px",
                                                fontWeight: "bold",
                                                cursor: "pointer",
                                              }}
                                            >
                                              🖨️ पूरी जॉब शीट खोलें / प्रिंट करें
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {adminJobSubTab === "pending" && (
                        <div>
                          {selectedStaffFolder === null ? (
                            <div>
                              <h4
                                style={{
                                  margin: "0 0 10px 0",
                                  fontSize: "13px",
                                  color: "#334155",
                                }}
                              >
                                📁 स्टाफ फोल्डर्स (पेंडिंग जॉब्स):
                              </h4>
                              {Object.keys(pendingByStaff).length === 0 ? (
                                <p style={{ color: "#64748b", fontSize: "13px" }}>
                                  कोई पेंडिंग जॉब नहीं है।
                                </p>
                              ) : (
                                Object.keys(pendingByStaff).map((staffName) => (
                                  <div
                                    key={staffName}
                                    onClick={() => {
                                      setSelectedStaffFolder(staffName);
                                      setExpandedJobNo(null);
                                    }}
                                    style={{
                                      border: "1px solid #cbd5e1",
                                      padding: "12px",
                                      borderRadius: "6px",
                                      marginBottom: "8px",
                                      background: "#f8fafc",
                                      cursor: "pointer",
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                    }}
                                  >
                                    <div>
                                      📁 <strong>{staffName}</strong>
                                    </div>
                                    <span
                                      style={{
                                        background: "#d97706",
                                        color: "#fff",
                                        padding: "2px 8px",
                                        borderRadius: "10px",
                                        fontSize: "11px",
                                      }}
                                    >
                                      {pendingByStaff[staffName].length} जॉब्स
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStaffFolder(null);
                                  setExpandedJobNo(null);
                                }}
                                style={{
                                  marginBottom: "10px",
                                  padding: "6px 12px",
                                  background: "#64748b",
                                  color: "#fff",
                                  border: "none",
                                  borderRadius: "4px",
                                  cursor: "pointer",
                                }}
                              >
                                ← सभी स्टाफ फोल्डर्स पर वापस जाएं
                              </button>
                              <h4
                                style={{
                                  margin: "0 0 10px 0",
                                  color: "#d97706",
                                }}
                              >
                                📁 स्टाफ: {selectedStaffFolder} (पेंडिंग जॉब्स)
                              </h4>
                              {pendingByStaff[selectedStaffFolder].map(
                                (job) => {
                                  const isOpen =
                                    expandedJobNo === job.jobSheetNo;
                                  const vState = getJobCardVisualState(job);
                                  return (
                                    <div
                                      key={job.jobSheetNo}
                                      style={{
                                        border: `1.5px solid ${vState.cardBorder}`,
                                        borderRadius: "6px",
                                        marginBottom: "8px",
                                        background: vState.cardBg, // Part Pending Orange, Other Pending Yellow
                                        overflow: "hidden",
                                      }}
                                    >
                                      {vState.pendingByName && (
                                        <div
                                          style={{
                                            background: vState.bannerBg,
                                            color: vState.bannerText,
                                            padding: "4px 10px",
                                            fontSize: "11.5px",
                                            fontWeight: "bold",
                                            display: "flex",
                                            justifyContent: "space-between",
                                          }}
                                        >
                                          <span>
                                            ⏳ Pending by: {vState.pendingByName}
                                          </span>
                                          <span>
                                            {vState.type === "partPending"
                                              ? "Part Pending"
                                              : "Pending"}
                                          </span>
                                        </div>
                                      )}
                                      <div
                                        onClick={() =>
                                          setExpandedJobNo(
                                            isOpen ? null : job.jobSheetNo
                                          )
                                        }
                                        style={{
                                          padding: "10px 12px",
                                          cursor: "pointer",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          gap: "8px",
                                          fontSize: "12.5px",
                                          whiteSpace: "nowrap",
                                          overflowX: "auto",
                                        }}
                                      >
                                        <div
                                          style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "8px",
                                          }}
                                        >
                                          <span style={{ color: "#475569" }}>
                                            {job.date}
                                          </span>
                                          <span style={{ color: "#94a3b8" }}>|</span>
                                          <strong style={{ color: "#0f172a" }}>
                                            {job.customerName}
                                          </strong>
                                          <span style={{ color: "#94a3b8" }}>|</span>
                                          <strong style={{ color: "#2563eb" }}>
                                            {job.jobSheetNo}
                                          </strong>
                                          <span style={{color:"#0f766e",fontWeight:700,whiteSpace:"normal"}}>
                                            ID: {String(job.uniqueId || "").trim() || "उपलब्ध नहीं"}
                                          </span>
                                        </div>
                                        <span
                                          style={{
                                            fontSize: "11px",
                                            color: "#b45309",
                                            fontWeight: "bold",
                                          }}
                                        >
                                          {isOpen ? "▲" : "▼"}
                                        </span>
                                      </div>

                                      {isOpen && (
                                        <div
                                          style={{
                                            padding: "10px 12px",
                                            borderTop: "1px solid rgba(0,0,0,0.12)",
                                            background: "rgba(255,255,255,0.65)",
                                            fontSize: "12px",
                                            color: "#334155",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "5px",
                                          }}
                                        >
                                          <MachineUniqueIdLabel job={job} />
                                          <div>
                                            <strong>मोबाइल:</strong>{" "}
                                            {job.customerPhone}
                                          </div>
                                          <div>
                                            <strong>पता:</strong>{" "}
                                            {job.customerAddress || "-"}
                                          </div>
                                          <div>
                                            <strong>उत्पाद:</strong>{" "}
                                            {job.product}
                                          </div>
                                          <div>
                                            <strong>समस्या / फॉल्ट:</strong>{" "}
                                            {job.faultDetails || "-"}
                                          </div>
                                          <div>
                                            <strong>विवरण:</strong>{" "}
                                            {job.desc || "-"}
                                          </div>
                                          <div>
                                            <strong>पार्ट की स्थिति:</strong>{" "}
                                            {job.sparePartOption} -{" "}
                                            {job.sparePartName}
                                          </div>

                                          <div style={{ marginTop: "6px" }}>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setInspectedJob(job)
                                              }
                                              style={{
                                                padding: "6px 12px",
                                                background: "#d97706",
                                                color: "#fff",
                                                border: "none",
                                                borderRadius: "4px",
                                                fontSize: "12px",
                                                fontWeight: "bold",
                                                cursor: "pointer",
                                              }}
                                            >
                                              🖨️ पूरी जॉब शीट खोलें / प्रिंट करें
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {adminMainTab === "amc" && (
                    <div style={{padding:"12px",border:"1px solid #ddd",borderRadius:"8px",display:"grid",gap:"12px"}}>
                      <h3>📅 AMC</h3>
                      <div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}>
                        <button type="button" onClick={()=>setAmcTab("list")} style={{padding:"10px",background:amcTab==="list"?"#7c3aed":"#e5e7eb",color:amcTab==="list"?"white":"black",border:0,borderRadius:"6px"}}>AMC List</button>
                        <button type="button" onClick={()=>setAmcTab("add")} style={{padding:"10px",background:amcTab==="add"?"#7c3aed":"#e5e7eb",color:amcTab==="add"?"white":"black",border:0,borderRadius:"6px"}}>Convert to AMC</button>
                      </div>
                      {amcMessage && <p role="status">{amcMessage}</p>}
                      {amcTab === "add" ? (
                        <div style={{display:"grid",gap:"10px"}}>
                          <label>Unique ID डालें (NS...)</label>
                          <input style={inputStyle} placeholder="Unique ID" value={amcSelectedId}
                            onChange={e=>{
                              const id=e.target.value.trim().toUpperCase();
                              setAmcSelectedId(id);
                              const previous=amcRecords.find(a=>a.uniqueId===id);
                              setAmcStart(previous?.startDate||"");
                              setAmcEnd(previous?.endDate||"");
                              setAmcServiceLimit(String(previous?.serviceLimit??4));
                            }} />
                          {amcSelectedId && (() => {
                            const m=masterRecords.find(x=>x.uniqueId===amcSelectedId);
                            if (!m) return <p style={{color:"#b91c1c"}}>यह ID Machine Master में नहीं मिली। पहले Job Sheet सेव करें।</p>;
                            const company=m.companyName||m.company||m.customerName||"";
                            const category=m.categoryType||m.serviceCategory||m.productType||"";
                            return <div style={{padding:"10px",background:"#f1f5f9",borderRadius:"8px"}}>
                              <strong>मास्टर डेटा से अपने-आप चुना गया</strong>
                              <div>कंपनी: {company||"मास्टर में नहीं है"}</div>
                              <div>कैटेगरी: {category||"मास्टर में नहीं है"}</div>
                              <div>ग्राहक: {m.customerName} | मोबाइल: {m.mobile}</div>
                              <div>यूनिट: {m.unitModel} / {m.unitSerial}</div>
                              <div>इंडोर: {m.indoorModel} / {m.indoorSerial}</div>
                              <div>आउटडोर: {m.outdoorModel} / {m.outdoorSerial}</div>
                              <div>कंप्रेसर: {m.compressorModel} / {m.compressorSerial}</div>
                              <div>इंडोर मोटर: {m.indoorMotorModel} / {m.indoorMotorSerial}</div>
                              <div>आउटडोर मोटर: {m.outdoorMotorModel} / {m.outdoorMotorSerial}</div>
                            </div>;
                          })()}
                          <label>AMC Start Date</label><input style={inputStyle} type="date" value={amcStart} onChange={e=>setAmcStart(e.target.value)}/>
                          <label>AMC End Date</label><input style={inputStyle} type="date" value={amcEnd} onChange={e=>setAmcEnd(e.target.value)}/>
                          <label>Included Service Visits</label><input style={inputStyle} type="number" min="0" value={amcServiceLimit} onChange={e=>setAmcServiceLimit(e.target.value)}/>
                          <button type="button" disabled={amcBusy} onClick={saveAmcContract} style={{padding:"12px",background:"#166534",color:"white",border:0,borderRadius:"6px"}}>{amcBusy?"Saving...":"Convert to AMC"}</button>
                        </div>
                      ) : (
                        <div style={{display:"grid",gap:"10px"}}>
                          {(() => {
                            const companies=[...new Set(amcRecords.map(a=>a.company).filter(Boolean))].sort();
                            const categories=[...new Set(amcRecords.filter(a=>a.company===amcCompanyFilter).map(a=>a.category).filter(Boolean))].sort();
                            const selected=amcRecords.filter(a=>a.company===amcCompanyFilter && a.category===amcCategoryFilter);
                            const detail=selected.find(a=>a.uniqueId===amcExpandedId);
                            const navButton=(label,onClick,active=false)=> <button type="button" onClick={onClick} style={{display:"flex",justifyContent:"space-between",alignItems:"center",width:"100%",padding:"12px",border:"1px solid #cbd5e1",borderRadius:"8px",background:active?"#e0f2fe":"#fff",color:"#0f172a",textAlign:"left",cursor:"pointer",fontWeight:600}}>{label}<span aria-hidden="true">→</span></button>;
                            return <div style={{display:"grid",gap:"12px",width:"100%"}}>
                              <div style={{display:"flex",gap:"6px",flexWrap:"wrap",alignItems:"center"}}>
                                <button type="button" onClick={()=>{setAmcCompanyFilter("");setAmcCategoryFilter("");setAmcExpandedId("");}}>1. Company</button>
                                {amcCompanyFilter && <><span>→</span><button type="button" onClick={()=>{setAmcCategoryFilter("");setAmcExpandedId("");}}>2. {amcCompanyFilter}</button></>}
                                {amcCategoryFilter && <><span>→</span><button type="button" onClick={()=>setAmcExpandedId("")}>3. {amcCategoryFilter}</button></>}
                                {detail && <><span>→</span><strong>4. Machine Details</strong></>}
                              </div>
                              {!amcCompanyFilter ? <>
                                <h4>1. Company</h4>
                                {companies.map(c=>navButton(`${c} — ${amcRecords.filter(a=>a.company===c).length} मशीन`,()=>{setAmcCompanyFilter(c);setAmcCategoryFilter("");setAmcExpandedId("");}))}
                              </> : !amcCategoryFilter ? <>
                                <h4>2. {amcCompanyFilter} — Service Category</h4>
                                {categories.map(c=>navButton(`${c} — ${amcRecords.filter(a=>a.company===amcCompanyFilter&&a.category===c).length} मशीन`,()=>{setAmcCategoryFilter(c);setAmcExpandedId("");}))}
                              </> : !detail ? <>
                                <h4>3. {amcCategoryFilter} — Unique ID / Machine List ({selected.length})</h4>
                                {selected.map(a=>navButton(`${a.uniqueId} — ${a.customerName||""}`,()=>setAmcExpandedId(a.uniqueId)))}
                              </> : (()=>{
                                const a=detail,m=masterRecords.find(x=>x.uniqueId===a.uniqueId),jobs=amcJobsFor(a.uniqueId);
                                const completed=jobs.filter(j=>j.status==="Completed").length;
                                const expired=a.endDate && a.endDate < new Date().toISOString().slice(0,10);
                                const soon=a.endDate && !expired && (new Date(a.endDate)-new Date())/86400000 <= 30;
                                const fields=[
                                  ["1. Unique ID",a.uniqueId],["2. Company",a.company],["3. Service Category",a.category],
                                  ["4. Customer",a.customerName],["5. Mobile",a.mobile],["6. Address",m?.address],
                                  ["7. AMC Start",a.startDate],["8. AMC End",a.endDate],
                                  ["9. Status",expired?"Expired":soon?"Expiring soon":"Active"],
                                  ["10. Service Visits",`${completed}/${a.serviceLimit||0}`],
                                  ["11. Unit Model",m?.unitModel],["12. Unit Serial",m?.unitSerial],
                                  ["13. Indoor Model",m?.indoorModel],["14. Indoor Serial",m?.indoorSerial],
                                  ["15. Outdoor Model",m?.outdoorModel],["16. Outdoor Serial",m?.outdoorSerial],
                                  ["17. Compressor Model",m?.compressorModel],["18. Compressor Serial",m?.compressorSerial],
                                  ["19. Indoor Motor Model",m?.indoorMotorModel],["20. Indoor Motor Serial",m?.indoorMotorSerial],
                                  ["21. Outdoor Motor Model",m?.outdoorMotorModel],["22. Outdoor Motor Serial",m?.outdoorMotorSerial]
                                ];
                                return <div style={{display:"grid",gap:"10px"}}>
                                  <h4>4. Machine Details & Service History</h4>
                                  {fields.map(([label,value])=><div key={label} style={{display:"grid",gridTemplateColumns:"minmax(110px,40%) minmax(0,1fr)",gap:"12px",padding:"10px",borderBottom:"1px solid #e2e8f0",textAlign:"left",overflowWrap:"anywhere"}}><strong>{label}</strong><span>{value||"—"}</span></div>)}
                                  <h4>Service History ({jobs.length})</h4>
                                  {jobs.length===0?<p>अभी कोई सर्विस रिकॉर्ड नहीं है।</p>:jobs.map((j,i)=><div key={j.id||i} style={{padding:"10px",borderBottom:"1px solid #e2e8f0"}}>{i+1}. {j.jobSheetNo||j.id} — {j.status} — {j.faultDetails||j.desc||""}</div>)}
                                  {completed>=3 && <p style={{color:"#b45309"}}>⚠️ बार-बार सर्विस हुई है; मशीन की जाँच करें।</p>}
                                  <button type="button" onClick={()=>{setAmcSelectedId(a.uniqueId);setAmcCompany(a.company||"");setAmcCategory(a.category||"");setAmcStart(a.startDate||"");setAmcEnd(a.endDate||"");setAmcServiceLimit(String(a.serviceLimit??4));setAmcTab("add");}}>Edit AMC</button>
                                </div>;
                              })()}
                            </div>;
                          })()}
                          {amcRecords.length===0 && <p>AMC रिकॉर्ड नहीं है। पहले Job Sheet सेव करें, फिर Convert to AMC खोलें।</p>}
                        </div>
                      )}
                    </div>
                  )}

                  {adminMainTab === "spares" && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          marginBottom: "12px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setAdminSpareSubTab("stock")}
                          style={{
                            flex: 1,
                            padding: "6px",
                            backgroundColor:
                              adminSpareSubTab === "stock"
                                ? "#0284c7"
                                : "#f1f5f9",
                            color:
                              adminSpareSubTab === "stock" ? "#fff" : "#334155",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "bold",
                            cursor: "pointer",
                          }}
                        >
                          स्टॉक ({spareStock.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminSpareSubTab("pendingParts")}
                          style={{
                            flex: 1,
                            padding: "6px",
                            backgroundColor:
                              adminSpareSubTab === "pendingParts"
                                ? "#8b5cf6"
                                : "#f1f5f9",
                            color:
                              adminSpareSubTab === "pendingParts"
                                ? "#fff"
                                : "#334155",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "bold",
                            cursor: "pointer",
                          }}
                        >
                          पेंडिंग पार्ट्स ({partPendingJobsList.length})
                        </button>
                      </div>

                      {adminSpareSubTab === "stock" && (
                        <div>
                          <form
                            onSubmit={handleAddStockItem}
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                              background: "#f8fafc",
                              padding: "10px",
                              borderRadius: "6px",
                              marginBottom: "12px",
                              border: "1px solid #cbd5e1",
                            }}
                          >
                            <h4 style={{ margin: "0", fontSize: "13px" }}>
                              नया स्पेयर पार्ट स्टॉक जोड़ें
                            </h4>
                            <input
                              type="text"
                              placeholder="पार्ट का नाम (जैसे: Compressor 1.5 Ton)"
                              value={newStockName}
                              onChange={(e) => setNewStockName(e.target.value)}
                              style={inputStyle}
                            />
                            <div style={{ display: "flex", gap: "8px" }}>
                              <input
                                type="number"
                                placeholder="मात्रा (Qty)"
                                value={newStockQty}
                                onChange={(e) => setNewStockQty(e.target.value)}
                                style={{ ...inputStyle, flex: 1 }}
                              />
                              <input
                                type="number"
                                placeholder="रेट (₹)"
                                value={newStockRate}
                                onChange={(e) => setNewStockRate(e.target.value)}
                                style={{ ...inputStyle, flex: 1 }}
                              />
                            </div>
                            <input
                              type="text"
                              placeholder="विवरण (Description)"
                              value={newStockDesc}
                              onChange={(e) => setNewStockDesc(e.target.value)}
                              style={inputStyle}
                            />
                            <button
                              type="submit"
                              style={{
                                padding: "8px",
                                backgroundColor: "#166534",
                                color: "#fff",
                                border: "none",
                                borderRadius: "4px",
                                fontWeight: "bold",
                                fontSize: "12px",
                                cursor: "pointer",
                              }}
                            >
                              + स्टॉक में जोड़ें
                            </button>
                          </form>

                          {spareStock.map((item, idx) => (
                            <div
                              key={idx}
                              style={{
                                border: "1px solid #e2e8f0",
                                padding: "10px",
                                borderRadius: "6px",
                                marginBottom: "8px",
                                background: "#fff",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                }}
                              >
                                <strong>{item.name}</strong>
                                <span
                                  style={{
                                    color: "#166534",
                                    fontWeight: "bold",
                                    fontSize: "12px",
                                  }}
                                >
                                  Qty: {item.qty} | ₹{item.rate}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "#64748b",
                                  marginTop: "2px",
                                }}
                              >
                                विवरण: {item.desc}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {adminSpareSubTab === "pendingParts" && (
                        <div>
                          <h4
                            style={{
                              margin: "0 0 10px 0",
                              fontSize: "13px",
                              color: "#334155",
                            }}
                          >
                            📁 पार्ट-वाइज पेंडिंग फ़ोल्डर:
                          </h4>
                          {Object.keys(partsPendingByName).length === 0 ? (
                            <p style={{ color: "#64748b", fontSize: "13px" }}>
                              कोई पेंडिंग पार्ट उपलब्ध नहीं है।
                            </p>
                          ) : (
                            Object.keys(partsPendingByName).map((partKey) => (
                              <div
                                key={partKey}
                                style={{
                                  border: "1.5px solid #f97316",
                                  padding: "10px",
                                  borderRadius: "6px",
                                  marginBottom: "8px",
                                  background: "#ffedd5",
                                }}
                              >
                                <div
                                  style={{
                                    fontWeight: "bold",
                                    color: "#9a3412",
                                    fontSize: "13px",
                                  }}
                                >
                                  ⚙️ {partKey} ({partsPendingByName[partKey].length})
                                </div>
                                {partsPendingByName[partKey].map((job) => (
                                  <div
                                    key={job.jobSheetNo}
                                    style={{
                                      fontSize: "12px",
                                      marginTop: "6px",
                                      paddingTop: "6px",
                                      borderTop: "1px dashed #fdba74",
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                    }}
                                  >
                                    <div>
                                      <strong>{job.jobSheetNo}</strong> -{" "}
                                      {job.customerName} (मॉडल:{" "}
                                      {job.sparePartModel})
                                      {job.pendingBy && (
                                        <div
                                          style={{
                                            fontSize: "11px",
                                            color: "#c2410c",
                                            fontWeight: "bold",
                                          }}
                                        >
                                          Pending by: {job.pendingBy}
                                        </div>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setInspectedJob(job)}
                                      style={{
                                        padding: "4px 8px",
                                        background: "#ea580c",
                                        color: "#fff",
                                        border: "none",
                                        borderRadius: "4px",
                                        fontSize: "11px",
                                        cursor: "pointer",
                                      }}
                                    >
                                      जॉब शीट
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {adminMainTab === "attendance" && (
                    <div>
                      <h4
                        style={{
                          margin: "0 0 10px 0",
                          fontSize: "14px",
                          color: "#5b21b6",
                        }}
                      >
                        📅 स्टाफ अटेंडेंस व लाइव GPS रूट हिस्ट्री
                      </h4>

                      {attSelectedYear !== null && (
                        <div
                          style={{
                            marginBottom: "10px",
                            display: "flex",
                            gap: "6px",
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setAttSelectedYear(null);
                              setAttSelectedMonth(null);
                              setAttSelectedStaffPhone(null);
                            }}
                            style={{
                              padding: "5px 10px",
                              background: "#e2e8f0",
                              color: "#0f172a",
                              border: "none",
                              borderRadius: "4px",
                              fontSize: "12px",
                              cursor: "pointer",
                            }}
                          >
                            वर्ष ({attSelectedYear})
                          </button>
                          {attSelectedMonth !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setAttSelectedMonth(null);
                                setAttSelectedStaffPhone(null);
                              }}
                              style={{
                                padding: "5px 10px",
                                background: "#e2e8f0",
                                color: "#0f172a",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                cursor: "pointer",
                              }}
                            >
                              महीना (
                              {
                                HINDI_MONTHS[
                                  parseInt(attSelectedMonth, 10) - 1
                                ]
                              }
                              )
                            </button>
                          )}
                          {attSelectedStaffPhone !== null && (
                            <button
                              type="button"
                              onClick={() => setAttSelectedStaffPhone(null)}
                              style={{
                                padding: "5px 10px",
                                background: "#ddd6fe",
                                color: "#4c1d95",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "bold",
                                cursor: "pointer",
                              }}
                            >
                              स्टाफ ({attSelectedStaffPhone})
                            </button>
                          )}
                        </div>
                      )}

                      {attSelectedYear === null && (
                        <div>
                          <div
                            style={{
                              fontSize: "12px",
                              color: "#64748b",
                              marginBottom: "8px",
                            }}
                          >
                            वर्ष चुनें:
                          </div>
                          {availableYears.map((yr) => {
                            const count = attendanceRecords.filter(
                              (r) => r.year === yr
                            ).length;
                            return (
                              <div
                                key={yr}
                                onClick={() => setAttSelectedYear(yr)}
                                style={{
                                  border: "1px solid #cbd5e1",
                                  padding: "12px",
                                  borderRadius: "6px",
                                  marginBottom: "8px",
                                  background: "#f8fafc",
                                  cursor: "pointer",
                                  display: "flex",
                                  justifyContent: "space-between",
                                }}
                              >
                                <span>
                                  📁 <strong>वर्ष {yr}</strong>
                                </span>
                                <span
                                  style={{
                                    background: "#7c3aed",
                                    color: "#fff",
                                    padding: "2px 8px",
                                    borderRadius: "10px",
                                    fontSize: "11px",
                                  }}
                                >
                                  {count} रिकॉर्ड्स
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {attSelectedYear !== null &&
                        attSelectedMonth === null && (
                          <div>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#64748b",
                                marginBottom: "8px",
                              }}
                            >
                              वर्ष {attSelectedYear} का महीना चुनें:
                            </div>
                            {HINDI_MONTHS.map((mLabel, idx) => {
                              const mCode = String(idx + 1).padStart(2, "0");
                              const count = attendanceRecords.filter(
                                (r) =>
                                  r.year === attSelectedYear &&
                                  r.month === mCode
                              ).length;
                              return (
                                <div
                                  key={mCode}
                                  onClick={() => setAttSelectedMonth(mCode)}
                                  style={{
                                    border: "1px solid #cbd5e1",
                                    padding: "10px 12px",
                                    borderRadius: "6px",
                                    marginBottom: "6px",
                                    background:
                                      count > 0 ? "#f5f3ff" : "#ffffff",
                                    cursor: "pointer",
                                    display: "flex",
                                    justifyContent: "space-between",
                                  }}
                                >
                                  <span>
                                    📂 <strong>{mLabel}</strong>
                                  </span>
                                  <span
                                    style={{
                                      background:
                                        count > 0 ? "#7c3aed" : "#cbd5e1",
                                      color: "#fff",
                                      padding: "2px 8px",
                                      borderRadius: "10px",
                                      fontSize: "11px",
                                    }}
                                  >
                                    {count} दिन
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {attSelectedYear !== null &&
                        attSelectedMonth !== null &&
                        attSelectedStaffPhone === null && (
                          <div>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#64748b",
                                marginBottom: "8px",
                              }}
                            >
                              स्टाफ फोल्डर चुनें:
                            </div>
                            {(() => {
                              const monthRecords = attendanceRecords.filter(
                                (r) =>
                                  r.year === attSelectedYear &&
                                  r.month === attSelectedMonth
                              );
                              const groupedByStaff = monthRecords.reduce(
                                (acc, rec) => {
                                  const key = rec.staffPhone || "unknown";
                                  if (!acc[key]) {
                                    acc[key] = {
                                      phone: key,
                                      name: rec.staffName || key,
                                      days: [],
                                    };
                                  }
                                  acc[key].days.push(rec);
                                  return acc;
                                },
                                {}
                              );

                              const staffKeys = Object.keys(groupedByStaff);
                              if (staffKeys.length === 0) {
                                return (
                                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                                    इस महीने में कोई अटेंडेंस रिकॉर्ड नहीं मिला।
                                  </p>
                                );
                              }

                              return staffKeys.map((sKey) => {
                                const info = groupedByStaff[sKey];
                                return (
                                  <div
                                    key={sKey}
                                    onClick={() => setAttSelectedStaffPhone(sKey)}
                                    style={{
                                      border: "1px solid #cbd5e1",
                                      padding: "12px",
                                      borderRadius: "6px",
                                      marginBottom: "8px",
                                      background: "#f8fafc",
                                      cursor: "pointer",
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                    }}
                                  >
                                    <div>
                                      👤 <strong>{info.name}</strong>
                                    </div>
                                    <span
                                      style={{
                                        background: "#7c3aed",
                                        color: "#fff",
                                        padding: "2px 8px",
                                        borderRadius: "10px",
                                        fontSize: "11px",
                                      }}
                                    >
                                      {info.days.length} दिन उपस्थित
                                    </span>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        )}

                      {attSelectedYear !== null &&
                        attSelectedMonth !== null &&
                        attSelectedStaffPhone !== null && (
                          <div>
                            {attendanceRecords
                              .filter(
                                (r) =>
                                  r.year === attSelectedYear &&
                                  r.month === attSelectedMonth &&
                                  r.staffPhone === attSelectedStaffPhone
                              )
                              .sort((a, b) =>
                                (b.dateKey || "").localeCompare(a.dateKey || "")
                              )
                              .map((rec) => {
                                const pts = Array.isArray(rec.routePoints)
                                  ? rec.routePoints
                                  : [];
                                return (
                                  <div
                                    key={rec.docId}
                                    style={{
                                      border: "1px solid #cbd5e1",
                                      borderRadius: "8px",
                                      padding: "12px",
                                      marginBottom: "10px",
                                      background: "#ffffff",
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        borderBottom: "1px solid #e2e8f0",
                                        paddingBottom: "6px",
                                        marginBottom: "8px",
                                      }}
                                    >
                                      <strong>📅 तारीख: {rec.dateKey}</strong>
                                      <span
                                        style={{
                                          fontSize: "12px",
                                          fontWeight: "bold",
                                          color: rec.outTime
                                            ? "#166534"
                                            : "#d97706",
                                        }}
                                      >
                                        {calcWorkDuration(
                                          rec.inTime,
                                          rec.outTime
                                        )}
                                      </span>
                                    </div>

                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        fontSize: "13px",
                                        marginBottom: "8px",
                                      }}
                                    >
                                      <span>
                                        🟢 <strong>IN:</strong>{" "}
                                        {formatTime12(rec.inTime)}
                                      </span>
                                      <span>
                                        🔴 <strong>OUT:</strong>{" "}
                                        {rec.outTime
                                          ? formatTime12(rec.outTime)
                                          : "अभी ड्यूटी पर (Active)"}
                                      </span>
                                    </div>

                                    {!rec.outTime && (
                                      <div style={{ marginBottom: "8px" }}>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleAdminMarkStaffOut(rec)
                                          }
                                          style={{
                                            padding: "6px 12px",
                                            background: "#dc2626",
                                            color: "#fff",
                                            border: "none",
                                            borderRadius: "4px",
                                            fontSize: "12px",
                                            fontWeight: "bold",
                                            cursor: "pointer",
                                          }}
                                        >
                                          🔴 अभी Log Out मार्क करें
                                        </button>
                                      </div>
                                    )}

                                    <div
                                      style={{
                                        fontSize: "12px",
                                        fontWeight: "bold",
                                        color: "#334155",
                                        marginBottom: "4px",
                                      }}
                                    >
                                      📍 पूरे दिन का GPS रूट ({pts.length} स्टॉप):
                                    </div>
                                    {pts.length === 0 ? (
                                      <div
                                        style={{
                                          fontSize: "12px",
                                          color: "#64748b",
                                        }}
                                      >
                                        कोई GPS पॉइंट रिकॉर्ड नहीं हुआ।
                                      </div>
                                    ) : (
                                      <div
                                        style={{
                                          display: "flex",
                                          flexDirection: "column",
                                          gap: "4px",
                                          background: "#f8fafc",
                                          padding: "8px",
                                          borderRadius: "6px",
                                        }}
                                      >
                                        {pts.map((p, idx) => (
                                          <div
                                            key={idx}
                                            style={{
                                              fontSize: "12px",
                                              borderBottom:
                                                idx < pts.length - 1
                                                  ? "1px dashed #cbd5e1"
                                                  : "none",
                                              paddingBottom: "4px",
                                            }}
                                          >
                                            <strong>{p.timeText}</strong> —{" "}
                                            {p.address || "Location"}
                                            {p.lat && p.lng && (
                                              <>
                                                {" "}
                                                (
                                                <a
                                                  href={`https://maps.google.com/?q=${p.lat},${p.lng}`}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  style={{ color: "#2563eb" }}
                                                >
                                                  Map देखें
                                                </a>
                                                )
                                              </>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                    </div>
                  )}

                  {adminMainTab === "staffInOut" && (
                    <div>
                      <h4
                        style={{
                          margin: "0 0 10px 0",
                          fontSize: "14px",
                          color: "#b45309",
                        }}
                      >
                        ⏱️ स्टाफ Duty IN / OUT प्रबंधन
                      </h4>

                      <form
                        onSubmit={handleAdminMarkStaffIn}
                        style={{
                          background: "#fffbeb",
                          border: "1px solid #fcd34d",
                          borderRadius: "8px",
                          padding: "12px",
                          marginBottom: "14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "13px",
                            fontWeight: "bold",
                            color: "#92400e",
                          }}
                        >
                          🟢 स्टाफ Duty IN दर्ज करें (Manual Check-In):
                        </div>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <input
                            type="tel"
                            maxLength="10"
                            placeholder="10 अंकों का मोबाइल नंबर"
                            value={manualInPhone}
                            onChange={(e) => setManualInPhone(e.target.value)}
                            style={{ ...inputStyle, flex: 1 }}
                            required
                          />
                          <input
                            type="text"
                            placeholder="स्टाफ का नाम (वैकल्पिक)"
                            value={manualInName}
                            onChange={(e) => setManualInName(e.target.value)}
                            style={{ ...inputStyle, flex: 1 }}
                          />
                        </div>
                        <button
                          type="submit"
                          style={{
                            padding: "9px",
                            background: "#166534",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            fontWeight: "bold",
                            fontSize: "13px",
                            cursor: "pointer",
                          }}
                        >
                          🟢 Duty IN सेव करें
                        </button>
                      </form>

                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: "bold",
                          color: "#334155",
                          marginBottom: "8px",
                        }}
                      >
                        🔴 जिन स्टाफ का Log Out पेंडिंग है ({pendingLogoutRecords.length}):
                      </div>

                      {pendingLogoutRecords.length === 0 ? (
                        <p style={{ color: "#64748b", fontSize: "13px" }}>
                          कोई स्टाफ अभी Log Out के लिए पेंडिंग नहीं है।
                        </p>
                      ) : (
                        pendingLogoutRecords.map((rec) => (
                          <div
                            key={rec.docId}
                            style={{
                              border: "1px solid #cbd5e1",
                              borderRadius: "8px",
                              padding: "10px 12px",
                              marginBottom: "8px",
                              background: "#f8fafc",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <div>
                              <div
                                style={{ fontSize: "13px", fontWeight: "bold" }}
                              >
                                👤 {rec.staffName}
                              </div>
                              <div
                                style={{ fontSize: "12px", color: "#475569" }}
                              >
                                📅 {rec.dateKey} | 🟢 IN:{" "}
                                {formatTime12(rec.inTime)} |{" "}
                                {calcWorkDuration(rec.inTime, null)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAdminMarkStaffOut(rec)}
                              style={{
                                padding: "8px 12px",
                                background: "#dc2626",
                                color: "#fff",
                                border: "none",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: "bold",
                                cursor: "pointer",
                                whiteSpace: "nowrap",
                              }}
                            >
                              🔴 Log Out करें
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {adminMainTab === "logins" && (
                    <div>
                      <h4 style={{ margin: "0 0 10px 0", fontSize: "13px" }}>
                        यूज़र लॉगिन ट्रैकिंग (कुल {loginLogs.length} रिकॉर्ड्स):
                      </h4>
                      {loginLogs.length === 0 ? (
                        <p style={{ color: "#64748b", fontSize: "13px" }}>
                          अभी तक किसी यूज़र ने लॉगिन नहीं किया है।
                        </p>
                      ) : (
                        loginLogs.map((log, idx) => (
                          <div
                            key={idx}
                            style={{
                              border: "1px solid #cbd5e1",
                              padding: "10px",
                              borderRadius: "6px",
                              marginBottom: "8px",
                              background: "#f8fafc",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div>
                              <div
                                style={{ fontSize: "13px", fontWeight: "bold" }}
                              >
                                {log.name}
                              </div>
                              <div
                                style={{ fontSize: "11px", color: "#64748b" }}
                              >
                                अंतिम लॉगिन: {log.lastLoginText}
                              </div>
                            </div>
                            <span
                              style={{
                                background: "#2563eb",
                                color: "#fff",
                                padding: "4px 10px",
                                borderRadius: "12px",
                                fontSize: "12px",
                                fontWeight: "bold",
                              }}
                            >
                              {log.loginCount} बार
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {adminMainTab === "staffList" && (
                    <div>
                      <h4
                        style={{
                          margin: "0 0 10px 0",
                          fontSize: "14px",
                          color: "#0f766e",
                        }}
                      >
                        👷 अधिकृत स्टाफ लिस्ट &amp; Assigned Products
                      </h4>

                      <form
                        onSubmit={handleAddRegisteredStaff}
                        style={{
                          background: "#f0fdfa",
                          border: "1px solid #99f6e4",
                          borderRadius: "8px",
                          padding: "12px",
                          marginBottom: "14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "13px",
                            fontWeight: "bold",
                            color: "#115e59",
                          }}
                        >
                          ➕ नया स्टाफ नंबर व नाम जोड़ें:
                        </div>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <input
                            type="text"
                            placeholder="स्टाफ का नाम"
                            value={newStaffName}
                            onChange={(e) => setNewStaffName(e.target.value)}
                            style={{ ...inputStyle, flex: 1 }}
                            required
                          />
                          <input
                            type="tel"
                            maxLength="10"
                            placeholder="10 अंकों का मोबाइल नंबर"
                            value={newStaffPhone}
                            onChange={(e) => setNewStaffPhone(e.target.value)}
                            style={{ ...inputStyle, flex: 1 }}
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          style={{
                            padding: "10px",
                            background: "#0f766e",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            fontWeight: "bold",
                            fontSize: "13px",
                            cursor: "pointer",
                          }}
                        >
                          ✅ स्टाफ लिस्ट में जोड़ें
                        </button>
                      </form>

                      {registeredStaff.length === 0 ? (
                        <p style={{ color: "#64748b", fontSize: "13px" }}>
                          अभी स्टाफ लिस्ट खाली है। ऊपर से स्टाफ नंबर जोड़ें।
                        </p>
                      ) : (
                        registeredStaff.map((st) => {
                          const assignedList = Array.isArray(st.assignedProducts)
                            ? st.assignedProducts
                            : [];
                          return (
                            <div
                              key={st.phone}
                              style={{
                                border: "1px solid #cbd5e1",
                                borderRadius: "8px",
                                padding: "10px 12px",
                                marginBottom: "8px",
                                background: "#f8fafc",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "8px",
                              }}
                            >
                              <div>
                                <div
                                  style={{
                                    fontSize: "13px",
                                    fontWeight: "bold",
                                  }}
                                >
                                  👷 {st.name}
                                </div>
                                <div
                                  style={{ fontSize: "12px", color: "#475569" }}
                                >
                                  📱 {st.phone} | जोड़ा गया: {st.addedAt || "-"}
                                </div>
                                <div
                                  style={{
                                    fontSize: "11px",
                                    color: "#0f766e",
                                    marginTop: "3px",
                                    fontWeight: "bold",
                                  }}
                                >
                                  {assignedList.length > 0
                                    ? `📦 ${assignedList.length} Products: ${assignedList.join(
                                        ", "
                                      )}`
                                    : "📦 सभी Products (No Filter)"}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: "6px" }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingStaffProducts({
                                      phone: st.phone,
                                      name: st.name,
                                      assignedProducts: assignedList,
                                    })
                                  }
                                  style={{
                                    padding: "6px 10px",
                                    background: "#0284c7",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "4px",
                                    fontSize: "12px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  📦 Products
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteRegisteredStaff(st.phone, st.name)
                                  }
                                  style={{
                                    padding: "6px 10px",
                                    background: "#dc2626",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "4px",
                                    fontSize: "12px",
                                    fontWeight: "bold",
                                    cursor: "pointer",
                                  }}
                                >
                                  हटाएं
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {adminMainTab === "instagramAlert" && (
                    <div>
                      <h4
                        style={{
                          margin: "0 0 8px 0",
                          fontSize: "14px",
                          color: "#be185d",
                        }}
                      >
                        📲 Instagram नोटिस अलर्ट (Online Complaint, Pending &amp; Completed)
                      </h4>
                      <p
                        style={{
                          fontSize: "12px",
                          color: "#475569",
                          margin: "0 0 10px 0",
                        }}
                      >
                        जब भी कोई कस्टमर ऑनलाइन शिकायत दर्ज करे या स्टाफ किसी जॉब को Pending या Completed मार्क करे, तो Telegram के साथ-साथ यहाँ दिया गया Instagram Webhook / Automation URL भी अपने आप नोटिस भेजेगा।
                      </p>

                      <div
                        style={{
                          background: "#fdf2f8",
                          border: "1px solid #fbcfe8",
                          borderRadius: "8px",
                          padding: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        <label
                          style={{
                            fontSize: "12px",
                            fontWeight: "bold",
                            color: "#9d174d",
                          }}
                        >
                          Instagram Webhook / Make / Zapier / n8n URL:
                        </label>
                        <input
                          type="url"
                          placeholder="https://hook.eu2.make.com/..."
                          value={instaWebhookInput}
                          onChange={(e) => setInstaWebhookInput(e.target.value)}
                          style={inputStyle}
                        />
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = instaWebhookInput.trim();
                              localStorage.setItem(
                                "hrs_instagram_webhook_url",
                                trimmed
                              );
                              alert(
                                trimmed
                                  ? "✅ Instagram Webhook URL सेव हो गया!"
                                  : "ℹ️ Instagram Webhook URL हटा दिया गया।"
                              );
                            }}
                            style={{
                              flex: 1,
                              padding: "10px",
                              background: "#be185d",
                              color: "#fff",
                              border: "none",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "13px",
                              cursor: "pointer",
                            }}
                          >
                            💾 सेटिंग सेव करें
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = instaWebhookInput.trim();
                              if (!trimmed) {
                                alert("पहले Instagram Webhook URL दर्ज करें!");
                                return;
                              }
                              sendInstagramNotice(
                                "Test Notice",
                                {
                                  jobSheetNo: "TEST-001",
                                  customerName: "Test Customer",
                                  customerPhone: "9999999999",
                                  product: "Split AC",
                                  customerAddress: "Prayagraj",
                                  status: "Pending",
                                  pendingBy: "Test Staff",
                                },
                                "Admin Test",
                                trimmed
                              );
                              alert("📤 टेस्ट Instagram नोटिस भेजा गया!");
                            }}
                            style={{
                              padding: "10px 14px",
                              background: "#0284c7",
                              color: "#fff",
                              border: "none",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "13px",
                              cursor: "pointer",
                            }}
                          >
                            📤 Test भेजें
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}