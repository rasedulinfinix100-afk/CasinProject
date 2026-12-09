# Payment method logo assets

Local fallback paths used by the Deposit payment-method cards:

| Method | Local public path | Official provider website | Remote image source |
|---|---|---|---|
| bKash | `/images/payment-methods/bkash.svg` | https://www.bkash.com/ | https://murubbipay.com/wallets/bkash.png |
| Nagad | `/images/payment-methods/nagad.svg` | https://nagad.com.bd/ | https://murubbipay.com/wallets/nagad.png |
| Rocket | `/images/payment-methods/rocket.svg` | https://www.dutchbanglabank.com/rocket | https://murubbipay.com/wallets/rocket.png |
| upay | `/images/payment-methods/upay.svg` | https://www.upaybd.com/ | https://murubbipay.com/wallets/upay.png |

The official URLs above identify each provider's website. The remote PNG artwork is served by Murubbi Pay's published checkout-logo collection, not directly by the providers. The committed SVG files are lightweight local wordmark fallbacks, not official brand master artwork. Provider trademarks and logos remain the property of their respective owners. Replace the local fallbacks with provider-authorized logo files if official master artwork is supplied/approved.

For new payment providers, add a unique file under `public/images/payment-methods/` and register its official website, remote image URL (if available), and local fallback path in `METHOD_BRANDS` in `components/wallet/DepositPage.tsx`.
