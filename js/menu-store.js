import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
import { ensureDb } from "./firebase.js";

const CAT_COL = "categories";
const PROD_COL = "products";
const OFFER_COL = "offers";

const DEFAULT_SETTINGS = {
  venueName: { en: "Next Level Game Center", ar: "نكست ليفل", ku: "نێکست لێڤڵ" },
  showcaseTitle: { en: "HOT OFFERS", ar: "عروض ساخنة", ku: "ئۆفەری گەرم" },
  phone: "",
  whatsapp: "",
  googleMaps: "",
  locationName: "",
  address: "",
  currency: "IQD",
  defaultLang: "en",
  showOffers: true,
  cartEnabled: true,
  note: "",
  openTime: "16:00",
  closeTime: "02:00",
  openDays: [0, 1, 2, 3, 4, 5, 6],
  social: {
    instagram: "",
    facebook: "",
    tiktok: "",
    youtube: "",
    snapchat: "",
  },
};

function sortBySort(list) {
  return list.slice().sort(function (a, b) {
    return (a.sort || 0) - (b.sort || 0);
  });
}

function triName(src) {
  return {
    en: (src && src.en ? src.en : "").trim(),
    ar: (src && src.ar ? src.ar : "").trim(),
    ku: (src && src.ku ? src.ku : "").trim(),
  };
}

function parseTimeToMinutes(value) {
  const hhmm = normalizeHhmm(value) || "00:00";
  const parts = hhmm.split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1] || 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return ((h % 24) * 60) + (m % 60);
}

/** Normalize many time formats to "HH:MM" (24h). */
export function normalizeHhmm(value) {
  if (value == null) return "";
  const raw = String(value).trim();
  if (!raw) return "";

  const m24 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    let h = Number(m24[1]);
    let m = Number(m24[2]);
    if (Number.isNaN(h) || Number.isNaN(m) || h > 23 || m > 59) return "";
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }

  const m12 = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (m12) return from12Parts(m12[1], m12[2], m12[3]);

  return "";
}

export function to12Parts(hhmm) {
  const norm = normalizeHhmm(hhmm) || "00:00";
  const parts = norm.split(":");
  let h = Number(parts[0]);
  let m = Number(parts[1] || 0);
  if (Number.isNaN(h)) h = 0;
  if (Number.isNaN(m)) m = 0;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return { hour: h, minute: m, ampm: ampm };
}

export function from12Parts(hour, minute, ampm) {
  let h = Number(hour);
  let m = Number(minute);
  if (Number.isNaN(h) || h < 1 || h > 12) h = 12;
  if (Number.isNaN(m) || m < 0 || m > 59) m = 0;
  const ap = String(ampm || "AM").toUpperCase() === "PM" ? "PM" : "AM";
  if (ap === "AM") {
    if (h === 12) h = 0;
  } else if (h !== 12) {
    h += 12;
  }
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

function format12(hhmm) {
  const p = to12Parts(hhmm);
  return p.hour + ":" + String(p.minute).padStart(2, "0") + " " + p.ampm;
}

export function isVenueOpen(settings) {
  const s = settings || DEFAULT_SETTINGS;
  const days = Array.isArray(s.openDays) && s.openDays.length
    ? s.openDays.map(Number)
    : [0, 1, 2, 3, 4, 5, 6];
  const now = new Date();
  const day = now.getDay();
  const mins = now.getHours() * 60 + now.getMinutes();
  const open = parseTimeToMinutes(s.openTime || "16:00");
  const close = parseTimeToMinutes(s.closeTime || "02:00");

  if (close <= open) {
    if (mins < close) {
      const prev = (day + 6) % 7;
      return days.indexOf(prev) !== -1;
    }
    return days.indexOf(day) !== -1 && mins >= open;
  }

  if (days.indexOf(day) === -1) return false;
  return mins >= open && mins < close;
}

export function formatHoursLabel(settings) {
  const parts = formatOpenClose(settings);
  return parts.open + " – " + parts.close;
}

export function formatOpenClose(settings) {
  const open = normalizeHhmm((settings && settings.openTime) || "") || "16:00";
  const close = normalizeHhmm((settings && settings.closeTime) || "") || "02:00";
  return {
    open: format12(open),
    close: format12(close),
    openRaw: open,
    closeRaw: close,
  };
}

export function showcaseLabel(settings, lang) {
  const title = (settings && settings.showcaseTitle) || DEFAULT_SETTINGS.showcaseTitle;
  return (title && (title[lang] || title.en)) || DEFAULT_SETTINGS.showcaseTitle.en;
}

export async function fetchMenu(availableOnly) {
  const db = await ensureDb();
  const [catSnap, prodSnap] = await Promise.all([
    getDocs(collection(db, CAT_COL)),
    getDocs(collection(db, PROD_COL)),
  ]);

  const categories = sortBySort(
    catSnap.docs.map(function (d) {
      return Object.assign({ id: d.id }, d.data());
    })
  );

  let products = prodSnap.docs.map(function (d) {
    return Object.assign({ id: d.id }, d.data());
  });

  if (availableOnly) {
    products = products.filter(function (p) {
      return p.available !== false;
    });
  }

  return { categories: categories, products: products };
}

export async function fetchOffers(activeOnly) {
  const db = await ensureDb();
  const snap = await getDocs(collection(db, OFFER_COL));
  let offers = sortBySort(
    snap.docs.map(function (d) {
      return Object.assign({ id: d.id }, d.data());
    })
  );
  if (activeOnly) {
    offers = offers.filter(function (o) {
      return o.active !== false;
    });
  }
  return offers;
}

export async function fetchSettings() {
  const db = await ensureDb();
  const snap = await getDoc(doc(db, "settings", "general"));
  if (!snap.exists()) return Object.assign({}, DEFAULT_SETTINGS);
  const data = Object.assign({}, DEFAULT_SETTINGS, snap.data());
  data.social = Object.assign({}, DEFAULT_SETTINGS.social, data.social || {});
  data.showcaseTitle = Object.assign({}, DEFAULT_SETTINGS.showcaseTitle, data.showcaseTitle || {});
  data.venueName = Object.assign({}, DEFAULT_SETTINGS.venueName, data.venueName || {});
  if (!data.whatsapp && data.social && data.social.whatsapp) {
    data.whatsapp = data.social.whatsapp;
  }
  if (!Array.isArray(data.openDays) || !data.openDays.length) {
    data.openDays = DEFAULT_SETTINGS.openDays.slice();
  }
  data.openTime = normalizeHhmm(data.openTime) || DEFAULT_SETTINGS.openTime;
  data.closeTime = normalizeHhmm(data.closeTime) || DEFAULT_SETTINGS.closeTime;
  return data;
}

export async function saveSettings(payload) {
  const db = await ensureDb();
  const socialIn = payload.social || {};
  const daysRaw = Array.isArray(payload.openDays) ? payload.openDays : DEFAULT_SETTINGS.openDays;
  const data = {
    venueName: triName(payload.venueName || {}),
    showcaseTitle: triName(payload.showcaseTitle || DEFAULT_SETTINGS.showcaseTitle),
    phone: String(payload.phone || "").trim(),
    whatsapp: String(payload.whatsapp || "").trim(),
    googleMaps: String(payload.googleMaps || "").trim(),
    locationName: String(payload.locationName || "").trim(),
    address: String(payload.address || "").trim(),
    currency: String(payload.currency || "IQD").trim() || "IQD",
    defaultLang: ["en", "ar", "ku"].includes(payload.defaultLang)
      ? payload.defaultLang
      : "en",
    showOffers: payload.showOffers !== false,
    cartEnabled: payload.cartEnabled !== false,
    note: String(payload.note || "").trim(),
    openTime: String(normalizeHhmm(payload.openTime) || "16:00"),
    closeTime: String(normalizeHhmm(payload.closeTime) || "02:00"),
    openDays: daysRaw.map(Number).filter(function (d) {
      return d >= 0 && d <= 6;
    }),
    social: {
      instagram: String(socialIn.instagram || "").trim(),
      facebook: String(socialIn.facebook || "").trim(),
      tiktok: String(socialIn.tiktok || "").trim(),
      youtube: String(socialIn.youtube || "").trim(),
      snapchat: String(socialIn.snapchat || "").trim(),
    },
  };
  if (!data.venueName.en) throw new Error("English name is required");
  if (!data.showcaseTitle.en) data.showcaseTitle.en = DEFAULT_SETTINGS.showcaseTitle.en;
  if (!data.openDays.length) data.openDays = DEFAULT_SETTINGS.openDays.slice();
  await setDoc(doc(db, "settings", "general"), data, { merge: true });
  return data;
}

export async function saveCategory(payload) {
  const db = await ensureDb();
  const id =
    (payload.id && String(payload.id).trim()) ||
    "cat_" + Date.now().toString(36);
  const data = {
    name: triName(payload.name || {}),
    sort: Number(payload.sort || 0),
    img: String(payload.img || "").trim(),
  };
  if (!data.name.en) throw new Error("English name is required");
  await setDoc(doc(db, CAT_COL, id), data, { merge: true });
  return Object.assign({ id: id }, data);
}

export async function deleteCategory(id) {
  const db = await ensureDb();
  await deleteDoc(doc(db, CAT_COL, id));
}

export async function saveProduct(payload) {
  const db = await ensureDb();
  const id =
    (payload.id && String(payload.id).trim()) ||
    "item_" + Date.now().toString(36);
  let badge = payload.badge;
  if (badge === "" || badge === "none" || badge == null) badge = null;

  const data = {
    cat: String(payload.cat || "").trim(),
    popular: !!payload.popular,
    name: triName(payload.name || {}),
    description: triName(payload.description || {}),
    price: Number(payload.price || 0),
    rating: Math.max(1, Math.min(5, Number(payload.rating || 5))),
    badge: badge,
    img: String(payload.img || "").trim(),
    available: payload.available !== false,
  };

  if (!data.name.en) throw new Error("English name is required");
  if (!data.cat) throw new Error("Category is required");
  if (data.price < 0) throw new Error("Invalid price");

  await setDoc(doc(db, PROD_COL, id), data, { merge: true });
  return Object.assign({ id: id }, data);
}

export async function deleteProduct(id) {
  const db = await ensureDb();
  await deleteDoc(doc(db, PROD_COL, id));
}

export async function saveOffer(payload) {
  const db = await ensureDb();
  const id =
    (payload.id && String(payload.id).trim()) ||
    "offer_" + Date.now().toString(36);

  const discountType = ["percent", "fixed", "text"].includes(payload.discountType)
    ? payload.discountType
    : "percent";

  const data = {
    title: triName(payload.title || {}),
    description: triName(payload.description || {}),
    discountType: discountType,
    discountValue: Number(payload.discountValue || 0),
    productId: String(payload.productId || "").trim(),
    img: String(payload.img || "").trim(),
    active: payload.active !== false,
    sort: Number(payload.sort || 0),
    badge: String(payload.badge || "OFFER").trim() || "OFFER",
  };

  if (!data.title.en) {
    data.title.en = data.badge || "Special Offer";
  }

  await setDoc(doc(db, OFFER_COL, id), data, { merge: true });
  return Object.assign({ id: id }, data);
}

export async function deleteOffer(id) {
  const db = await ensureDb();
  await deleteDoc(doc(db, OFFER_COL, id));
}

/** Upload image: PHP on XAMPP, data-URL fallback for Vercel/static hosts. */
export async function uploadImage(file, folder) {
  if (!file) throw new Error("No image selected");
  const ok = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (file.type && !ok.includes(file.type)) {
    throw new Error("Only JPG, PNG, WEBP, GIF allowed");
  }
  if (file.size > 5 * 1024 * 1024) throw new Error("Max file size is 5MB");

  const dir = folder || "products";
  const body = new FormData();
  body.append("image", file);
  body.append("folder", dir);

  try {
    const res = await fetch("api/upload.php", {
      method: "POST",
      body: body,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (res.ok && data && data.url) return data.url;
  } catch (_) {
    /* PHP unavailable (e.g. Vercel) — fall through */
  }

  return fileToDataUrl(file, 1200, 0.78);
}

function fileToDataUrl(file, maxSide, quality) {
  return new Promise(function (resolve, reject) {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = function () {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const max = maxSide || 1200;
        if (w > max || h > max) {
          const scale = max / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const q = typeof quality === "number" ? quality : 0.78;
        const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
        const url = canvas.toDataURL(mime, q);
        URL.revokeObjectURL(objUrl);
        if (!url || url.length < 32) {
          reject(new Error("Could not process image"));
          return;
        }
        /* Firestore doc limit ~1MB — keep a safety margin */
        if (url.length > 900000) {
          const smaller = canvas.toDataURL("image/jpeg", 0.55);
          if (smaller.length > 900000) {
            reject(new Error("Image too large — try a smaller photo"));
            return;
          }
          resolve(smaller);
          return;
        }
        resolve(url);
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(objUrl);
      reject(new Error("Could not read image"));
    };
    img.src = objUrl;
  });
}

/** @deprecated use uploadImage */
export async function uploadProductImage(file) {
  return uploadImage(file, "products");
}

/** One-time import from data/menu.json into Firestore */
export async function seedFromJson(url) {
  const db = await ensureDb();
  const res = await fetch(url || "data/menu.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load menu.json");
  const data = await res.json();
  const cats = data.categories || [];
  const products = data.products || [];

  const batchSize = 400;
  let batch = writeBatch(db);
  let n = 0;

  async function flush() {
    if (n === 0) return;
    await batch.commit();
    batch = writeBatch(db);
    n = 0;
  }

  for (let i = 0; i < cats.length; i++) {
    const c = cats[i];
    batch.set(doc(db, CAT_COL, c.id), {
      name: c.name || { en: c.id, ar: "", ku: "" },
      sort: Number(c.sort || i + 1),
      img: c.img || "",
    });
    n++;
    if (n >= batchSize) await flush();
  }

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    batch.set(doc(db, PROD_COL, p.id), {
      cat: p.cat,
      popular: !!p.popular,
      name: p.name || { en: p.id, ar: "", ku: "" },
      description: p.description || { en: "", ar: "", ku: "" },
      price: Number(p.price || 0),
      rating: Number(p.rating || 5),
      badge: p.badge || null,
      img: p.img || "",
      available: p.available !== false,
    });
    n++;
    if (n >= batchSize) await flush();
  }

  await flush();
  return { categories: cats.length, products: products.length };
}

export { DEFAULT_SETTINGS };
