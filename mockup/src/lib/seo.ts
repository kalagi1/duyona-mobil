export function applySeo() {
  document.title = "Duyona – Zihinsel İyi Hâl Paylaşım Alanı";

  const ensureMeta = (
    name: string,
    content: string,
    attribute: "name" | "property" = "name",
  ) => {
    let element = document.head.querySelector(
      `meta[${attribute}="${name}"]`,
    ) as HTMLMetaElement | null;
    if (!element) {
      element = document.createElement("meta");
      element.setAttribute(attribute, name);
      document.head.appendChild(element);
    }
    element.setAttribute("content", content);
  };

  const ensureLink = (rel: string, href: string) => {
    let element = document.head.querySelector(
      `link[rel="${rel}"]`,
    ) as HTMLLinkElement | null;
    if (!element) {
      element = document.createElement("link");
      element.rel = rel;
      document.head.appendChild(element);
    }
    element.href = href;
  };

  ensureMeta(
    "description",
    "Duyona, psikoloji ve iyilik hâlini paylaşabileceğin güvenli sosyal alan.",
  );
  ensureMeta(
    "og:title",
    "Duyona – Zihinsel İyi Hâl Paylaşım Alanı",
    "property",
  );
  ensureMeta(
    "og:description",
    "Duyona, psikoloji ve iyilik hâlini paylaşabileceğin güvenli sosyal alan.",
    "property",
  );
  ensureMeta("theme-color", "#C25B3C");
  ensureLink("canonical", "https://duyona.app");

  ensureLink("manifest", "/manifest.webmanifest");

  const preloadHref = "https://c.animaapp.com/mot34a6qtW1DZD/img/ai_1.png";
  let preload = document.head.querySelector(
    `link[rel="preload"][href="${preloadHref}"]`,
  ) as HTMLLinkElement | null;
  if (!preload) {
    preload = document.createElement("link");
    preload.rel = "preload";
    preload.as = "image";
    preload.href = preloadHref;
    document.head.appendChild(preload);
  }

  const scriptId = "duyona-structured-data";
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.id = scriptId;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }

  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "MobileApplication",
    name: "Duyona",
    applicationCategory: "HealthApplication",
    operatingSystem: "Web",
    description:
      "Duyona, psikoloji ve iyilik hâlini paylaşabileceğin güvenli sosyal alan.",
    publisher: {
      "@type": "Organization",
      name: "Duyona",
      url: "https://duyona.app",
    },
    url: "https://duyona.app",
  });
}
