const vowelsAndConsonants = {
  "अ": "A", "आ": "A", "इ": "I", "ई": "I", "उ": "U", "ऊ": "U", "ऋ": "RI", "ए": "E",
  "ऐ": "AI", "ओ": "O", "औ": "AU", "क": "K", "ख": "KH", "ग": "G", "घ": "GH",
  "ङ": "N", "च": "CH", "छ": "CHH", "ज": "J", "झ": "JH", "ञ": "N", "ट": "T",
  "ठ": "TH", "ड": "D", "ढ": "DH", "ण": "N", "त": "T", "थ": "TH", "द": "D",
  "ध": "DH", "न": "N", "प": "P", "फ": "PH", "ब": "B", "भ": "BH", "म": "M",
  "य": "Y", "र": "R", "ल": "L", "व": "V", "श": "SH", "ष": "SH", "स": "S", "ह": "H",
  "ं": "N", "ँ": "N", "ः": "H", "ा": "A", "ि": "I", "ी": "I", "ु": "U", "ू": "U",
  "ृ": "RI", "े": "E", "ै": "AI", "ो": "O", "ौ": "AU", "ॅ": "E", "ॉ": "O",
};

function identityLetters(value, width) {
  return Array.from(String(value ?? "").normalize("NFD").toUpperCase())
    .map(character => vowelsAndConsonants[character] ?? character)
    .join("")
    .replace(/[^A-Z]/g, "")
    .slice(0, width)
    .padEnd(width, "X");
}

export function normalizeJobMobile(value) {
  const input = String(value ?? "").trim().replace(/[०-९]/g, digit => digit.charCodeAt(0) - 0x966);
  if (!/^[+\d\s()-]+$/.test(input)) return "";
  const digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits.length === 10 ? digits : "";
}

export function productIdPrefix({ customerName, customerAddress, customerPhone, categoryType, productType }) {
  const mobile = normalizeJobMobile(customerPhone);
  if (!mobile || ![customerName, customerAddress, categoryType, productType].every(value => String(value ?? "").trim())) {
    return "";
  }
  return identityLetters(customerName, 4) + identityLetters(customerAddress, 2) +
    mobile.slice(-2) + identityLetters(categoryType, 1) + identityLetters(productType, 1);
}

export function jobRecordKey(job) {
  return job?.id || job?.recordId || job?.jobSheetNo || "";
}

export function productIdentity(job) {
  return String(job?.uniqueId || "").trim() || "Unique ID लंबित";
}
