import "./dev";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// The browser's own right-click menu has no place in an app, except where there is text to edit or copy.
addEventListener("contextmenu", (e) => {
  if (!(e.target as Element).closest("input, textarea, .textLayer")) e.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
