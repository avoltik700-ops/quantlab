import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

if (localStorage.getItem("quantlab.theme") === "light") document.documentElement.classList.add("light");

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
