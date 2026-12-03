/**
 * Evergreen mehendi guides (the site's informational / answer-engine content).
 *
 * Rules for editing (see docs/seo/SEO-PRINCIPLES.md):
 * - Every guide opens with a 40–70 word `answer` that fully answers the title question on its own.
 * - Only general, verifiable craft knowledge or facts about how VAISHORA works. No invented
 *   statistics, prices (prices live on /mehendi-price-hyderabad from the live rate card), awards or reviews.
 * - Bump `updated` only when the content meaningfully changes (it feeds dateModified and the sitemap).
 */

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface Guide {
  slug: string;
  title: string;
  /** <title> without the brand suffix; keep under ~60 characters. */
  metaTitle: string;
  description: string;
  /** Direct answer shown first on the page (featured-snippet / AI-answer sized). */
  answer: string;
  published: string;
  updated: string;
  sections: GuideSection[];
  faqs: { q: string; a: string }[];
  related: { href: string; label: string }[];
}

export const GUIDES: Guide[] = [
  {
    slug: "bridal-mehendi-hyderabad",
    title: "Bridal mehendi in Hyderabad: how to plan, book and prepare",
    metaTitle: "Bridal mehendi in Hyderabad — planning & booking guide",
    description:
      "When to book a bridal mehendi artist in Hyderabad, how long bridal mehendi takes, when to apply it before the wedding, how to prepare your skin and how to get the darkest stain.",
    answer:
      "Book your bridal mehendi artist in Hyderabad as soon as the wedding date is fixed, because wedding-season dates fill first. Apply bridal mehendi one to two days before the wedding so the stain peaks on the day. Full bridal coverage of both arms and feet usually takes several hours, so plan a calm, unhurried slot at home.",
    published: "2026-12-03",
    updated: "2026-12-03",
    sections: [
      {
        heading: "When should I book a bridal mehendi artist?",
        paragraphs: [
          "Book as soon as your wedding and mehendi function dates are confirmed. Experienced bridal artists in Hyderabad take a limited number of brides per day because each bridal application takes hours, so popular wedding dates are taken early.",
          "If several family members also want mehendi on the same day, book them together so the platform can plan enough artist time for everyone.",
        ],
      },
      {
        heading: "How many days before the wedding should bridal mehendi be applied?",
        paragraphs: [
          "One to two days before the wedding is ideal. Natural henna starts orange when the paste comes off and darkens to a deep reddish-brown over the next 24–48 hours, so applying a day or two ahead means the colour is at its richest on the wedding day.",
          "Applying more than three days early risks the stain starting to fade by the wedding, especially on the backs of the hands, which stain lighter than palms.",
        ],
      },
      {
        heading: "How long does bridal mehendi take?",
        paragraphs: [
          "Full bridal mehendi — both hands front and back up to the elbows or beyond, plus feet — is the longest mehendi service. Expect several hours for the application, plus drying time. Intricate figurative designs (such as bride-and-groom portraits or wedding scenes) take longer than lattice or floral fills.",
          "The VAISHORA price list shows the approximate time for each placement, so you can see how long arms, feet and bridal packages take before booking.",
        ],
      },
      {
        heading: "How to prepare your skin for bridal mehendi",
        paragraphs: ["A little preparation makes the stain noticeably darker and more even:"],
        bullets: [
          "Finish waxing, manicure, pedicure and any scrubs before your mehendi day — not after.",
          "Wash hands and feet with plain water before the artist starts, and skip lotions, oils and sunscreen on those areas.",
          "Wear loose, comfortable clothes that won't touch wet paste, and keep a light meal and water within reach.",
          "Plan for someone to help you eat and drink while the paste dries.",
        ],
      },
      {
        heading: "Choosing a bridal design",
        paragraphs: [
          "Bridal designs range from dense Indian traditional patterns with paisleys, peacocks and lattice work to Arabic-inspired flowing florals or a mix of both. Many brides add personal elements such as the couple's initials or a portrait motif.",
          "On VAISHORA you can preview designs on a 3D hand and look at the artist's real photos before you book, so you know how the design sits on the palm, back of the hand and feet.",
        ],
      },
    ],
    faqs: [
      {
        q: "Can I get bridal mehendi at home in Hyderabad?",
        a: "Yes. VAISHORA artists travel to your home or wedding venue in the Hyderabad areas they serve, so the bride can sit comfortably for the long application.",
      },
      {
        q: "Should I do a mehendi trial before the wedding?",
        a: "A small patch or trial a few weeks before the wedding is a good idea if you have sensitive skin or have never used henna, and it lets you check the stain colour on your skin.",
      },
      {
        q: "Why is my mehendi lighter on the back of my hand?",
        a: "Palms and soles have thicker skin and stain darkest; the backs of hands, wrists and arms naturally stain lighter. That is normal and not a sign of poor henna.",
      },
    ],
    related: [
      { href: "/designs/category/bridal", label: "Bridal mehendi designs" },
      { href: "/mehendi-price-hyderabad", label: "Bridal mehendi prices in Hyderabad" },
      { href: "/guides/how-to-make-mehendi-dark", label: "How to make mehendi dark" },
    ],
  },
  {
    slug: "how-to-make-mehendi-dark",
    title: "How to make mehendi dark: aftercare that actually works",
    metaTitle: "How to make mehendi dark — mehendi aftercare tips",
    description:
      "How long to keep mehendi on, what to do after removing the paste, how long the stain takes to darken and why you should avoid 'black henna'.",
    answer:
      "To make mehendi dark, keep the paste on for at least six to eight hours (overnight is better), seal it with a little lemon-and-sugar mix so it stays in contact with the skin, scrape it off instead of washing, and keep the area away from water for the next 12–24 hours. The stain keeps darkening for up to two days.",
    published: "2026-12-03",
    updated: "2026-12-03",
    sections: [
      {
        heading: "How long should I keep mehendi on?",
        paragraphs: [
          "The longer natural henna paste stays on the skin, the more dye it releases. Aim for six to eight hours at minimum; many brides keep it on overnight. Removing the paste as soon as it is dry gives a light orange stain that never fully darkens.",
        ],
      },
      {
        heading: "Mehendi aftercare, step by step",
        paragraphs: ["Follow these steps after your artist finishes:"],
        bullets: [
          "Let the paste dry without touching it, then dab a little lemon-and-sugar mix over it to keep it moist and stuck to the skin.",
          "Keep your hands warm; cold hands stain more slowly.",
          "When you're ready, scrape the dried paste off with a blunt edge or rub it off — don't wash it off with water.",
          "Avoid water on the area for 12–24 hours after removal, and avoid soap, sanitiser and chlorinated pools for a day or two.",
          "Some people rub on a little balm or oil after removal to protect the stain from water.",
        ],
      },
      {
        heading: "Why does fresh mehendi look orange?",
        paragraphs: [
          "Natural henna always starts bright orange when the paste comes off. The colour oxidises and deepens to reddish-brown or maroon over the next 24–48 hours. Judge your colour after two days, not when you remove the paste.",
        ],
      },
      {
        heading: "Avoid “black henna”",
        paragraphs: [
          "Natural henna never stains jet black. Products sold as “black henna” often contain para-phenylenediamine (PPD), a hair-dye chemical that can cause severe allergic reactions, blistering and lasting skin damage. Ask your artist what is in the paste and avoid anything promising an instant black stain.",
        ],
      },
      {
        heading: "How long does a mehendi stain last?",
        paragraphs: [
          "A good stain usually lasts one to three weeks, fading gradually as the top layer of skin renews. Palms and soles hold colour longest; frequent hand-washing and scrubbing fade it faster.",
        ],
      },
    ],
    faqs: [
      {
        q: "Does lemon and sugar make mehendi darker?",
        a: "Lemon-and-sugar mix doesn't add colour, but it keeps the paste moist and attached to the skin for longer, which lets more dye transfer and gives a darker stain.",
      },
      {
        q: "Can I wash my hands after removing mehendi?",
        a: "Try to keep the area dry for 12–24 hours after removing the paste. Water too early stops the stain from oxidising fully, so the colour stays lighter.",
      },
      {
        q: "Why didn't my mehendi go dark?",
        a: "The usual reasons are removing the paste too early, washing it off with water, cold hands, lotion on the skin before application, or a paste with low dye content. Skin type also matters: some skin simply stains lighter.",
      },
    ],
    related: [
      { href: "/guides/bridal-mehendi-hyderabad", label: "Bridal mehendi planning guide" },
      { href: "/designs", label: "Browse mehendi designs" },
      { href: "/guides/how-to-choose-a-mehendi-artist", label: "How to choose a mehendi artist" },
    ],
  },
  {
    slug: "arabic-vs-indian-mehendi",
    title: "Arabic vs Indian mehendi: differences, styles and which to choose",
    metaTitle: "Arabic vs Indian mehendi — differences explained",
    description:
      "How Arabic, Indian traditional, mandala and minimal mehendi differ in pattern, coverage and application time, and which style suits weddings, festivals and everyday occasions.",
    answer:
      "Arabic mehendi uses bold, flowing floral trails with plenty of open skin, usually running diagonally across the hand, and is quicker to apply. Indian traditional mehendi is dense and symmetrical, fills the whole hand to the wrist or beyond with paisleys, lattice and figurative motifs, and takes longer. Brides often choose Indian or a fusion; festivals suit Arabic or minimal.",
    published: "2026-12-03",
    updated: "2026-12-03",
    sections: [
      {
        heading: "Arabic mehendi",
        paragraphs: [
          "Arabic designs are built from large flowers, leaves and vines with thick outlines and shaded fills, leaving generous negative space. The pattern often trails from the fingertips diagonally across the back of the hand. Because there's less detail to fill, Arabic mehendi is one of the fastest styles to apply and looks striking from a distance.",
        ],
      },
      {
        heading: "Indian traditional mehendi",
        paragraphs: [
          "Indian traditional mehendi covers the hand almost completely with fine, symmetrical detail: paisleys (the mango or keri motif), lotuses, peacocks, lattice (jaal) fills and, in bridal work, figures such as the bride and groom or a doli. It suits weddings and big celebrations where full, intricate coverage is wanted.",
        ],
      },
      {
        heading: "Other popular styles",
        paragraphs: ["Beyond the two classics, these styles are common in Hyderabad bookings:"],
        bullets: [
          "Mandala — a circular centre motif on the palm framed by fine detailing on the fingers.",
          "Jewelry & floral — designs that mimic a hand-harness, rings and bracelets with roses and vines.",
          "Minimal & modern — light, clean geometric or negative-space motifs for quick, everyday looks.",
          "Indo-Arabic fusion — Arabic flow with Indian detail, popular with brides who want both.",
        ],
      },
      {
        heading: "Which style should I choose?",
        paragraphs: [
          "Pick by occasion and time available. For a wedding, Indian traditional or a bridal fusion gives the fullest look. For festivals such as Eid, Karwa Chauth, Teej or Diwali, Arabic and mandala designs look festive without hours in the chair. For office or college, minimal designs are subtle and quick.",
          "Each VAISHORA design page shows the style, the placements it can be applied to and its starting price, and you can turn it on a 3D hand before booking.",
        ],
      },
    ],
    faqs: [
      {
        q: "Which is faster to apply, Arabic or Indian mehendi?",
        a: "Arabic mehendi is usually faster because it uses bolder motifs with more open skin; dense Indian traditional patterns take longer to fill.",
      },
      {
        q: "Is Arabic mehendi suitable for brides?",
        a: "Yes. Many brides choose Arabic or Indo-Arabic designs for a modern look, often with fuller coverage than a festival Arabic design.",
      },
    ],
    related: [
      { href: "/designs/category/arabic", label: "Arabic mehendi designs" },
      { href: "/designs/category/indian-traditional", label: "Indian traditional designs" },
      { href: "/designs/category/mandala", label: "Mandala designs" },
      { href: "/designs/category/minimal-modern", label: "Minimal & modern designs" },
    ],
  },
  {
    slug: "how-to-choose-a-mehendi-artist",
    title: "How to choose a mehendi artist in Hyderabad: a checklist",
    metaTitle: "How to choose a mehendi artist in Hyderabad — checklist",
    description:
      "What to check before booking a mehendi artist at home in Hyderabad: real portfolio photos, natural henna, clear pricing, timing, group bookings, reviews and cancellation terms.",
    answer:
      "Choose a mehendi artist by checking real photos of their own work in the style you want, confirming they use natural henna (never “black henna”), getting a clear price for your exact coverage and number of people, confirming they serve your area and timing, and reading reviews and the cancellation policy before paying an advance.",
    published: "2026-12-03",
    updated: "2026-12-03",
    sections: [
      {
        heading: "1. Look at real work, not stock photos",
        paragraphs: [
          "Ask for photos of designs the artist actually applied, ideally several in the style you want. Consistent line quality and clean fills across many photos matter more than one perfect picture.",
        ],
      },
      {
        heading: "2. Confirm the paste is natural henna",
        paragraphs: [
          "Good artists mix fresh paste from henna powder and can tell you what's in it. Avoid anything promising an instant black colour — “black henna” can contain PPD and cause serious skin reactions.",
        ],
      },
      {
        heading: "3. Get an exact price for your booking",
        paragraphs: [
          "Mehendi prices vary with style, coverage (palm, back of hand, arms, feet) and the number of people. Ask for the total for your exact booking, including any travel charge, before you confirm.",
        ],
      },
      {
        heading: "4. Check area, timing and group size",
        paragraphs: [
          "Make sure the artist travels to your area of Hyderabad and can arrive on time for your function. For family bookings, confirm how many people they can finish in the time you have, or whether more than one artist is needed.",
        ],
      },
      {
        heading: "5. Read reviews and the cancellation policy",
        paragraphs: [
          "Reviews from verified customers tell you about punctuality and stain quality. Before paying an advance, read what happens if you need to reschedule or cancel.",
        ],
      },
      {
        heading: "How VAISHORA helps",
        paragraphs: ["VAISHORA was built around this checklist:"],
        bullets: [
          "Artist profiles are reviewed by our team before they can take bookings, with real portfolio photos.",
          "Every option is priced upfront, with an itemised total and the advance shown before payment.",
          "Only times when an artist is genuinely free in your area are offered.",
          "Reviews come from customers who booked, and the cancellation and refund policy is published.",
        ],
      },
    ],
    faqs: [
      {
        q: "How much advance should I pay a mehendi artist?",
        a: "On VAISHORA you pay a partial advance online to confirm and the rest to the artist after the mehendi, or pay in full online for a discount. The exact amounts are shown before payment.",
      },
      {
        q: "Do mehendi artists come home in Hyderabad?",
        a: "Yes. VAISHORA artists travel to your home or venue in the Hyderabad localities they serve; you can browse artists by locality.",
      },
    ],
    related: [
      { href: "/artists", label: "Verified mehendi artists in Hyderabad" },
      { href: "/hyderabad", label: "Find artists by Hyderabad locality" },
      { href: "/cancellation-refund", label: "Cancellation and refund policy" },
    ],
  },
  {
    slug: "mehendi-for-festivals-and-occasions",
    title: "Mehendi for festivals and occasions: what to book and when",
    metaTitle: "Mehendi for festivals & occasions in Hyderabad",
    description:
      "Which mehendi styles suit weddings, engagements, Eid, Karwa Chauth, Teej, Diwali, Raksha Bandhan and baby showers, and how far ahead to book an artist in Hyderabad.",
    answer:
      "Book festival mehendi in Hyderabad a few days to a week ahead, because artists are busiest on the eve of big festivals. Arabic, mandala and floral designs suit festivals like Eid, Karwa Chauth, Teej and Diwali; full Indian or fusion designs suit weddings and engagements; minimal designs suit small family functions.",
    published: "2026-12-03",
    updated: "2026-12-03",
    sections: [
      {
        heading: "Weddings and engagements",
        paragraphs: [
          "The bride usually has the fullest design; close family often choose half-arm or palm-and-back designs. Book everyone together, and apply one to two days before the main event so the stain peaks on the day.",
        ],
      },
      {
        heading: "Eid (Chand Raat)",
        paragraphs: [
          "Mehendi on Chand Raat, the night before Eid, is a long-standing tradition, which makes that evening one of the busiest of the year for artists. Book early and choose Arabic or floral designs that finish quickly for the whole family.",
        ],
      },
      {
        heading: "Karwa Chauth, Teej and Diwali",
        paragraphs: [
          "Mehendi is applied a day or two before Karwa Chauth and Teej, and during the Diwali festive days. Mandala, Arabic and jewelry-style designs are popular because they look festive and finish in a reasonable time.",
        ],
      },
      {
        heading: "Raksha Bandhan, baby showers and small functions",
        paragraphs: [
          "For smaller occasions, simple palm or finger designs and minimal modern motifs look elegant and take little time — good for groups of friends and family.",
        ],
      },
      {
        heading: "Booking for a group",
        paragraphs: [
          "Tell the platform how many people need mehendi and which coverage each wants. VAISHORA prices each person separately and only offers slots with enough artist time for the whole group.",
        ],
      },
    ],
    faqs: [
      {
        q: "How early should I book mehendi for Eid or Karwa Chauth?",
        a: "Book at least a few days to a week ahead. The evening before these festivals is peak time, and slots in popular Hyderabad areas fill first.",
      },
      {
        q: "Which mehendi design is quickest for festivals?",
        a: "Minimal, Arabic and simple mandala designs are the quickest, which makes them practical for families booking several people.",
      },
    ],
    related: [
      { href: "/designs/category/arabic", label: "Arabic designs" },
      { href: "/designs/category/jewelry-floral", label: "Jewelry & floral designs" },
      { href: "/guides/arabic-vs-indian-mehendi", label: "Arabic vs Indian mehendi" },
    ],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
