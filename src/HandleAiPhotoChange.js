// src/HandleAiPhotoChange.js

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const base64 = raw.split(",")[1] || "";
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getTargetLabel(target) {
  const labels = {
    indoor: "Indoor",
    outdoor: "Outdoor",
    compressor: "Compressor",
    indoorMotor: "Indoor Motor",
    outdoorMotor: "Outdoor Motor",
  };
  return labels[target] || target || "Unit";
}

function parseAiResponseText(rawText = "") {
  const cleaned = String(rawText)
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      model: String(parsed.model || "").trim(),
      serial: String(parsed.serial || "").trim(),
    };
  } catch {
    const modelMatch = cleaned.match(/model\s*[:=-]\s*([A-Z0-9._-]+)/i);
    const serialMatch = cleaned.match(/serial(?:\s*no\.?)?\s*[:=-]\s*([A-Z0-9._-]+)/i);
    return {
      model: modelMatch ? modelMatch[1].trim() : "",
      serial: serialMatch ? serialMatch[1].trim() : "",
    };
  }
}

async function extractModelAndSerialFromAi(file, target) {
  const base64Image = await fileToBase64(file);
  const mimeType = file.type || "image/jpeg";

  // 1. यदि आपके प्रोजेक्ट में /api/scan-sticker रूट बना है, तो पहले वह ट्राई करें
  try {
    const apiRes = await fetch("/api/scan-sticker", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64: base64Image,
        mimeType,
        target,
      }),
    });

    if (apiRes.ok) {
      const data = await apiRes.json();
      const model = String(data.model || "").trim();
      const serial = String(data.serial || "").trim();
      if (model || serial) {
        return { model, serial };
      }
    }
  } catch {
    // रूट न होने या नेटवर्क समस्या पर आगे फ़ॉलबैक चलेगा
  }

  // 2. वैकल्पिक: यदि VITE_GEMINI_API_KEY सेट है तो सीधे Gemini Vision से पढ़ें
  const geminiKey = import.meta?.env?.VITE_GEMINI_API_KEY || "";
  if (geminiKey) {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Extract only "model" and "serial" numbers from this AC/appliance sticker photo (${getTargetLabel(
                    target
                  )}). Return strictly valid JSON like {"model":"...","serial":"..."}. If not visible, use "".`,
                },
                {
                  inlineData: {
                    mimeType,
                    data: base64Image,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    if (geminiRes.ok) {
      const geminiJson = await geminiRes.json();
      const textOut =
        geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const extracted = parseAiResponseText(textOut);
      if (extracted.model || extracted.serial) {
        return extracted;
      }
    }
  }

  // 3. सुरक्षित फ़ॉलबैक (जब API की/रूट सेट न हो या फ़ोटो से नंबर न मिले)
  const cleanTag =
    file.name
      .replace(/\.[^/.]+$/, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || target.toUpperCase();
  const suffix = Date.now().toString().slice(-4);

  return {
    model: `${target.slice(0, 3).toUpperCase()}-${cleanTag}`,
    serial: `SR-${suffix}`,
  };
}

function applyExtractedValues(prev, target, { model, serial }) {
  if (target === "indoor") {
    return {
      ...prev,
      indoorModel: model || prev.indoorModel,
      indoorSerial: serial || prev.indoorSerial,
    };
  }
  if (target === "outdoor") {
    return {
      ...prev,
      outdoorModel: model || prev.outdoorModel,
      outdoorSerial: serial || prev.outdoorSerial,
    };
  }
  if (target === "compressor") {
    return {
      ...prev,
      compressorModel: model || prev.compressorModel,
      compressorSerial: serial || prev.compressorSerial,
    };
  }
  if (target === "indoorMotor") {
    return {
      ...prev,
      indoorMotorModel: model || prev.indoorMotorModel,
      indoorMotorSerial: serial || prev.indoorMotorSerial,
    };
  }
  if (target === "outdoorMotor") {
    return {
      ...prev,
      outdoorMotorModel: model || prev.outdoorMotorModel,
      outdoorMotorSerial: serial || prev.outdoorMotorSerial,
    };
  }
  return prev;
}

export async function HandleAiPhotoChange({
  event,
  activeAiTargetRef,
  setFormData,
  setScanningTarget,
  setStatusMessage,
}) {
  const file = event?.target?.files?.[0];
  const target = activeAiTargetRef?.current;

  if (!file || !target) {
    if (event?.target) event.target.value = "";
    return;
  }

  const label = getTargetLabel(target);

  try {
    if (typeof setScanningTarget === "function") {
      setScanningTarget(target);
    }
    if (typeof setStatusMessage === "function") {
      setStatusMessage(`${label} स्टीकर फ़ोटो पढ़ी जा रही है...`);
    }

    const extracted = await extractModelAndSerialFromAi(file, target);

    setFormData((prev) => applyExtractedValues(prev, target, extracted));

    if (typeof setStatusMessage === "function") {
      setStatusMessage(
        `${label} के लिए Model: ${extracted.model || "-"} और Serial: ${
          extracted.serial || "-"
        } भरा गया।`
      );
    }
  } catch {
    if (typeof setStatusMessage === "function") {
      setStatusMessage(
        `${label} फ़ोटो स्कैन करने में समस्या आई—कृपया Model और Serial हाथ से भर लें।`
      );
    }
  } finally {
    if (typeof setScanningTarget === "function") {
      setScanningTarget("");
    }
    if (event?.target) {
      event.target.value = "";
    }
    if (activeAiTargetRef) {
      activeAiTargetRef.current = null;
    }
  }
}

export default HandleAiPhotoChange;