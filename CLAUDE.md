# Walang Problema: Shopify theme

Context for Claude Code working in this repo. Read this before making any change.

## The store
- Brand: Walang Problema ("No Problem" in Tagalog), island lifestyle clothing from El Nido, Palawan, Philippines. Playful, cheeky, never corporate.
- Client contact: Laura (walangproblemabrand@gmail.com). Developer: VJ Yanson.
- Store: walang-problema-gikh10et.myshopify.com, live at walangproblema.com since 17 Dec 2026 (DNS at Bluehost; mail records still point to Bluehost hosting). The old WooCommerce site is off the domain.
- Currency PHP, prices include tax, tax not collected. Timezone set to Asia/Singapore (UTC+8, Shopify has no Manila option).
- Shipping: J&T Standard Delivery, flat ₱190, 5 to 15 business days, Philippines only. Checkout is the truth for the rate: the Admin API's delivery profile shows an old "Standard" ₱165 rate (free from ₱2,200) that checkout does not use.
- Free shipping from ₱1,000 (set 21 Dec 2026 at ₱2,200, lowered to ₱1,000 the same day): automatic discount "Free shipping from ₱1,000" (all customers, PH, no end date, combines with product and order discounts). The Christmas gift set discounts combine with it. The site says so in the announcement bar, product quick fact (`ship_title`/`ship_text` defaults in `wp-product.liquid`), the product shipping accordion (`templates/product.json`), the contact FAQ, the FAQs page, the cart bar, the abandoned checkout and welcome emails, and the shipping policy (edited by hand in Settings > Policies: the connector lacks `write_legal_policies`). If the amount changes, change the discount and all of these together.
- Returns: 7 days, unworn and in original packaging. No returns on underwear, swimwear or accessories.
- Payments: everything goes through Maya Checkout ("Credit/Debit Cards and e-Wallets"): cards, GCash, Maya, ShopeePay and QR Ph. BPI customers pay by scanning the QR Ph code in their bank app; there is no manual bank transfer. No cash on delivery.
- Footer payment line (`pay_fallback` in `sections/footer-group.json`, Dec 2026): "GCash · Maya · Credit card · QR Ph (BPI and other banks)". The FAQ page says the same. Keep both in step with what checkout offers.
- In-store POS: Square (to be synced with Shopify).
- Meta: Laura connected Shopify's Facebook & Instagram app (18 Dec 2026). Dataset "WALANG PROBLEMA pixel", ID 488280961876380, owned by the Walang Problema business. Catalog in sync. Sonicca confirmed in Events Manager (18 Dec 2026) that PageView, ViewContent, AddToCart and InitiateCheckout come through, with server (Conversions API) activity in Overview. Purchase not yet seen. The pixel is in the storefront's web pixel config; it does not show in the Admin API's `appInstallations` list. Sonicca runs the ads and checks events in Meta Events Manager.
- SEO (Dec 2026):
  - Google Search Console: Domain property `walangproblema.com`, verified 19 Dec 2026 in VJ's Google account (Laura is also an Owner) through a DNS TXT record (`google-site-verification=Sn9B8...`) that Laura added at Bluehost. Keep that record and the `v=spf1` TXT record (email) in Bluehost: removing the first loses verification.
  - The home page title and meta description, and the social sharing image (`walang-problema-share-1200x628`, a branded 1200x628 card), are set in Online Store > Preferences, not in the theme. `snippets/meta-tags.liquid` falls back to `Artboard-1-copy-4.jpg` only when that image is empty.
  - Products and collections have SEO titles or descriptions in the admin. Page meta descriptions are the `global.description_tag` metafield.
  - Every image needs alt text. In Liquid, set the alt in a variable first (`assign wp_alt = image.alt | default: ...`), then `image_tag: alt: wp_alt`. Writing `alt: image.alt | default: '...'` inside `image_tag` applies the default to the whole `<img>` tag and leaves no alt at all.

## Emails
- Eleven customer notifications are branded (live 21 Dec 2026): Order confirmation, Shipping confirmation, Shipping update, Out for delivery, Delivered, Abandoned checkout, Order canceled, Order refund, Draft order invoice, Customer account welcome, Contact customer. The source is outside this repo in `~/Documents/walang-problema-emails` (`src/build.mjs`, one shared layout). Edit there, run `node src/build.mjs && node src/preview.mjs`, then paste the file from `notifications/` and the subject from `notifications/subjects.json` into Settings > Notifications > Edit code. The Admin API cannot edit notifications.
- Staff notification "New order" is branded too (`staff-new-order.liquid`): paid or pending status, a to-do (pack, then fulfil with the J&T tracking number; since the Trunk two-way sync (24 Dec 2026) it tells staff not to take website orders off CONVAN by hand, as Trunk does it when the order is placed). The updated version was pasted into Shopify on 24 Dec 2026, items with SKUs, customer note, phone and address.
- Abandoned checkout, Draft order invoice and Contact customer must keep `{{ custom_message }}` or Shopify refuses to save it. Its free shipping nudge hard-codes `100000` (₱1,000): change it with the threshold.
- Marketing automations (welcome, abandoned cart and browse, thank you, win-back) are written in `marketing/shopify-email-automations.md` for Shopify Email, not yet built. Use either the abandoned checkout notification or a Shopify Email abandoned checkout automation, not both.

## Repo and sync
- This repo is connected to the store through the Shopify GitHub app. `main` = the live theme.
- Pushing to `main` updates the live store within about a minute. Edits made in the Shopify admin come back as commits "Update from Shopify", so always `git pull` before starting work.
- `config/settings_data.json` and `templates/*.json` change when someone uses the theme editor. Never overwrite them blindly; merge.
- For anything risky, work on a `dev` branch connected to an unpublished theme, then merge.
- A push can succeed on GitHub while Shopify silently rejects or trims a file. After every push, compare the MD5 of each changed file with the live theme's `checksumMd5` (Admin GraphQL `theme.files`). Known traps:
  - A schema setting of `"type": "header"` over 50 characters gets the whole section rejected, and any JSON template that uses it. `shopify theme check` does not catch this.
  - New settings and the JSON that uses them in one push: Shopify may save the JSON first and drop the settings it does not know yet. Prefer schema or Liquid defaults, or push the section first and the JSON in a second commit.
- The Shopify connector's `theme_screenshot` and `theme_bash` can show an old copy of the theme after a GitHub push. Don't use them to verify a push, and don't `theme_commit` or `theme_publish` from them.

## Theme structure
Base theme is Horizon. All brand work lives in custom `wp-` files; leave Horizon's own files alone unless needed.
- CSS: `assets/wp-theme.css` (all brand styles, mobile rules at 900px and 640px). New blocks are appended, so later rules win: check for an earlier rule with the same selector.
- JS: `assets/wp-theme.js` (variant picker, photo strip, search panel, cart drawer, add to cart, filter auto-submit).
- Header: `sections/wp-header.liquid` and `sections/header-group.json`. Mobile is menu, centered logo, search and cart (wishlist icon hidden; "Wishlist" is in the mobile menu instead). Also holds the search panel, the wishlist panel and the `#wp-white-bg` SVG filter.
- Wishlist: built in, no app. Hearts (`snippets/wp-wish-btn.liquid`) on product cards and the product page save handles to `localStorage` (`wp-wishlist`), so the list is per browser, not per account. The header heart opens the panel, which loads each product from `/products/{handle}.js`. Turning off `show_wishlist` in the header hides the hearts too.
- Footer: `sections/wp-footer.liquid` and `sections/footer-group.json`. The Shop column shows the collection links from `main-menu`. "Powered by vjyanson" links to vjyanson.com; the photo credit is off on purpose.
- Home, in order: `wp-hero` (variant `wide`), `wp-value-strip`, `wp-product-grid` (WP favourites, hand-picked `products`), `wp-categories` (layout `mosaic`), `wp-brand-story` (layout `collage`, three photos), `wp-community` (layout `mosaic`, nine photos), `wp-newsletter`. Older layouts (`home`, `cards`, `panel`, `full`, `split`, `polaroids`) are still options in the theme editor.
- `wp-newsletter` is the island sunset scene, used on home and collection pages. The bangka is `snippets/wp-boat.liquid`, shared with the 404.
- Other content sections: `wp-hero` variant `story` (Our Story), `wp-intro`, `wp-split`, `wp-values`, `wp-quote`, `wp-team`, `wp-cta`, `wp-page-banner`, `wp-page-content`.
- Product: `wp-product` (color swatch map, all photos in a swipeable strip, quick facts, accordions) and `wp-related`.
  - Below 900px the order is photo, title, price, color, size, buttons, quick facts, description, accordions. It is done with CSS `order` and `display: contents` on the form.
  - The returns quick fact only shows on clothing types, because of the returns policy.
  - The "Size and fit" accordion (any heading containing "size") only shows on clothing types that have a Size option. One-size tops, shorts and pants, caps, hats, bags and pouches hide it (Dec 2026).
  - Color names that are not in the swatch map show as a plain swatch: add new colors to `swatch_colors` at the top of `wp-product.liquid` (Silver, YellowGreen and Blue White added Dec 2026).
  - `wp-related` ("Complete the island look") shows four products mixed by `product.type`. Complementary products set in Search & Discovery come first.
- Collection: `wp-collection` (filters collapse below 900px).
- The Island Collection (`/collections/island-collection`, live 26 Dec 2026): `templates/collection.island.json`, the Christmas page's gifts and sets with `wp-gift-edit` setting `look` = `island` (`.wp-isle` styles). The collection is hand-picked (20 products). The set discounts "Island set" (₱101) and "The Island Essentials" (₱51) apply here and end 15 Jan 2027, 11:59 pm: after that, extend them or take the set prices off the page. If a set changes, update the template and the discount. The Christmas page is unpublished and `/pages/christmas` redirects here (26 Dec 2026); its template stays for next Christmas. No "gift" wording on this page: "gift" is for Christmas.
- Search: `wp-search` (results page) and `wp-search-form` (the bar). The header icon opens a full-width panel with suggestions (products, collections, search terms) from `/search/suggest.json`. The results page lists products only.
- 404: `wp-404` plus a `wp-product-grid`.
- Shared snippets: `wp-product-card`, `wp-icon`, `wp-palm`, `wp-boat`, `wp-social`, `wp-search-form`.
- Contact: `wp-contact` (form, reach box, Work with us, FAQ blocks).
- Blog: `wp-blog` (card grid, colored fallback tiles), `wp-article`.
- Page templates: `page.about.json` (Our Story), `page.contact.json`, `page.faq.json` (FAQs), `page.branded.json` (generic branded page, used by Size guide). Use `page.branded` for any new content page.

## Cart
- Free shipping bar: `snippets/wp-free-ship.liquid`, rendered at the top of `.cart-totals` from Horizon's `snippets/cart-summary.liquid` (one added line), so it shows in both the drawer and the cart page and re-renders with the cart. The ₱1,000 threshold (`100000`) is hard-coded there and uses `cart.total_price` (after product discounts). Styles are the `.wp-ship` block at the end of `wp-theme.css`.
- The cart icon and Add to cart open Horizon's own cart drawer (`theme-drawer#cart-drawer`) at every width. Fallback is the cart page, and failures log to the console as `[wp-cart]`.
- Horizon's desktop drawer normally squeezes the page. `wp-theme.css` makes it slide over a dimmed page instead.
- Adding shows a loading screen (`.wp-loader`, built in `wp-theme.js`) and a spinner on the button. It clears itself after 20 seconds at most.
- The header icon has a count badge (`data-wp-cart-count`), updated from Horizon's `cartLinesUpdate` event.
- The drawer and cart page are styled only in `wp-theme.css`, scoped to `#cart-drawer` and `#MainContent` to beat Horizon. `templates/cart.json` ends with a `wp-product-grid`.
- The drawer is not rendered on the cart page. "Buy it now" keeps the normal form submit.
- From 990px up, `.page-wrapper` is the scroll container, not the document.

## Brand rules
- Colors: sand #F4EBDD (page background), teal #0E4D4F (headings, buttons), lagoon #2A8C8C (banners), coral #C2522B, gold #F7C873, olive #4B5A3A, ink #1B2421 (footer, text), brown #8A3416 (handwritten accents), line #E2D5BF, field #CDBFA6.
- Fonts: Fredoka 700 for headings (`.wp-hd`), Sue Ellen Francisco for handwritten accents (`.wp-hand`), Inter for body.
- Shapes: rounded cards (radius 20 to 28px), pill buttons (`.wp-btn`, `.wp-btn--ghost`), wavy SVG divider under banners.
- Copy tone: warm, funny, island-casual. English. No em-dashes.
- Reuse existing tokens and classes; do not introduce new colors or fonts.

## Catalog conventions
- 83 products (52 active, 31 draft in Dec 2026), sizes XS to 3XL. Collections are tag-based smart collections. "Best sellers" = tag `best-seller`.
- 20 draft products are waiting on photos from Laura. Do not publish them.
- Filters (Size, Color) come from the Search & Discovery app.
- Every product needs a product type. `wp-product` and `wp-related` use: T-shirts, Kids T-shirts, Tops, Shorts, Pants, Underwear, Caps, Hats, Bags, Beach Essentials, Accessories.
- Link a photo to every color variant, or picking that color will not change the photo. 29 colors still have no photo (Nov 2026).
- The product gallery is square and crops with `object-fit: cover`. Pad wide photos onto a white square (for example `sips -p 1400 1400 --padColor FFFFFF`) so the whole item shows, as done for Silk Top.
- Silk Top (`silk-top`, SKUs `WTOP015-*`, ₱650 on web and POS, added 18 Dec 2026) is The Island Muse on the Christmas page. Colors use the POS names: Red, Beige, YellowGreen, Silver, Blue White. Navyblue, Black & White, Brown and White Brown are sold out in CONVAN and left off. The product photos are `silk-top-*.jpg`. The `island-muse-satin-*.jpg` files stay in Files because the Christmas page uses the red one. Description and fabric (silk and polyester blend) are from Laura.
- Tag `white-bg` turns a cream photo background white with a CSS filter (used on Animal Patched Cap). It does not edit the photo and does not work on real backgrounds such as wood.
- Social: @walangproblemabrand on Instagram and Facebook.
- 346 URL redirects from the old WooCommerce paths are in place: products, categories, pages and posts, plus product tags, blog tags, colors, sizes, authors and portfolio pages (Dec 2026). Don't change page, product or collection handles without adding a redirect.

## Working rules
- Never ask for, write or commit passwords, API keys or tokens.
- Never change the domain or publish a different theme without VJ's explicit yes.
- Check every change at desktop (1440px) and mobile (390px) before pushing.
- Commit and push only after VJ says yes to that change.
- Keep commits small with clear messages.
- Use `{{ value | escape }}` for text settings and `newline_to_br` where multi-line text is allowed.

## Still open (as of Dec 2026)
- Payments: Maya (GCash tested; card and QR Ph untested). Checkout shows the QR Ph logo, but confirm QR Ph is switched on in Maya Business Manager. Refunds from Shopify failed for test order #1318; refund in Maya or by hand.
- Stock: the website sells CONVAN stock from Square, synced by Trunk (matches by SKU; Square names are the source). Square → Shopify is on since 19 Dec 2026. On 22 Dec 2026 all 656 Shopify variants matched CONVAN (611 exact, 45 Shopify-only SKUs, all drafts or 0, which Trunk support (Arturo) will group), so Shopify → Square was cleared to switch on. Before that switch: take a fresh `node backup-square.mjs` (in `~/Documents/square-stock-fix`, outside the repo), and staff stop taking website orders off CONVAN by hand from the agreed time, or sales come off twice. Trunk support (Arturo) enabled both directions on 23 Dec 2026, just after order #1324 (23 Dec, 1:52 pm), so #1324 (2 × Silk Top YellowGreen) was deducted by hand: on 24 Dec 2026 CONVAN and Shopify available both read 36, with no double deduction. Trunk did not answer yet whether cancelled or refunded website orders are restocked in Square. Trunk deducts from Square when the order is placed (Shopify "available" drops), not when it is fulfilled. Checked 27 Dec 2026: Trunk wrote 12 times to CONVAN, one per line of orders #1325 to #1330, and Shopify available matched CONVAN on every item, so two-way works. But staff still took shipped website orders off CONVAN by hand, so 13 units came off twice (Silk Top Silver +2, Red +3, YellowGreen +3, Beige +1, Blue White +1, Palm Tree Navy M +1, Patched Cap Black +1, Animal Patched Cap Hornbill Black +1). Laura was asked to add them back in Square CONVAN only and to stop hand deductions; confirm with `--compare`. To audit: in `backup-compare.csv`, CONVAN's drop per SKU should equal website units sold, with one Trunk write per order line. Never let Trunk run a reset without a fresh backup.
- New stock from the supplier: staff add it to CONVAN in Square only, never in Shopify too (Trunk carries it to the website; adding it in both counts it twice). A new design, colour or size needs a new Square item or variation with a SKU first, then a matching Shopify variant and photos. A supplier delivery of t-shirts and bamboo tumblers arrived 23 Dec 2026, to be added in Square around 24 Dec.
- Photos for 20 drafts, 4 product reviews, missing blog images: waiting on Laura.
- Bamboo Tumblr (SKU `HOM021`, type Beach Essentials) is a draft waiting on photos. Laura confirmed (23 Dec 2026) it will sell on the website and she will send photos: publish it once they arrive.
- 9 of 10 blog posts have no featured image.
- Waiting on Laura: photos for 29 colors, a clean group photo without the round logo for the hero, an OK on "The Horny" cap on the homepage, and consent for the people in the social photos.
- Checked on the storefront by Claude (Dec 2026): cart drawer with real products (desktop and mobile), search suggestions and results page, newsletter sign-up (creates a customer tagged `newsletter`). Checkout opens but cannot take payment until providers are set up.
- The only inventory location, "Shop location", has no address. Fill it in (needed for the Square sync and shipping); Laura to confirm the street address.
- Search Console (verified 19 Dec 2026): sitemap `https://walangproblema.com/sitemap.xml` submitted (status Success) and home page indexing requested on 19 Dec 2026. Laura (walangproblemabrand@gmail.com) added as Owner. Still to do: from late Dec, watch the Pages report for 404s from old WooCommerce URLs.
- Cutover done (17 Dec 2026): paid plan, DNS switch, redirects tested, test order. Still to do: import Woo orders after 16 Nov 2026.
