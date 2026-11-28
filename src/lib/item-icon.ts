// Pemetaan murni nama kebutuhan -> ikon & warna yang mewakili bendanya
// (sembako / alat / tenaga). Dipakai komponen ItemIcon. Tanpa backend/React
// agar bisa diuji langsung lewat node.
import type { ItemCategory, ItemKind } from "./types";

export type ItemIconKey =
  | "wheat" | "coffee" | "glassWater" | "cupSoda" | "utensils" | "soup"
  | "drumstick" | "cookie" | "croissant" | "chefHat" | "apple" | "carrot"
  | "candy" | "droplets" | "egg" | "milk" | "iceCreamCone" | "flame"
  | "cigarette" | "tent" | "parkingCircle" | "speaker" | "lightbulb"
  | "armchair" | "trash2" | "camera" | "music" | "users" | "handHelping"
  | "shoppingBasket" | "package" | "sparkles";

export type ItemIconTone = "amber" | "emerald" | "sky" | "rose" | "violet" | "stone";

export interface ItemIconPick {
  key: ItemIconKey;
  tone: ItemIconTone;
}

/** Kata kunci -> ikon. Urutan penting: yang lebih spesifik dicek lebih dulu. */
const RULES: Array<{ words: string[]; key: ItemIconKey; tone: ItemIconTone }> = [
  { words: ["gas", "lpg", "tabung"], key: "flame", tone: "amber" },
  { words: ["rokok", "cigarette", "esse", "samsu"], key: "cigarette", tone: "stone" },
  { words: ["beras", "rice", "nasi"], key: "wheat", tone: "amber" },
  { words: ["kopi", "coffee"], key: "coffee", tone: "amber" },
  { words: ["air mineral", "air", "mineral", "aqua", "water"], key: "glassWater", tone: "sky" },
  { words: ["gelas", "cup"], key: "cupSoda", tone: "sky" },
  { words: ["sendok", "spoon", "garpu", "fork"], key: "utensils", tone: "stone" },
  { words: ["mangkok", "mangkuk", "bowl", "styrofoam", "piring", "plate"], key: "soup", tone: "amber" },
  { words: ["daging", "ayam", "chicken", "beef", "sapi", "kambing", "meat", "ikan", "fish"], key: "drumstick", tone: "rose" },
  { words: ["roti", "bread", "croissant"], key: "croissant", tone: "amber" },
  { words: ["kerupuk", "cracker", "snack", "cemilan", "kue", "cake"], key: "cookie", tone: "amber" },
  { words: ["bumbu", "spice", "rempah", "dapur", "masak"], key: "chefHat", tone: "amber" },
  { words: ["buah", "fruit", "apple", "jeruk", "pisang", "anggur", "mangga", "semangka"], key: "apple", tone: "rose" },
  { words: ["sayur", "vegetable", "kangkung", "bayam", "wortel"], key: "carrot", tone: "emerald" },
  { words: ["gula", "sugar"], key: "candy", tone: "amber" },
  { words: ["mie", "mi ", "noodle"], key: "soup", tone: "amber" },
  { words: ["minyak", "oil"], key: "droplets", tone: "amber" },
  { words: ["telur", "egg"], key: "egg", tone: "amber" },
  { words: ["susu", "milk"], key: "milk", tone: "sky" },
  { words: ["es ", "ice"], key: "iceCreamCone", tone: "sky" },
  { words: ["tenda", "tent", "panggung", "stage", "terop"], key: "tent", tone: "emerald" },
  { words: ["parkir", "parking"], key: "parkingCircle", tone: "sky" },
  { words: ["sound", "speaker", "mic", "toa", "audio"], key: "speaker", tone: "violet" },
  { words: ["listrik", "lampu", "light", "genset", "elektrik"], key: "lightbulb", tone: "amber" },
  { words: ["kursi", "chair", "bangku"], key: "armchair", tone: "emerald" },
  { words: ["sampah", "trash", "kebersihan", "bersih"], key: "trash2", tone: "emerald" },
  { words: ["dokumentasi", "foto", "camera", "video"], key: "camera", tone: "violet" },
  { words: ["musik", "music", "hadroh", "banjari"], key: "music", tone: "violet" },
  { words: ["team", "tim", "tenaga", "panitia", "juru", "petugas", "relawan"], key: "users", tone: "violet" },
];

const FALLBACK: Record<ItemCategory, ItemIconPick> = {
  sembako: { key: "shoppingBasket", tone: "amber" },
  barang: { key: "package", tone: "emerald" },
  tenaga: { key: "handHelping", tone: "violet" },
  lainnya: { key: "sparkles", tone: "stone" },
};

/** Pilih ikon yang mewakili nama kebutuhan; fallback ke kategori. */
export function itemIconKey(name: string, category: ItemCategory, _kind?: ItemKind): ItemIconPick {
  const n = (name || "").toLowerCase();
  for (const rule of RULES) {
    if (rule.words.some((w) => n.includes(w))) return { key: rule.key, tone: rule.tone };
  }
  return FALLBACK[category] ?? FALLBACK.lainnya;
}
