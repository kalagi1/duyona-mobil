import { useEffect, useRef } from "react";
import { feedback } from "../src/lib/feedback/store";

// Legacy declarative alerts share the same non-blocking notification system.
export default function AppAlert({ visible, title = "Uyarı", message = "", buttonText = "Tamam", onClose, requireAcknowledgement = false }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const id = feedback.notify(title, message, () => { if (active) closeRef.current?.(); }, { buttonText, requireAcknowledgement });
    return () => { active = false; feedback.remove(id); };
  }, [visible, title, message, buttonText, requireAcknowledgement]);
  return null;
}
