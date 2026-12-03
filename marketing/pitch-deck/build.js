const pptxgen = require("pptxgenjs");
const path = require("path");
const { applyTheme } = require("C:/Users/saavi/.claude/skills/synced/5bc9fe8a-88ba-44a8-b5e3-c16db1cc6baa_df8c7768-d292-45ed-9750-5b72f78b2453/pptx/scripts/apply_theme.js");

const BRAND = "C:/Users/saavi/Desktop/Vaishora/public/brand/";
const OUT = process.argv[2] || "VAISHORA_Investor_Deck.pptx";

const THEME = {
  name: "Vaishora",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "2E1228", lt1: "FFFFFF", dk2: "4B1D3F", lt2: "FFFAF8",
    accent1: "A8577B", accent2: "D4AF7C", accent3: "D484A6", accent4: "5B1F0F",
    accent5: "F8E8EC", accent6: "2F6B4F", hlink: "A8577B", folHlink: "4B1D3F",
  },
};
const HEX = THEME.colors;
const MUTED = "7A6274";
const BORDER = "EAD7DF";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "VAISHORA Investor Presentation";
pres.author = "VAISHORA";
pres.company = "VAISHORA";
const C = pres.SchemeColor;
const W = 13.333, M = 0.6;

// ---------- Layouts ----------
const footer = (dark) => [
  { text: { text: "VAISHORA  ·  Investor presentation  ·  Confidential  ·  Illustrative figures, pending pilot validation",
      options: { x: M, y: 7.0, w: 10, h: 0.3, fontSize: 9, color: dark ? C.accent3 : MUTED, margin: 0 } } },
];
pres.defineSlideMaster({
  title: "COVER", background: { color: C.text2 },
  objects: [],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: C.background1 },
  margin: [0.5, 0.6, 0.6, 0.6],
  objects: [
    ...footer(false),
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.42, w: 9, h: 0.3, fontSize: 11, bold: true, color: C.accent1, charSpacing: 3, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.72, w: W - 2 * M, h: 0.75, fontSize: 32, bold: true, color: C.text2, fontFace: "Cambria", margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 6.98, w: 0.55, h: 0.3, fontSize: 9, color: MUTED, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK", background: { color: C.text2 },
  margin: [0.5, 0.6, 0.6, 0.6],
  objects: [
    ...footer(true),
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.42, w: 9, h: 0.3, fontSize: 11, bold: true, color: C.accent2, charSpacing: 3, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.72, w: W - 2 * M, h: 0.75, fontSize: 32, bold: true, color: C.background1, fontFace: "Cambria", margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 6.98, w: 0.55, h: 0.3, fontSize: 9, color: C.accent3, align: "right" },
});

// ---------- Helpers ----------
function slideOf(master, section, kicker, title, notes) {
  const s = pres.addSlide({ masterName: master, sectionTitle: section });
  if (kicker) s.addText(kicker.toUpperCase(), { placeholder: "kicker" });
  if (title) s.addText(title, { placeholder: "title" });
  if (notes) s.addNotes(notes);
  return s;
}
function card(s, x, y, w, h, fill = C.accent5, name = "card") {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 }, rectRadius: 0.12, objectName: name });
}
function circleNum(s, x, y, d, label, fill = C.accent2, color = C.text2, size = 14) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: "num-" + label });
  s.addText(String(label), { x, y, w: d, h: d, align: "center", valign: "middle", fontSize: size, bold: true, color, margin: 0, isTextBox: true });
}
function txt(s, text, o) { s.addText(text, Object.assign({ isTextBox: true, margin: 0, valign: "top", fontSize: 14, color: C.text1 }, o)); }
function bullets(items, o = {}) {
  return items.map((t, i) => ({ text: t, options: Object.assign({ bullet: { indent: 14 }, breakLine: i < items.length - 1, paraSpaceAfter: 4 }, o) }));
}
function source(s, t, dark) { txt(s, t, { x: M, y: 6.62, w: W - 2 * M, h: 0.3, fontSize: 10, italic: true, color: dark ? C.accent3 : MUTED }); }
const chartText = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", titleFontFace: "+mn-lt", legendFontFace: "+mn-lt" };
function tableRows(header, rows, opts = {}) {
  const hdr = header.map((h) => ({ text: h, options: { bold: true, color: C.background1, fill: { color: C.text2 }, fontSize: opts.hSize || 13 } }));
  const body = rows.map((r, ri) => r.map((c, ci) => {
    const base = { fontSize: opts.size || 13, color: C.text1, fill: { color: ri % 2 ? C.background1 : C.background2 } };
    if (opts.firstBold && ci === 0) base.bold = true;
    if (opts.hiCol !== undefined && ci === opts.hiCol) { base.fill = { color: C.accent5 }; base.bold = true; base.color = C.text2; }
    if (typeof c === "object") return { text: c.text, options: Object.assign(base, c.options) };
    return { text: c, options: base };
  }));
  return [hdr, ...body];
}
const tblBorder = () => ({ type: "solid", pt: 0.75, color: BORDER });

// =====================================================================
// SECTION A — THE OPPORTUNITY
// =====================================================================
pres.addSection({ title: "Opportunity" });

// 1. Cover
{
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "Opportunity" });
  s.addImage({ path: BRAND + "emblem.png", x: (W - 1.9) / 2, y: 1.15, w: 1.9, h: 1.9 * 128 / 174, altText: "VAISHORA emblem" });
  s.addImage({ path: BRAND + "wordmark.png", x: (W - 6.4) / 2, y: 2.75, w: 6.4, h: 6.4 * 54 / 492, altText: "VAISHORA wordmark" });
  txt(s, "The Art of Mehndi. Reimagined.", { x: 1.5, y: 3.7, w: W - 3, h: 0.6, align: "center", fontSize: 26, fontFace: "Cambria", italic: true, color: C.accent2 });
  txt(s, "A premium digital marketplace connecting customers with professional mehndi artists, designs and bookable experiences.",
    { x: 2.4, y: 4.45, w: W - 4.8, h: 0.8, align: "center", fontSize: 16, color: C.background1 });
  txt(s, "Investor presentation  ·  Hyderabad launch  ·  India expansion vision  ·  December 2026",
    { x: 1.5, y: 6.4, w: W - 3, h: 0.4, align: "center", fontSize: 12, color: C.accent3, charSpacing: 1 });
  s.addNotes("Open with the one-liner: VAISHORA is a mehndi-first booking marketplace. We are starting in Hyderabad, proving the economics in one city, then replicating city by city. All numbers in this deck are labelled: published context, management estimates, or illustrative scenarios pending our pilot.");
}

// 2. Vision
{
  const s = slideOf("DARK", "Opportunity", "The vision", "India's trusted digital destination for mehndi",
    "We are not building an everything-beauty app on day one. We start with one category where discovery is broken and visual trust matters, mehndi, and earn the right to expand.");
  const items = [
    ["For customers", "One place to discover designs, compare artists and book with confidence."],
    ["For artists", "A business-growth platform: visibility, bookings, payments and reviews."],
    ["For the category", "A technology-enabled marketplace for personalised mehndi experiences, including 3D design preview."],
    ["Long term", "Bridal beauty and occasion-based services, once the mehndi marketplace is proven."],
  ];
  items.forEach(([h, b], i) => {
    const x = M + i * 3.07, y = 2.1, w = 2.77, h2 = 3.9;
    card(s, x, y, w, h2, C.text1, "vision-card-" + i);
    circleNum(s, x + 0.3, y + 0.35, 0.6, i + 1);
    txt(s, h, { x: x + 0.3, y: y + 1.2, w: w - 0.6, h: 0.5, fontSize: 20, bold: true, fontFace: "Cambria", color: C.accent2 });
    txt(s, b, { x: x + 0.3, y: y + 1.8, w: w - 0.6, h: 1.9, fontSize: 15, color: C.background1 });
  });
}

// 3. Problem
{
  const s = slideOf("CONTENT", "Opportunity", "The problem", "Mehndi discovery is fragmented on both sides",
    "Back this slide with real interviews: target 50 customers and 30 artists in Hyderabad. Quote two or three of them verbatim here once collected.");
  const cols = [
    ["Customers", ["Hard to discover quality artists", "No central design catalogue", "Unclear prices and availability", "Difficult to compare artists", "Uncertain how the final design will look"]],
    ["Mehndi artists", ["Limited online visibility", "Dependence on referrals and social media", "Manual enquiries and scheduling over WhatsApp", "Inconsistent customer acquisition", "Hard to build a professional brand"]],
  ];
  cols.forEach(([h, list], i) => {
    const x = M + i * 6.17, w = 5.87;
    card(s, x, 1.85, w, 4.55, i ? C.background2 : C.accent5, "problem-" + i);
    txt(s, h, { x: x + 0.4, y: 2.1, w: w - 0.8, h: 0.5, fontSize: 22, bold: true, fontFace: "Cambria", color: C.text2 });
    list.forEach((t, j) => {
      circleNum(s, x + 0.4, 2.85 + j * 0.68, 0.42, j + 1, i ? C.accent1 : C.text2, C.background1, 12);
      txt(s, t, { x: x + 1.0, y: 2.85 + j * 0.68, w: w - 1.4, h: 0.42, fontSize: 16, valign: "middle" });
    });
  });
  source(s, "Evidence to add before the meeting: verbatim quotes from customer and artist interviews.");
}

// 4. Solution
{
  const s = slideOf("CONTENT", "Opportunity", "The solution", "VAISHORA turns discovery into a completed booking",
    "Walk the customer journey left to right, then the artist journey. The point: we own the whole loop from discovery to review, not just a listing.");
  txt(s, "Customer journey", { x: M, y: 1.75, w: 6, h: 0.4, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent1 });
  const steps = ["Discover designs", "Explore artists", "Preview on 3D hand", "Compare price & slots", "Pick artist & time", "Book & pay online", "Get confirmation", "Review the artist"];
  const sw = (W - 2 * M - 7 * 0.15) / 8;
  steps.forEach((t, i) => {
    const x = M + i * (sw + 0.15);
    card(s, x, 2.25, sw, 1.65, C.accent5, "cj-" + i);
    circleNum(s, x + (sw - 0.5) / 2, 2.4, 0.5, i + 1, C.text2, C.background1, 13);
    txt(s, t, { x: x + 0.1, y: 3.0, w: sw - 0.2, h: 0.8, fontSize: 14, align: "center", bold: true, color: C.text2 });
  });
  txt(s, "Artist journey", { x: M, y: 4.25, w: 6, h: 0.4, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent1 });
  const a = ["Register", "Build portfolio", "Set pricing", "Publish availability", "Manage bookings", "Track earnings", "Earn reviews"];
  const aw = (W - 2 * M - 6 * 0.15) / 7;
  a.forEach((t, i) => {
    const x = M + i * (aw + 0.15);
    card(s, x, 4.75, aw, 1.15, C.background2, "aj-" + i);
    txt(s, t, { x: x + 0.1, y: 4.75, w: aw - 0.2, h: 1.15, fontSize: 15, align: "center", valign: "middle", bold: true, color: C.text2 });
  });
  source(s, "The marketplace's value is trusted artist supply + customer demand + completed bookings. 3D preview is a differentiator, not the thesis.");
}

// 5. Product demo
{
  const s = slideOf("DARK", "Opportunity", "Product demonstration", "Built and working today: live demo flow",
    "Switch to the live site here. Demo order: homepage, design discovery, 3D preview, artist profile, price and slot selection, checkout, artist dashboard. Keep it under 3 minutes.");
  const tiles = [
    ["Homepage", "Luxury brand identity with streamed HLS hero video"],
    ["Design discovery", "Catalogue with single-row filters and dynamic categories"],
    ["3D hand preview", "See a design on a 3D hand before booking"],
    ["Artist profiles", "Portfolio, pricing, availability and reviews"],
    ["Booking & checkout", "Price and slot selection, online payment, confirmation"],
    ["Artist & admin tools", "Dashboard, booking management, preview controls"],
  ];
  tiles.forEach(([h, b], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = M + col * 4.1, y = 1.95 + row * 2.3, w = 3.8, h2 = 2.0;
    card(s, x, y, w, h2, C.text1, "demo-" + i);
    circleNum(s, x + 0.3, y + 0.3, 0.5, i + 1, C.accent2, C.text2, 13);
    txt(s, h, { x: x + 1.0, y: y + 0.3, w: w - 1.2, h: 0.5, fontSize: 19, bold: true, fontFace: "Cambria", color: C.accent2, valign: "middle" });
    txt(s, b, { x: x + 0.3, y: y + 1.0, w: w - 0.6, h: 0.85, fontSize: 15, color: C.background1 });
  });
}

// =====================================================================
// SECTION B — MARKET
// =====================================================================
pres.addSection({ title: "Market" });

// 6. TAM SAM SOM
{
  const s = slideOf("CONTENT", "Market", "Market opportunity", "A bottom-up mehndi market, not the wedding economy",
    "Investors will challenge any claim that the wedding economy is our market. We size mehndi bottom-up: bookings x average booking value. TAM shown is wedding mehndi only and excludes festival, college and event demand, so it is conservative in scope. SAM and SOM are Hyderabad placeholders to validate with interviews and pilot data.");
  const bx = 0.75, by = 1.8, bd = 4.75, cx = bx + bd / 2, bottom = by + bd;
  s.addShape(pres.shapes.OVAL, { x: bx, y: by, w: bd, h: bd, fill: { color: C.accent5 }, line: { color: C.accent5, width: 0 }, objectName: "tam" });
  s.addShape(pres.shapes.OVAL, { x: cx - 1.55, y: bottom - 3.1, w: 3.1, h: 3.1, fill: { color: C.accent3 }, line: { color: C.accent3, width: 0 }, objectName: "sam" });
  s.addShape(pres.shapes.OVAL, { x: cx - 0.8, y: bottom - 1.6, w: 1.6, h: 1.6, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, objectName: "som" });
  txt(s, [{ text: "TAM", options: { bold: true, fontSize: 16, breakLine: true } }, { text: "₹1,215–7,944 Cr", options: { fontSize: 14 } }], { x: cx - 1.4, y: by + 0.35, w: 2.8, h: 0.9, align: "center", color: C.text2 });
  txt(s, [{ text: "SAM", options: { bold: true, fontSize: 16, breakLine: true } }, { text: "₹10 Cr", options: { fontSize: 14 } }], { x: cx - 1.1, y: bottom - 2.8, w: 2.2, h: 0.9, align: "center", color: C.text2 });
  txt(s, [{ text: "SOM", options: { bold: true, fontSize: 14, breakLine: true } }, { text: "₹72 L", options: { fontSize: 13 } }], { x: cx - 0.7, y: bottom - 1.2, w: 1.4, h: 0.8, align: "center", color: C.background1 });

  const rows = [
    ["TAM  ·  India wedding mehndi", "₹1,215 – 7,944 Cr / year", "48.6–66.2 L weddings × 50–80% buy professional mehndi × ₹5,000–15,000 spend"],
    ["SAM  ·  Hyderabad, all segments", "₹10 Cr / year", "50,000 addressable bookings × ₹2,000 average booking value (placeholder)"],
    ["SOM  ·  VAISHORA Year 1", "₹72 L GMV", "4,000 bookings × ₹1,800 ≈ 7% of Hyderabad SAM"],
  ];
  rows.forEach(([l, v, f], i) => {
    const x = 6.1, y = 1.8 + i * 1.62, w = W - M - 6.1;
    card(s, x, y, w, 1.42, i === 2 ? C.accent5 : C.background2, "tsr-" + i);
    txt(s, l, { x: x + 0.3, y: y + 0.15, w: w - 0.6, h: 0.3, fontSize: 13, bold: true, color: C.accent1 });
    txt(s, v, { x: x + 0.3, y: y + 0.45, w: w - 0.6, h: 0.45, fontSize: 22, bold: true, fontFace: "Cambria", color: C.text2 });
    txt(s, f, { x: x + 0.3, y: y + 0.92, w: w - 0.6, h: 0.42, fontSize: 12, color: MUTED });
  });
  source(s, "Management estimate, not a published market size. Wedding counts: SEBI-hosted Indian wedding market report (FY2024). SAM/SOM are placeholders pending Hyderabad field research.");
}

// 7. Market context, penetration, why now
{
  const s = slideOf("CONTENT", "Market", "Context, penetration and why now", "Huge adjacent demand, barely digitised",
    "These are adjacent benchmarks, not mehndi-specific penetration. No reliable figure exists for online mehndi bookings; our pilot will measure it. The story: demand is large and recurring, discovery has already moved to Instagram and WhatsApp, but the transaction is still offline.");
  const stats = [
    ["48.6–66.2 L", "weddings a year in India (FY2024)"],
    ["₹8–16 L Cr", "total Indian wedding spend (FY2024)"],
    ["~3.2%", "online home-services penetration, top 8 cities (FY2025)"],
    ["~20%", "online share of beauty and personal care commerce (FY2025)"],
  ];
  const sw = (W - 2 * M - 3 * 0.3) / 4;
  stats.forEach(([n, l], i) => {
    const x = M + i * (sw + 0.3);
    card(s, x, 1.8, sw, 1.85, i < 2 ? C.accent5 : C.background2, "stat-" + i);
    txt(s, n, { x: x + 0.25, y: 1.95, w: sw - 0.5, h: 0.75, fontSize: 26, bold: true, fontFace: "Cambria", color: C.text2, valign: "middle" });
    txt(s, l, { x: x + 0.25, y: 2.75, w: sw - 0.5, h: 0.8, fontSize: 13, color: MUTED });
  });
  txt(s, "Why now", { x: M, y: 3.95, w: 5, h: 0.4, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent1 });
  txt(s, bullets([
    "Customers already discover services digitally; Instagram made visual portfolios the norm",
    "Consumers expect transparent pricing and instant booking",
    "Independent artists lack digital distribution and booking tools",
  ]), { x: M, y: 4.4, w: 5.9, h: 2.1, fontSize: 15 });
  txt(s, "The gap we fill", { x: 6.9, y: 3.95, w: 5, h: 0.4, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent1 });
  txt(s, bullets([
    "Discovery happens online, but the booking still closes on WhatsApp or in cash",
    "Wedding and festival seasons create recurring demand every year",
    "We own the full loop: discovery, booking, payment, service and review",
  ]), { x: 6.9, y: 4.4, w: 5.85, h: 2.1, fontSize: 15 });
  source(s, "Sources: SEBI-hosted wedding market report; Business Standard (home services); Nykaa (BPC online share). Adjacent benchmarks, not mehndi penetration.");
}

// 8. Customers
{
  const s = slideOf("CONTENT", "Market", "Target customers", "Six segments mix high value and high frequency",
    "Brides give us high-value bookings; students and young women give frequency; families and planners give group and B2B volume. We need both value and repeat behaviour. The funnel numbers are illustrative targets to replace with campaign data.");
  const rows = tableRows(["Segment", "What they need", "Revenue opportunity"], [
    ["College students", "Affordable, trendy designs", "Individual bookings"],
    ["Young women", "Festivals and celebrations", "Repeat bookings"],
    ["Brides", "Bridal, premium mehndi", "High-value bookings"],
    ["Wedding families", "Many family members", "Group bookings"],
    ["Planners & organisers", "Bulk artist supply", "Repeat B2B contracts"],
    ["Mehndi artists", "Leads and visibility", "Commission, subscriptions"],
  ], { firstBold: true, size: 13 });
  s.addTable(rows, { x: M, y: 1.8, w: 7.3, colW: [2.2, 2.6, 2.5], border: tblBorder(), rowH: 0.5, valign: "middle", margin: 0.08 });
  txt(s, "City acquisition funnel (illustrative)", { x: 8.3, y: 1.8, w: 4.4, h: 0.4, fontSize: 15, bold: true, color: C.accent1 });
  const f = [["100,000", "relevant audience reached"], ["20,000", "engaged visitors"], ["5,000", "booking-intent users"], ["1,000", "paying customers"]];
  const fills = [C.accent5, C.accent3, C.accent1, C.text2];
  f.forEach(([n, l], i) => {
    const w = 4.4 - i * 0.7, x = 8.3 + (4.4 - w) / 2, y = 2.35 + i * 1.02;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.88, fill: { color: fills[i] }, line: { color: fills[i], width: 0 }, rectRadius: 0.1, objectName: "funnel-" + i });
    txt(s, [{ text: n, options: { bold: true, fontSize: 18, breakLine: true } }, { text: l, options: { fontSize: 12 } }],
      { x, y, w, h: 0.88, align: "center", valign: "middle", color: i < 2 ? C.text2 : C.background1 });
  });
}

// 9. Artist ecosystem
{
  const s = slideOf("CONTENT", "Market", "Artist ecosystem", "Supply grows city by city, measured in active artists",
    "We do not count registrations. An active artist has completed at least one paid booking in the period. No reliable national census of mehndi artists exists, so we plan supply bottom-up per city.");
  s.addChart(pres.charts.BAR, [{ name: "Active artists", labels: ["Hyderabad pilot", "Hyderabad scale", "3 cities", "5 cities", "10 cities"], values: [50, 200, 600, 1200, 3000] }], Object.assign({
    x: M, y: 1.75, w: 7.1, h: 4.75, barDir: "col", chartColors: [HEX.accent1],
    showTitle: true, title: "Active artist targets by expansion stage", titleFontSize: 14, titleColor: HEX.dk2,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelColor: HEX.dk1, dataLabelFormatCode: "#,##0",
    catAxisLabelColor: MUTED, valAxisLabelColor: MUTED, catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, valAxisLabelFormatCode: "#,##0",
    valGridLine: { color: BORDER, size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 60,
  }, chartText));
  card(s, 8.1, 1.8, W - M - 8.1, 1.3, C.text2, "def-card");
  txt(s, [{ text: "Active artist = ", options: { bold: true, color: C.accent2 } }, { text: "completed at least one paid booking in the period. 3,000 inactive registrations is not a 3,000-artist marketplace.", options: { color: C.background1 } }],
    { x: 8.35, y: 1.95, w: W - M - 8.6, h: 1.05, fontSize: 13, valign: "middle" });
  txt(s, "How we build supply", { x: 8.1, y: 3.35, w: 4.6, h: 0.4, fontSize: 17, bold: true, fontFace: "Cambria", color: C.accent1 });
  txt(s, bullets([
    "City-specific Instagram and directory sourcing",
    "Partnerships with mehndi training institutes",
    "Artist referral incentives",
    "Free onboarding and portfolio creation",
    "Priority placement for early artists",
    "Planner and event-organiser relationships",
  ]), { x: 8.1, y: 3.8, w: W - M - 8.1, h: 2.7, fontSize: 14 });
  source(s, "Management targets, not existing artist counts.");
}

// 10. Competition
{
  const s = slideOf("CONTENT", "Market", "Competitive landscape", "Specialised, bookable and visual where others are not",
    "Our competitors today are mostly Instagram, WhatsApp, referrals, wedding directories and general beauty apps. Before the meeting, audit each named competitor's current product so no claim here can be disproved in the room.");
  const rows = tableRows(["Capability", "Instagram / WhatsApp / referrals", "Wedding directories & beauty apps", "VAISHORA"], [
    ["Artist portfolios", "Inconsistent", "Varies", "Standardised, verified"],
    ["Design catalogue", "Scattered", "Limited", "Dedicated, searchable"],
    ["3D design preview", "Rare", "Not core", "Differentiator"],
    ["Artist availability", "Manual", "Varies", "Bookable slots"],
    ["Online booking & payment", "Manual", "On some", "Core"],
    ["Mehndi specialisation", "Yes", "Usually broad", "Yes"],
  ], { firstBold: true, hiCol: 3, size: 14 });
  s.addTable(rows, { x: M, y: 1.8, w: W - 2 * M, colW: [2.9, 3.1, 3.2, 2.933], border: tblBorder(), rowH: 0.58, valign: "middle", margin: 0.1 });
  source(s, "Based on category-level review; audit each named competitor's current product before presenting.");
}

// 11. Moat
{
  const s = slideOf("CONTENT", "Market", "Defensibility", "The moat is network, data and trust, not a feature",
    "Say this out loud: a 3D hand preview can be copied. What cannot be copied quickly is dense local artist supply, verified booking history, real pricing data and reviews.");
  const items = [
    ["Verified artists", "Profiles with real service history"],
    ["Booking & pricing data", "Real transaction prices by segment and city"],
    ["Reviews & repeats", "Trust signals that compound over time"],
    ["Design catalogue", "Searchable, tagged, linked to artists"],
    ["Local supply density", "Artist relationships, city by city"],
    ["3D preview assets", "Technology plus a growing design library"],
  ];
  items.forEach(([h, b], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = M + col * 2.85, y = 1.8 + row * 2.05, w = 2.6, h2 = 1.8;
    card(s, x, y, w, h2, C.accent5, "moat-" + i);
    circleNum(s, x + 0.25, y + 0.25, 0.45, i + 1, C.text2, C.background1, 12);
    txt(s, h, { x: x + 0.25, y: y + 0.8, w: w - 0.5, h: 0.4, fontSize: 15, bold: true, color: C.text2 });
    txt(s, b, { x: x + 0.25, y: y + 1.2, w: w - 0.5, h: 0.55, fontSize: 12, color: MUTED });
  });
  card(s, 9.3, 1.8, W - M - 9.3, 3.85, C.text2, "moat-callout");
  txt(s, "Flywheel", { x: 9.6, y: 2.05, w: 3.0, h: 0.45, fontSize: 20, bold: true, fontFace: "Cambria", color: C.accent2 });
  txt(s, "More verified artists → better choice and prices → more bookings → more reviews and data → better ranking and trust → more artists join.",
    { x: 9.6, y: 2.6, w: W - M - 9.9, h: 2.9, fontSize: 15, color: C.background1 });
  source(s, "Reliable booking, payment and fulfilment operations are part of the moat: trust is earned per booking.");
}

// =====================================================================
// SECTION C — BUSINESS MODEL & GROWTH
// =====================================================================
pres.addSection({ title: "Business & growth" });

// 12. Revenue model
{
  const s = slideOf("CONTENT", "Business & growth", "Revenue model", "Commission first, then layered revenue streams",
    "We start with booking commission only. Charging artists a big subscription before we reliably deliver paying customers would slow supply growth. Other streams switch on once artists see consistent bookings.");
  const streams = [
    ["Booking commission", "15% of completed bookings", "Launch"],
    ["Group bookings", "Commission on multi-person bookings", "Launch"],
    ["Bridal packages", "Premium service bundles", "Year 1–2"],
    ["Featured listings", "Paid visibility and promotion", "Year 1–2"],
    ["Artist subscriptions", "Monthly premium artist plans", "Year 2+"],
    ["Event partnerships", "Commission or contract fee", "Year 2+"],
    ["Artist services", "Training, tools and add-ons", "Later"],
  ];
  streams.forEach(([h, b, tag], i) => {
    const row = Math.floor(i / 4), col = i % 4;
    const x = M + col * 3.08, y = 1.8 + row * 2.1, w = 2.8, h2 = 1.85;
    const live = tag === "Launch";
    card(s, x, y, w, h2, live ? C.text2 : C.accent5, "stream-" + i);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.25, y: y + 0.25, w: 1.05, h: 0.32, fill: { color: live ? C.accent2 : C.background1 }, line: { color: live ? C.accent2 : C.background1, width: 0 }, rectRadius: 0.08, objectName: "tag-" + i });
    txt(s, tag, { x: x + 0.25, y: y + 0.25, w: 1.05, h: 0.32, fontSize: 11, bold: true, align: "center", valign: "middle", color: C.text2 });
    txt(s, h, { x: x + 0.25, y: y + 0.72, w: w - 0.5, h: 0.4, fontSize: 16, bold: true, color: live ? C.background1 : C.text2 });
    txt(s, b, { x: x + 0.25, y: y + 1.12, w: w - 0.5, h: 0.6, fontSize: 13, color: live ? C.accent5 : MUTED });
  });
  const x = M + 3 * 3.08, y = 1.8 + 2.1;
  card(s, x, y, 2.8, 1.85, C.background2, "take-rate");
  txt(s, [{ text: "15%", options: { fontSize: 36, bold: true, fontFace: "Cambria", color: C.accent1, breakLine: true } }, { text: "initial take-rate hypothesis; test 10–15% willingness in pilot", options: { fontSize: 12, color: MUTED } }],
    { x: x + 0.25, y: y + 0.2, w: 2.3, h: 1.5 });
}

// 13. Go-to-market
{
  const s = slideOf("CONTENT", "Business & growth", "Go-to-market", "Acquire both sides, city by city",
    "Every rupee of marketing must map to customers, bookings and revenue. We will report monthly: spend, new customers, bookings and attributed revenue per channel.");
  const cols = [
    ["Customer acquisition", ["Instagram Reels and short-form video", "College ambassadors", "Influencer collaborations", "Bridal and wedding partnerships", "Referral and loyalty campaigns", "Local SEO for mehndi searches", "Festival campaigns: Karva Chauth, Teej, Eid, Diwali"]],
    ["Artist acquisition", ["Direct artist onboarding", "Local mehndi community partnerships", "Artist referral incentives", "Free initial onboarding", "Professional portfolio creation", "Featured artist campaigns"]],
  ];
  cols.forEach(([h, list], i) => {
    const x = M + i * 4.3, w = 4.0;
    card(s, x, 1.8, w, 4.7, i ? C.background2 : C.accent5, "gtm-" + i);
    txt(s, h, { x: x + 0.35, y: 2.0, w: w - 0.7, h: 0.45, fontSize: 19, bold: true, fontFace: "Cambria", color: C.text2 });
    txt(s, bullets(list), { x: x + 0.35, y: 2.6, w: w - 0.6, h: 3.8, fontSize: 14 });
  });
  card(s, 9.2, 1.8, W - M - 9.2, 4.7, C.text2, "gtm-kpi");
  txt(s, "Reported monthly", { x: 9.5, y: 2.0, w: 3.0, h: 0.45, fontSize: 19, bold: true, fontFace: "Cambria", color: C.accent2 });
  txt(s, bullets(["Spend by channel", "New paying customers", "Bookings generated", "Attributed revenue", "CAC by channel", "Artist activation rate"], { color: C.background1 }),
    { x: 9.5, y: 2.6, w: W - M - 9.8, h: 3.8, fontSize: 15 });
}

// 14. Expansion roadmap
{
  const s = slideOf("CONTENT", "Business & growth", "Expansion roadmap", "36 months to an 8–10 city presence",
    "Expansion is gated: we only enter a new city once Hyderabad hits contribution-margin targets. A larger nationwide network could take 4–5 years or more. This is a planning estimate, not a promise.");
  const phases = [
    ["0–3", "Product & pilot", "30–50 artists, first 100 paid bookings"],
    ["4–6", "Hyderabad validation", "100–150 active artists, college & wedding partners"],
    ["7–12", "Hyderabad scale", "200 artists, 4,000 cumulative bookings"],
    ["13–18", "Cities 2 and 3", "Bengaluru, Chennai; city teams"],
    ["19–24", "Five-city footprint", "Gated on contribution margin"],
    ["25–36", "National phase", "8–10 cities, adjacent services"],
  ];
  const pw = (W - 2 * M) / 6;
  s.addShape(pres.shapes.LINE, { x: M + pw / 2, y: 2.3, w: pw * 5, h: 0, line: { color: C.accent3, width: 2 }, objectName: "timeline" });
  phases.forEach(([m, h, b], i) => {
    const x = M + i * pw;
    circleNum(s, x + pw / 2 - 0.3, 2.0, 0.6, i + 1, i < 3 ? C.text2 : C.accent2, i < 3 ? C.background1 : C.text2, 15);
    txt(s, "Months " + m, { x: x + 0.05, y: 2.75, w: pw - 0.1, h: 0.3, fontSize: 12, bold: true, align: "center", color: C.accent1 });
    txt(s, h, { x: x + 0.05, y: 3.05, w: pw - 0.1, h: 0.4, fontSize: 15, bold: true, align: "center", color: C.text2 });
    txt(s, b, { x: x + 0.1, y: 3.45, w: pw - 0.2, h: 0.8, fontSize: 12, align: "center", color: MUTED });
  });
  txt(s, "Proposed city sequence", { x: M, y: 4.55, w: 5, h: 0.4, fontSize: 17, bold: true, fontFace: "Cambria", color: C.accent1 });
  const cities = [["Hyderabad", "Year 1"], ["Bengaluru", "Year 2"], ["Chennai", "Year 2"], ["Pune", "Year 2"], ["Mumbai", "Year 3"], ["Delhi NCR", "Year 3"], ["Jaipur", "Year 3"], ["Ahmedabad", "Year 3–4"]];
  const cw = (W - 2 * M - 7 * 0.15) / 8;
  cities.forEach(([c, y], i) => {
    const x = M + i * (cw + 0.15);
    const fill = i === 0 ? C.text2 : i < 4 ? C.accent5 : C.background2;
    card(s, x, 5.05, cw, 1.2, fill, "city-" + i);
    txt(s, [{ text: c, options: { bold: true, fontSize: 14, breakLine: true } }, { text: y, options: { fontSize: 12 } }],
      { x, y: 5.05, w: cw, h: 1.2, align: "center", valign: "middle", color: i === 0 ? C.background1 : C.text2 });
  });
  source(s, "Proposed priorities, not committed expansion. Entry criteria: customer density, artist availability, purchasing power, wedding activity.");
}

// 15. Traction & validation
{
  const s = slideOf("CONTENT", "Business & growth", "Traction and validation", "Product built; next, prove the economics",
    "Be explicit about what is done versus what the pilot will prove. Update the right-hand checklist with real numbers before every investor meeting; ticked boxes are the strongest slide in the deck.");
  card(s, M, 1.8, 4.6, 4.7, C.text2, "built");
  txt(s, "Built", { x: M + 0.35, y: 2.0, w: 3.5, h: 0.45, fontSize: 20, bold: true, fontFace: "Cambria", color: C.accent2 });
  txt(s, bullets([
    "Live marketplace website with luxury brand identity",
    "Design catalogue with filters and dynamic categories",
    "3D hand design preview",
    "Artist profiles, location search and booking flow",
    "Admin controls, incl. per-design preview settings",
    "Low-latency HLS video streaming pipeline",
  ], { color: C.background1 }), { x: M + 0.35, y: 2.6, w: 3.95, h: 3.8, fontSize: 14 });
  txt(s, "Pilot proof points (target before raising)", { x: 5.6, y: 1.8, w: 7, h: 0.4, fontSize: 17, bold: true, fontFace: "Cambria", color: C.accent1 });
  const checks = [
    "Interview 50+ Hyderabad customers", "Interview 30+ working mehndi artists",
    "Record real bridal, non-bridal, group pricing", "Map 10+ competing discovery channels",
    "Run a pilot with 20+ artists", "Complete first 100 paid bookings",
    "Measure real customer acquisition cost", "Measure cancellations, refunds, repeats",
    "Test willingness to pay 10–15% commission", "Collect reviews and artist testimonials",
  ];
  checks.forEach((t, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 5.6 + col * 3.6, y = 2.35 + row * 0.82;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: y + 0.05, w: 0.32, h: 0.32, fill: { color: C.background1 }, line: { color: C.accent1, width: 1.5 }, rectRadius: 0.05, objectName: "check-" + i });
    txt(s, t, { x: x + 0.5, y, w: 3.0, h: 0.7, fontSize: 14 });
  });
}

// =====================================================================
// SECTION D — FINANCIALS & INVESTMENT
// =====================================================================
pres.addSection({ title: "Financials & investment" });

// 16. Financial projections
{
  const s = slideOf("CONTENT", "Financials & investment", "Financial projections", "Three-year scenario model: ₹3.4 Cr revenue by Year 3",
    "This is a scenario model, not actual results. GMV is not revenue: of ₹20.7 Cr GMV in Year 3, our commission is ₹3.1 Cr. Year 3 assumes 600 active artists each doing 3 bookings a week for 46 weeks, which is ambitious and must be proven in Hyderabad first. Add operating costs to get EBITDA and burn in the appendix model.");
  const rows = tableRows(["Metric", "Year 1", "Year 2", "Year 3"], [
    ["Active artists", "50", "200", "600"],
    ["Bookings / artist / week", "2", "2.5", "3"],
    ["Operating weeks", "40", "44", "46"],
    ["Total bookings", "4,000", "22,000", "82,800"],
    ["Average booking value", "₹1,800", "₹2,200", "₹2,500"],
    ["GMV", "₹72 L", "₹4.84 Cr", "₹20.70 Cr"],
    ["Commission (15%)", "₹10.8 L", "₹72.6 L", "₹3.11 Cr"],
    ["Other revenue", "₹2 L", "₹10 L", "₹30 L"],
    [{ text: "Total platform revenue", options: { bold: true, fill: { color: C.accent5 } } }, { text: "₹12.8 L", options: { bold: true, fill: { color: C.accent5 } } }, { text: "₹82.6 L", options: { bold: true, fill: { color: C.accent5 } } }, { text: "₹3.41 Cr", options: { bold: true, fill: { color: C.accent5 } } }],
  ], { firstBold: false, size: 13 });
  s.addTable(rows, { x: M, y: 1.75, w: 6.9, colW: [2.7, 1.4, 1.4, 1.4], border: tblBorder(), rowH: 0.45, valign: "middle", margin: 0.08, align: "left" });
  s.addChart(pres.charts.BAR, [{ name: "Platform revenue (₹ lakh)", labels: ["Year 1", "Year 2", "Year 3"], values: [12.8, 82.6, 340.5] }], Object.assign({
    x: 7.9, y: 1.75, w: W - M - 7.9, h: 4.6, barDir: "col", chartColors: [HEX.dk2],
    showTitle: true, title: "Platform revenue, ₹ lakh (not GMV)", titleFontSize: 14, titleColor: HEX.dk2,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelColor: HEX.dk1, dataLabelFormatCode: "#,##0.0",
    catAxisLabelColor: MUTED, valAxisLabelColor: MUTED, catAxisLabelFontSize: 12, valAxisLabelFontSize: 11,
    valGridLine: { color: BORDER, size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 70,
  }, chartText));
  source(s, "Illustrative scenario model, not a forecast from actual bookings. Excludes payment costs, refunds, CAC, payroll and taxes.");
}

// 17. Scenarios & scale
{
  const s = slideOf("CONTENT", "Financials & investment", "Scenarios and scale potential", "Revenue grows with active artists and booking density",
    "Left: Year 3 outcome under three scenarios. Right: annualised run-rate GMV at each network size, assuming 3 bookings per artist per week, 46 weeks, ₹2,000 average booking. If artists only manage 1 booking a week, these numbers fall by two thirds, so booking density is the metric to watch.");
  txt(s, "Year 3 scenarios", { x: M, y: 1.75, w: 5, h: 0.4, fontSize: 17, bold: true, fontFace: "Cambria", color: C.accent1 });
  const sc = [["Conservative", "₹3 Cr", "12%", "₹36 L"], ["Base case", "₹10 Cr", "15%", "₹1.5 Cr"], ["Ambitious", "₹20.7 Cr", "15%", "₹3.1 Cr"]];
  sc.forEach(([n, g, t, r], i) => {
    const y = 2.25 + i * 1.12;
    card(s, M, y, 5.6, 0.95, i === 1 ? C.text2 : C.accent5, "sc-" + i);
    const col = i === 1 ? C.background1 : C.text2;
    txt(s, n, { x: M + 0.3, y, w: 1.8, h: 0.95, fontSize: 15, bold: true, valign: "middle", color: col });
    txt(s, [{ text: g, options: { bold: true, fontSize: 16, breakLine: true } }, { text: "GMV at " + t, options: { fontSize: 11 } }], { x: M + 2.1, y: y + 0.12, w: 1.6, h: 0.75, color: col });
    txt(s, [{ text: r, options: { bold: true, fontSize: 16, breakLine: true } }, { text: "commission revenue", options: { fontSize: 11 } }], { x: M + 3.7, y: y + 0.12, w: 1.8, h: 0.75, color: col });
  });
  txt(s, "Run-rate potential by stage", { x: M, y: 5.7, w: 5.6, h: 0.3, fontSize: 13, bold: true, color: C.accent1 });
  txt(s, "Hyderabad ₹82.8 L  ·  3 cities ₹2.48 Cr  ·  5 cities ₹4.97 Cr  ·  10 cities ₹12.4 Cr revenue at 15%", { x: M, y: 6.0, w: 5.6, h: 0.5, fontSize: 12, color: MUTED });
  s.addChart(pres.charts.BAR, [{ name: "Annual GMV (₹ Cr)", labels: ["Hyderabad (200)", "3 cities (600)", "5 cities (1,200)", "10 cities (3,000)"], values: [5.52, 16.56, 33.12, 82.8] }], Object.assign({
    x: 6.7, y: 1.75, w: W - M - 6.7, h: 4.75, barDir: "col", chartColors: [HEX.accent1],
    showTitle: true, title: "Annualised GMV run-rate, ₹ crore (active artists)", titleFontSize: 14, titleColor: HEX.dk2,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelColor: HEX.dk1, dataLabelFormatCode: "#,##0.0",
    catAxisLabelColor: MUTED, valAxisLabelColor: MUTED, catAxisLabelFontSize: 11, valAxisLabelFontSize: 11,
    valGridLine: { color: BORDER, size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 60,
  }, chartText));
  source(s, "Scenario assumptions, not research findings. Run-rate = 3 bookings/artist/week × 46 weeks × ₹2,000; GMV and commission, not profit.");
}

// 18. Unit economics
{
  const s = slideOf("CONTENT", "Financials & investment", "Unit economics", "₹240 contribution per booking; repeats make it work",
    "Walk through a ₹2,000 booking. The ₹60 variable cost is an assumption covering payment processing, support and refunds. With a ₹150 CAC, a one-time customer leaves ₹90; a three-time customer leaves ₹570. That is why group, festival and repeat bookings matter. We will not show an LTV/CAC ratio until we have real cohorts.");
  const maxW = 6.4, scale = maxW / 2000, x0 = M + 2.2;
  const bars = [
    ["Customer pays (GMV)", 0, 2000, C.accent5, "₹2,000"],
    ["Artist payout (85%)", 0, 1700, C.background2, "₹1,700"],
    ["VAISHORA commission", 1700, 300, C.accent1, "₹300"],
    ["Variable costs", 1700, 60, C.accent3, "−₹60"],
    ["Contribution", 1760, 240, C.text2, "₹240"],
  ];
  bars.forEach(([l, start, v, fill, lab], i) => {
    const y = 1.9 + i * 0.78;
    txt(s, l, { x: M, y, w: 2.1, h: 0.55, fontSize: 13, bold: true, valign: "middle", color: C.text2 });
    s.addShape(pres.shapes.RECTANGLE, { x: x0 + start * scale, y, w: v * scale, h: 0.55, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: "ue-" + i });
    const inside = v >= 1000;
    txt(s, lab, inside ? { x: x0 + start * scale + 0.15, y, w: 1.5, h: 0.55, fontSize: 14, bold: true, valign: "middle", color: C.text2 }
      : { x: x0 + (start + v) * scale + 0.1, y, w: 1.0, h: 0.55, fontSize: 14, bold: true, valign: "middle", color: C.text2 });
  });
  // repeat math
  const cards = [["1 booking", "₹240 − ₹150 CAC", "₹90"], ["3 bookings", "₹720 − ₹150 CAC", "₹570"]];
  cards.forEach(([h, f, r], i) => {
    const x = M + i * 3.35, y = 5.85 - 0.05;
    card(s, x, y, 3.1, 0.75, i ? C.text2 : C.accent5, "rep-" + i);
    const col = i ? C.background1 : C.text2;
    txt(s, h, { x: x + 0.2, y, w: 1.1, h: 0.75, fontSize: 14, bold: true, valign: "middle", color: col });
    txt(s, f, { x: x + 1.25, y, w: 1.15, h: 0.75, fontSize: 11, valign: "middle", color: col });
    txt(s, r, { x: x + 2.3, y, w: 0.7, h: 0.75, fontSize: 18, bold: true, valign: "middle", align: "right", color: i ? C.accent2 : C.accent1 });
  });
  txt(s, "Metrics we will measure", { x: 9.9, y: 1.85, w: 3, h: 0.4, fontSize: 16, bold: true, fontFace: "Cambria", color: C.accent1 });
  txt(s, bullets(["CAC", "Average booking value", "Take rate", "Contribution margin", "Repeat booking rate", "Artist activation", "Cancellation rate", "LTV / CAC from real cohorts"]),
    { x: 9.9, y: 2.3, w: W - M - 9.9, h: 4.2, fontSize: 14 });
  source(s, "Illustrative: ₹60 variable cost and ₹150 CAC are assumptions to replace with pilot data.");
}

// 19. Team
{
  const s = slideOf("CONTENT", "Financials & investment", "Team", "Built by a team that ships product",
    "Replace the bracketed placeholders with real names, backgrounds and proof of execution. Investors back teams: show what you have already built (the live product) and who owns artist supply and operations.");
  const roles = [
    ["[Founder name]", "Founder & CEO", "Vision, fundraising, partnerships. Add background and relevant experience."],
    ["[Name]", "Product & technology", "Built the marketplace, 3D preview and streaming pipeline. Add credentials."],
    ["[Name]", "Operations & artist supply", "Artist onboarding, quality standards, fulfilment. Add experience."],
  ];
  roles.forEach(([n, r, b], i) => {
    const x = M + i * 3.0, w = 2.75;
    card(s, x, 1.8, w, 4.7, C.accent5, "team-" + i);
    s.addShape(pres.shapes.OVAL, { x: x + (w - 1.3) / 2, y: 2.1, w: 1.3, h: 1.3, fill: { color: C.background1 }, line: { color: C.accent3, width: 1.5 }, objectName: "photo-" + i });
    txt(s, "Photo", { x: x + (w - 1.3) / 2, y: 2.1, w: 1.3, h: 1.3, fontSize: 11, align: "center", valign: "middle", color: MUTED });
    txt(s, n, { x: x + 0.2, y: 3.6, w: w - 0.4, h: 0.4, fontSize: 17, bold: true, align: "center", color: C.text2 });
    txt(s, r, { x: x + 0.2, y: 4.0, w: w - 0.4, h: 0.35, fontSize: 13, bold: true, align: "center", color: C.accent1 });
    txt(s, b, { x: x + 0.25, y: 4.5, w: w - 0.5, h: 1.8, fontSize: 13, color: C.text1 });
  });
  card(s, 9.6, 1.8, W - M - 9.6, 4.7, C.text2, "hiring");
  txt(s, "Planned hires (first 12 months)", { x: 9.85, y: 2.0, w: W - M - 10.1, h: 0.75, fontSize: 17, bold: true, fontFace: "Cambria", color: C.accent2 });
  txt(s, bullets(["Artist success lead, Hyderabad", "Performance marketing and social media", "Customer support and booking operations", "Part-time finance and compliance"], { color: C.background1 }),
    { x: 9.85, y: 2.85, w: W - M - 10.1, h: 3.5, fontSize: 14 });
}

// 20. Funding ask
{
  const s = slideOf("DARK", "Financials & investment", "Funding ask", "Raising ₹35 lakh for a 12-month Hyderabad launch",
    "₹35 lakh is a proposed budget derived from the 12-month plan; adjust it to the final hiring plan. Each line has a measurable milestone and we will report against it monthly.");
  s.addChart(pres.charts.DOUGHNUT, [{ name: "Use of funds", labels: ["Product & technology", "Marketing & acquisition", "Team & administration", "Artist onboarding & ops", "Legal, compliance, contingency"], values: [9, 8, 7, 6, 5] }], Object.assign({
    x: M, y: 1.7, w: 5.6, h: 4.85, holeSize: 58, chartColors: [HEX.accent2, HEX.accent3, HEX.accent1, HEX.accent5, "8E6A86"],
    showValue: true, showPercent: false, dataLabelFormatCode: "₹0\" L\"", dataLabelColor: HEX.dk1, dataLabelFontSize: 12,
    showLegend: true, legendPos: "b", legendFontSize: 11, legendColor: HEX.lt1, showTitle: false,
  }, chartText));
  txt(s, [{ text: "₹35 L", options: { fontSize: 30, bold: true, fontFace: "Cambria", color: C.accent2, breakLine: true } }, { text: "12-month runway", options: { fontSize: 12, color: C.background1 } }],
    { x: M + 1.8, y: 2.95, w: 2.0, h: 1.0, align: "center" });
  txt(s, "What the money delivers", { x: 6.7, y: 1.75, w: 6, h: 0.4, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent2 });
  const ms = [
    ["Product", "Booking, payments, artist dashboard, catalogue live"],
    ["3D experience", "Working design-preview MVP in production"],
    ["Artist network", "100–150 onboarded artists"],
    ["Customers", "First 2,000 paying customers"],
    ["Transactions", "4,000 completed bookings"],
    ["Economics", "Validated CAC, take rate, contribution margin"],
  ];
  ms.forEach(([h, b], i) => {
    const y = 2.3 + i * 0.7;
    card(s, 6.7, y, W - M - 6.7, 0.58, C.text1, "ms-" + i);
    txt(s, h, { x: 6.9, y, w: 1.8, h: 0.58, fontSize: 14, bold: true, valign: "middle", color: C.accent2 });
    txt(s, b, { x: 8.75, y, w: W - M - 8.95, h: 0.58, fontSize: 14, valign: "middle", color: C.background1 });
  });
  source(s, "Proposed milestones, not completed achievements. Allocation is illustrative.", true);
}

// 21. Deal & returns
{
  const s = slideOf("CONTENT", "Financials & investment", "Investor outcomes", "How an 11.67% stake could grow in value",
    "Example deal structure only, not an established valuation: we will justify it with traction, product progress and comparable rounds. The return table assumes no dilution, no preferences and a full sale at the stated valuation. We are not promising any multiple.");
  const tiles = [["₹35 L", "investment"], ["₹2.65 Cr", "pre-money (example)"], ["₹3 Cr", "post-money"], ["11.67%", "investor ownership"]];
  const tw = (5.9 - 0.3) / 2;
  tiles.forEach(([n, l], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = M + col * (tw + 0.3), y = 1.8 + row * 1.5;
    card(s, x, y, tw, 1.3, i === 3 ? C.text2 : C.accent5, "deal-" + i);
    txt(s, n, { x: x + 0.25, y: y + 0.15, w: tw - 0.5, h: 0.6, fontSize: 28, bold: true, fontFace: "Cambria", color: i === 3 ? C.accent2 : C.text2 });
    txt(s, l, { x: x + 0.25, y: y + 0.8, w: tw - 0.5, h: 0.35, fontSize: 13, color: i === 3 ? C.background1 : MUTED });
  });
  txt(s, bullets(["Never a guaranteed return or exit", "Real exits involve dilution, preferences, taxes and liquidity limits"]),
    { x: M, y: 4.95, w: 5.9, h: 1.3, fontSize: 14, color: C.text1 });
  const rows = tableRows(["Future exit valuation", "Investor stake value", "Gross multiple"], [
    ["₹3 Cr", "₹35 L", "1.0×"], ["₹6 Cr", "₹70 L", "2.0×"], ["₹15 Cr", "₹1.75 Cr", "5.0×"], ["₹30 Cr", "₹3.5 Cr", "10×"], ["₹60 Cr", "₹7 Cr", "20×"],
  ], { size: 15, firstBold: true });
  s.addTable(rows, { x: 6.9, y: 1.8, w: W - M - 6.9, colW: [2.2, 2.0, 1.633], border: tblBorder(), rowH: 0.62, valign: "middle", margin: 0.12 });
  source(s, "Example structure. Assumes unchanged ownership, no dilution and a sale of the entire equity at the stated valuation.");
}

// 22. Best outcomes & exits
{
  const s = slideOf("CONTENT", "Financials & investment", "Best outcomes and exit pathways", "A credible ladder of outcomes",
    "Present this as a progression, not a fantasy of national domination. Each rung is earned by proving the previous one. An IPO is a distant possibility and is deliberately not on this slide.");
  const outs = [
    ["Hyderabad leader", "Trusted local platform for discovering, comparing and booking mehndi artists"],
    ["Multi-city marketplace", "Major Indian cities with a dense network of verified artists"],
    ["Beauty services platform", "Bridal beauty and occasion services once mehndi is proven"],
    ["Artist commerce ecosystem", "Portfolio, CRM, booking, promotion and growth tools for artists"],
  ];
  outs.forEach(([h, b], i) => {
    const x = M + i * 1.95, y = 4.1 - i * 0.75, w = 1.8, h2 = 6.5 - y;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: h2, fill: { color: [C.accent5, C.accent3, C.accent1, C.text2][i] }, line: { color: C.background1, width: 0 }, rectRadius: 0.1, objectName: "step-" + i });
    const col = i < 2 ? C.text2 : C.background1;
    txt(s, String(i + 1), { x: x + 0.2, y: y + 0.15, w: 1.0, h: 0.5, fontSize: 24, bold: true, fontFace: "Cambria", color: col });
    txt(s, h, { x: x + 0.2, y: y + 0.7, w: w - 0.35, h: 0.75, fontSize: 14, bold: true, color: col });
    txt(s, b, { x: x + 0.2, y: y + 1.5, w: w - 0.35, h: h2 - 1.6, fontSize: 11, color: col });
  });
  card(s, 8.6, 1.8, W - M - 8.6, 4.7, C.background2, "exits");
  txt(s, "Possible exit pathways", { x: 8.85, y: 2.0, w: 3.6, h: 0.45, fontSize: 18, bold: true, fontFace: "Cambria", color: C.accent1 });
  const ex = ["Acquisition by a wedding services or beauty marketplace", "Acquisition by a larger beauty or home-services platform", "Secondary sale in a later funding round", "Long-term growth with distributions from profits"];
  ex.forEach((t, i) => {
    circleNum(s, 8.85, 2.65 + i * 0.92, 0.42, i + 1, C.text2, C.background1, 12);
    txt(s, t, { x: 9.45, y: 2.6 + i * 0.92, w: W - M - 9.7, h: 0.8, fontSize: 14 });
  });
}

// 23. Closing
{
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "Financials & investment" });
  s.addImage({ path: BRAND + "emblem.png", x: (W - 1.5) / 2, y: 0.9, w: 1.5, h: 1.5 * 128 / 174, altText: "VAISHORA emblem" });
  txt(s, "Bringing India's mehndi artists and customers together, beautifully.", { x: 1.5, y: 2.2, w: W - 3, h: 1.2, align: "center", fontSize: 30, fontFace: "Cambria", italic: true, color: C.background1 });
  const pts = [["The opportunity", "A fragmented, visual, occasion-based category with no dedicated booking experience"], ["The business", "Commission marketplace, later monetising artist tools, visibility and adjacent services"], ["The proof", "A Hyderabad pilot showing bookings complete, artists earn and the economics work"]];
  pts.forEach(([h, b], i) => {
    const x = M + 0.3 + i * 4.0, w = 3.7;
    card(s, x, 3.75, w, 1.85, C.text1, "close-" + i);
    txt(s, h, { x: x + 0.3, y: 3.95, w: w - 0.6, h: 0.4, fontSize: 17, bold: true, color: C.accent2 });
    txt(s, b, { x: x + 0.3, y: 4.4, w: w - 0.6, h: 1.1, fontSize: 13, color: C.background1 });
  });
  txt(s, "Our ask: ₹35 lakh to prove the model in Hyderabad  ·  Let's talk", { x: 1.5, y: 6.1, w: W - 3, h: 0.5, align: "center", fontSize: 18, bold: true, color: C.accent2 });
  s.addNotes("Close with the three-part thesis and the ask. Then invite questions. Keep the appendix ready for market assumptions, risks and sources.");
}

// =====================================================================
// APPENDIX
// =====================================================================
pres.addSection({ title: "Appendix" });

// A1 Risks
{
  const s = slideOf("CONTENT", "Appendix", "Appendix A  ·  Risks", "Risks we expect, and how we mitigate them",
    "Raise these before the investor does. Showing the risks with a mitigation plan builds credibility.");
  const rows = tableRows(["Risk", "Mitigation"], [
    ["Seasonal demand", "Festivals, college events and occasion bookings smooth the calendar"],
    ["Artists taking customers off-platform", "Booking protection, loyalty rewards and artist benefits"],
    ["Inconsistent service quality", "Verification, reviews and service standards"],
    ["Customer acquisition gets expensive", "Referrals, local SEO and partnerships"],
    ["Cancellations and no-shows", "Deposits and clear cancellation policies"],
    ["3D preview differs from the real result", "Artist-approved designs and clear preview disclaimers"],
    ["Low repeat frequency", "Group bookings and occasion-based retention"],
  ], { firstBold: true, size: 14 });
  s.addTable(rows, { x: M, y: 1.8, w: W - 2 * M, colW: [4.4, 7.733], border: tblBorder(), rowH: 0.58, valign: "middle", margin: 0.12 });
}

// A2 Assumptions & research gaps
{
  const s = slideOf("CONTENT", "Appendix", "Appendix B  ·  Assumptions and research gaps", "What is published, and what we still must prove",
    "Be transparent about the gaps. Each 'to validate' line has a planned research or pilot method.");
  const rows = tableRows(["Item", "Current position", "How we close it"], [
    ["Indian wedding market", "Published estimates available", "SEBI-hosted report, CAIT"],
    ["Direct mehndi market size", "Not reliably established", "Bottom-up model + artist interviews"],
    ["Digital mehndi booking penetration", "No category figure found", "Hyderabad customer survey"],
    ["Number of mehndi artists", "No verified national count", "City-level sourcing counts"],
    ["Hyderabad addressable customers", "Needs bottom-up estimate", "Survey + local transaction data"],
    ["Commission willingness", "Needs pilot validation", "Test 10–15% with 20+ artists"],
    ["CAC and repeat booking rate", "Needs transaction data", "Pilot cohorts by channel"],
  ], { firstBold: true, size: 14 });
  s.addTable(rows, { x: M, y: 1.8, w: W - 2 * M, colW: [3.9, 3.9, 4.333], border: tblBorder(), rowH: 0.58, valign: "middle", margin: 0.12 });
  source(s, "Do not use the ₹68,214 Cr salon-and-spa estimate as our market size: it covers many services, of which mehndi is a fraction.");
}

// A3 Sources
{
  const s = slideOf("CONTENT", "Appendix", "Appendix C  ·  Sources", "Research sources",
    "Starting points, not a substitute for a dedicated mehndi market study.");
  const src = [
    ["SEBI-hosted Indian wedding market report", "48.6–66.2 L weddings and ₹8–16 L Cr spend (FY2024); uses CAIT, industry interviews and Frost & Sullivan estimates"],
    ["CAIT, wedding season 2025", "46 L weddings and ₹6.5 L Cr wedding-related business in the 2025 season"],
    ["IBEF, Indian salon landscape", "Beauty services growth, digital appointments and social-media discovery"],
    ["Business Standard", "~3.2% online home-services penetration in top 8 cities (FY2025)"],
    ["Nykaa", "~20% online share of India's beauty and personal care market (FY2025)"],
    ["WedMeGood 2025 wedding report (EVENTFAQS coverage)", "Wedding spending and professional-services insights"],
  ];
  src.forEach(([h, b], i) => {
    const y = 1.8 + i * 0.78;
    circleNum(s, M, y + 0.08, 0.45, i + 1, C.accent5, C.text2, 12);
    txt(s, h, { x: M + 0.7, y, w: 4.6, h: 0.65, fontSize: 15, bold: true, valign: "middle", color: C.text2 });
    txt(s, b, { x: 5.9, y, w: W - M - 5.9, h: 0.65, fontSize: 13, valign: "middle", color: C.text1 });
  });
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
