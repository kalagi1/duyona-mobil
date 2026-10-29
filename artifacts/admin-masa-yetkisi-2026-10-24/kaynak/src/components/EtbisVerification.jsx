import { useEffect, useRef, useState } from 'react'
import runtimeConfig from '../config/runtimeConfig'

function EtbisVerification({ title = 'ETBİS Doğrulama', subtitle = 'Resmi kayıt doğrulamasını görüntüleyin' }) {
  const etbisConfig = runtimeConfig.etbis
  const verifyUrl = etbisConfig.verifyUrl || 'https://etbis.ticaret.gov.tr/'
  const [qr, setQr] = useState('')
  const linkRef = useRef(null)

  useEffect(() => {
    if (!etbisConfig.enabled || !etbisConfig.publicKey) return
    let iptal = false
    // The footer's QR encoder is not needed to render the first screen.
    const generate = () => {
      import('qrcode')
        .then(({ default: QRCode }) => {
          if (iptal) return
          return QRCode.toDataURL(verifyUrl, { width: 240, margin: 1, errorCorrectionLevel: 'M' })
        })
        .then((url) => { if (!iptal && url) setQr(url) })
        .catch(() => {})
    }
    if (!('IntersectionObserver' in window)) {
      generate()
      return () => { iptal = true }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect()
        generate()
      }
    }, { rootMargin: '300px' })
    // Observe the section itself: content-visibility may skip its descendants.
    if (linkRef.current) observer.observe(linkRef.current.closest('footer') || linkRef.current)
    return () => { iptal = true; observer.disconnect() }
  }, [verifyUrl, etbisConfig.enabled, etbisConfig.publicKey])

  if (!etbisConfig.enabled || !etbisConfig.publicKey) {
    return null
  }

  return (
    <a
      ref={linkRef}
      href={verifyUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={title}
      className="inline-flex items-center gap-3 group"
    >
      <span className="block h-14 w-14 shrink-0">
        {qr && (
          <img src={qr} alt="ETBİS doğrulama karekodu" width={56} height={56} className="block h-14 w-14 rounded-lg bg-white p-1" />
        )}
      </span>
      <span className="text-xs leading-snug text-[#b7c0c8] group-hover:text-white transition-colors">
        <span className="block font-semibold tracking-wide text-white/70">ETBİS</span>
        Kaydı doğrula
      </span>
    </a>
  )
}

export default EtbisVerification
