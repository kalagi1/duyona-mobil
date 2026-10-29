const normalizeBoolean = (value) => {
  if (typeof value === 'boolean') return value
  return ['1', 'true', 'yes', 'on'].includes(String(value ?? '').trim().toLowerCase())
}

const etbisPublicKey = String(import.meta.env.VITE_ETBIS_PUBLIC_KEY ?? '').trim()
const etbisSiteId = String(import.meta.env.VITE_ETBIS_SITE_ID ?? etbisPublicKey).trim()
const etbisVerifyUrl = String(
  import.meta.env.VITE_ETBIS_VERIFY_URL ??
    (etbisSiteId ? `https://etbis.ticaret.gov.tr/tr/SiteSorgulamaSonuc?siteId=${encodeURIComponent(etbisSiteId)}` : '')
).trim()

export const runtimeConfig = {
  apiUrl: String(import.meta.env.VITE_API_URL ?? '').trim(),
  etbis: {
    enabled: normalizeBoolean(import.meta.env.VITE_ETBIS_ENABLED ?? etbisSiteId),
    publicKey: etbisPublicKey || etbisSiteId,
    siteId: etbisSiteId,
    verifyUrl: etbisVerifyUrl,
    qrScriptSrc: String(import.meta.env.VITE_ETBIS_QR_SCRIPT_SRC ?? '').trim(),
    qrSnippetTemplate: String(import.meta.env.VITE_ETBIS_QR_SNIPPET ?? '').trim(),
  },
}

export default runtimeConfig
