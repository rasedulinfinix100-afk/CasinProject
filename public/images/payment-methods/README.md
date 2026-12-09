# Payment method logo assets

The Deposit page now loads provider logos from local PNG files only. No third-party image host is requested at runtime.

| Method | Local public path | Official provider website | Asset status |
|---|---|---|---|
| bKash | `/images/payment-methods/bkash.png` | https://www.bkash.com/ | Awaiting PNG file |
| Nagad | `/images/payment-methods/nagad.png` | https://nagad.com.bd/ | Awaiting PNG file |
| Rocket | `/images/payment-methods/rocket.png` | https://www.dutchbanglabank.com/rocket | Awaiting PNG file |
| upay | `/images/payment-methods/upay.png` | https://www.upaybd.com/ | Awaiting PNG file |

The official URLs identify each payment provider's website; they are not direct logo-file URLs. Add or replace the four PNG files at the paths above when the artwork is ready. Until then, the player card safely falls back to the payment method's text mark instead of showing a broken image.

For another provider, add its PNG under `public/images/payment-methods/` and register its local path, official website reference and text fallback in `METHOD_BRANDS` in `components/wallet/DepositPage.tsx`. Keep the local path relative to the public directory; the card applies the GitHub Pages `/CasinProject` base path.
