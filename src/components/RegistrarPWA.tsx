"use client";

import { useEffect } from "react";

export function RegistrarPWA() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignora silenciosamente se o navegador bloquear SW
      });
    }
  }, []);

  return null;
}
