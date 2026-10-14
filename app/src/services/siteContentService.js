import apiClient from "../lib/apiClient";

const asObject = (value) => (value && typeof value === "object" ? value : {});

const normalizeUrl = (value) => {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return "";
};

export const fetchPublicLandingContent = async () => {
  const { data } = await apiClient.get("/site-content", { skipAuth: true });
  return asObject(data?.content?.landing);
};

export const fetchPublicAuthBranding = async () => {
  const landing = await fetchPublicLandingContent();
  const branding = asObject(landing?.auth_branding);

  return {
    logoUrl: normalizeUrl(branding?.logo_url),
    logoAlt: String(branding?.logo_alt || "Duyona").trim() || "Duyona",
  };
};
