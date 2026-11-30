import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { VeronicaProvider } from "@/state/VeronicaContext";
import "./index.css";

const container = document.getElementById("root");
if (!container) throw new Error("Root element missing");

createRoot(container).render(
  <StrictMode>
    <VeronicaProvider>
      <App />
    </VeronicaProvider>
  </StrictMode>,
);

// PWA: production only, so the service worker never fights the dev server.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((err: unknown) => {
      console.warn("[veronica] service worker registration failed", err);
    });
  });
}
