# Jewellery Billing & Invoice System

A simple billing tool for a jewellery showroom. It runs in a web browser on the shop computer. No installation or server is needed.

## Features

- Tax invoice layout with CGST / SGST / IGST, HSN code, purity, gross and net weight, making charge, gram rate and amount
- Two ways to price an item: by weight (net weight x gram rate + wastage % + making) or a fixed price
- Dropdown of common item names (Necklace, Chain, Ring...) that you can edit in Settings
- Discount, automatic round off to the nearest rupee
- Invoice date fills in with today's date automatically
- Saves each bill to History, where you can search by customer name, phone or S.No.
- Saves the invoice as a PDF as soon as you click **Save & download invoice PDF**
- Shop details, default metal rates, default tax rates and terms are set once in Settings

## Folder structure

```
jewellery-billing/
├── index.html      Page structure (header, tabs, forms, tables)
├── css/styles.css  All styling
├── js/app.js       All logic (settings, items, totals, invoices, PDF)
└── README.md       This file
```

Keep the folders as they are. If `css/` or `js/` is moved, the page loses its styling or stops working.

## How to run

1. Copy the whole `jewellery-billing` folder to the shop computer.
2. Double-click `index.html`. It opens in your browser (Chrome or Edge is recommended).
3. Bookmark the page so it is easy to open each day.

## First-time setup

Open the **Settings** tab and fill in:

1. Shop name, proprietor, address, phone, cell, email and GSTIN
2. Tagline (the line printed at the top of the invoice, optional)
3. Default rates for gold, silver and platinum (per gram)
4. Default CGST, SGST and IGST %
5. Next S.No. (the starting invoice number) and an optional prefix
6. Item name list and terms & conditions

Click **Save settings**. The default metal rates are used to fill in the gram rate on each item, and you can still change it for any single item.

## Making a bill

1. On the **New bill** tab, enter the customer name, phone and address.
2. Add each item: pick or type the description, choose the metal, enter HSN code and purity, then the weights, making, rate and wastage. For fixed-price items, choose "Fixed price" instead.
3. Check the discount, CGST / SGST / IGST % and the totals.
4. Click **Save & download invoice PDF**. The bill is saved to History and a PDF named `Invoice-<S.No.>.pdf` downloads to your Downloads folder.
5. Open the PDF in Adobe and print it from there.

## How the amount is calculated

- By weight: `(Net weight x Gram rate + Wastage %) + Making`, multiplied by quantity
- Fixed price: `Fixed price x Quantity`
- Total before tax: sum of all items minus discount
- Tax: CGST %, SGST % and IGST % are each calculated on the total before tax
- The final total is rounded to the nearest rupee, and the difference is shown as "Round off"

Gross weight is only recorded on the invoice. Pricing uses net weight.

## Where the data is stored

Settings and invoices are saved in the browser on that computer (browser storage). Things to know:

- Data stays on the computer and browser where the bill was made. It does not sync to other devices.
- Clearing browser data or "site data" deletes your invoices and settings. Do not clear it for this page.
- Using a different browser or a different folder location creates a separate, empty copy.
- Keep the downloaded PDFs as your permanent record of each bill.

## Internet requirement

The PDF download uses two small libraries (html2canvas and jsPDF) and the page uses Google Fonts. They load from the internet the first time. If the PDF does not download, check the internet connection.

## Troubleshooting

| Problem | What to do |
|---|---|
| Shop name still shows the old name | Go to Settings, change **Shop name** and click **Save settings** |
| Gram rate is 0 | Enter the gold, silver and platinum rates in Settings |
| PDF does not download | Check the internet connection and try again |
| Page has no styling | Make sure `css/styles.css` is still inside the `css` folder next to `index.html` |
| Bills are missing | You may be using a different browser or folder than before |

## Files you may want to edit

- Invoice layout and wording: `invoiceHtml()` in `js/app.js`
- Colors and fonts: the `:root` variables at the top of `css/styles.css`
- Default shop details and item names: the `settings` object at the top of `js/app.js`
