# Vinayaka Tiffins

Authentic **Godavari-style tiffins**

On Windows, double-click **Start Billing.cmd**. The launcher starts the app if needed and opens [the billing counter](http://127.0.0.1:3000/). The site runs on this PC and needs internet access to Neon. The local server continues running when you close the browser.

## Counter guide

1. Open **Manage Menu** and confirm the sample prices before the first sale. Select an item to edit its price, name or category. Use **Add Item** to create one. Removed items stay on earlier receipts.
2. In **Billing**, click a dish to add one serving. Click again to add another. Use the minus button to reduce quantity or × to remove a line. Press / to search. Press Enter when there is one match to add it.
3. Check the total and choose **Cash** or **UPI**. This records the payment method only. Confirm payment separately. Prices are final, with no additional charges or taxes calculated.
4. **Print Bill** or F9 saves the sale and sends the receipt straight to the Windows default printer. Set the receipt printer as the default printer and configure it for 80 mm paper before using the counter. The launcher uses Microsoft Edge or Google Chrome for silent printing.
5. Use **Reprint** or **Bill History** to print another copy. Click **New Bill** to continue.
6. An unfinished bill survives a refresh in the same tab. If a connection fails while saving, retry the unchanged bill. Check **Bill History** before recreating a sale.

## Customer menu QR

Open **Manage Menu** and select **Menu QR**. Download the SVG and print it for the counter or dining area. It links to a read-only menu page that loads active items, prices, and availability from the database, so the same QR stays current when the menu changes. Use the **Available** or **Unavailable** control on an item in Manage Menu; unavailable items cannot be sold and show as unavailable on the customer menu. The customer menu can also be printed. Generate the QR from the public website address; a QR made from `localhost` only works on that computer. Set `VITE_PUBLIC_MENU_URL` at build time to use a different public website address.

## Revenue and expenses

Open **Revenue** to see today’s income, expenses and net income. Choose **Yesterday**, **Last 7 days** or **Custom dates** to view daily figures. Both dates are included. Each business day starts at midnight in India. Use the refresh icon to pick up changes made in another tab.

Income is the sum of saved bills after discounts, including Cash and UPI. Net income is that sum minus the expenses you record. **Today’s best seller** always refers to today, even when looking at past dates. It counts servings sold, combining full and half plates of one dish. Tied dishes are shown together.

Choose **Add expense**, enter a description and amount, then select today or a past date. The form starts on the last day of the selected range. If the expense falls outside the range, the report opens that day. Select a saved expense to edit or remove it.

## Discounts

Select **Add discount** above the total after adding items. Choose a rupee amount or a percentage, enter the value and check the preview. Select **Apply discount** to update this bill. Tap the pencil to change the discount or × to remove it.

Percentage discounts recalculate when the subtotal changes and round to the nearest paisa. Fixed discounts stay constant. If a discount exceeds the new subtotal, edit or remove it to continue. A full discount gives a zero balance. Clearing or completing a bill resets the discount. Reprints show the original subtotal, discount and amount due.

## Item images

In **Manage Menu**, add or edit an item and choose **Upload image**. Select a JPG, PNG or WebP up to 8 MB and 40 megapixels. Check the preview and save the item. Use **Replace image** or the × beside the preview to change or remove a photo. Saving without a photo uses the category icon.

The server saves a compressed, centre-cropped copy in Neon. The original file stays on your device.

## Full and half plates

Under **Manage Menu**, add or edit an item, choose **Tiffins**, and check **Sell full and half plates**. Enter the price and number of pieces for each size. Leave the box unchecked for a single price. Existing items keep their original prices until edited.

Tap the dish in **Billing** and choose a size. Each size gets its own line. The quantity is the number of plates. For example, two full plates with four idlis each print as **4 pcs × 2 = 8 pcs**. Reprints use the original piece counts and prices.

## Project layout

- `frontend/` contains the React interface, styles, food photos and Vite build. Generated files go in `frontend/dist/`.
- `backend/` contains the Node.js server, PostgreSQL connection, billing API, tests and private `.env` file.
- `shared/billing.js` contains the menu categories and price calculations used across the project.

The frontend and backend each have a package.json. npm workspaces manage both with one lockfile at the project root.

## Setup and maintenance

Use Node.js 24 and npm. Run `npm ci` at the project root on a fresh copy. Keep the Neon connection URL in `backend/.env` as `DATABASE_URL=...`. Never share this file. Restart the Node server after changing the credentials.

Run `npm run dev` from the project root to build the frontend and start billing. If the billing server is already running, the command prints its address and returns to the prompt. Refresh the browser to see frontend changes. Restart the server to load changes to backend code or credentials.

You can also run `npm run build` and `npm start` separately. Run `npm test` to check billing calculations and startup behavior.

The server listens on loopback only. Anyone using this PC can access billing and edit the menu. The database uses the separate `vinayaka_tifins` schema. Starter dishes are inserted once for a new database and stay deleted if the menu is intentionally cleared later. All prices and totals use integer paise.
