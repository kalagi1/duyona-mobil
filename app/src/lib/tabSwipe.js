import { createContext } from "react";

// Sekmeler arasi yana kaydirma hareketinin referansi. Icinde kendi yatay
// kaydirmasi olan bilesenler (or. kitap notu karti) bunu engellemek icin kullanir.
export const TabSwipeContext = createContext(null);
