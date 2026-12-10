"use strict";

const portable = document.querySelector("#portable");
const statusText = document.querySelector("#download-status");
const progress = document.querySelector("#download-progress");
const versionText = document.querySelector("#release-version");
const manifestUrl = new URL("releases/windows.json", document.baseURI);

async function getRelease() {
  const response = await fetch(manifestUrl, { cache: "no-store" });
  if (!response.ok) throw new Error("Manifesto indisponível");
  const release = await response.json();
  if (!/^\d+\.\d+\.\d+$/.test(release.version) ||
      !/^[a-f0-9]{64}$/.test(release.sha256) ||
      !Number.isSafeInteger(release.bytes) || release.bytes <= 0 ||
      !Array.isArray(release.parts) || !release.parts.length ||
      !release.parts.every((part, index) => part === release.version + "/windows." + String(index + 1).padStart(3, "0"))) {
    throw new Error("Manifesto inválido");
  }
  return release;
}

getRelease().then(release => {
  versionText.textContent = "Versão " + release.version + " · Jogo: " + Math.round(release.bytes / 1e6) + " MB";
  portable.hidden = !globalThis.crypto?.subtle;
}).catch(() => {
  versionText.textContent = "";
});

portable.addEventListener("click", async () => {
  portable.disabled = true;
  progress.value = 0;
  progress.hidden = false;
  statusText.textContent = "Preparando o ZIP…";
  try {
    const release = await getRelease();
    const content = new Uint8Array(release.bytes);
    let offset = 0;
    for (const part of release.parts) {
      const response = await fetch(new URL(part, manifestUrl), { redirect: "error" });
      if (!response.ok || !response.body) throw new Error("Download interrompido");
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        content.set(value, offset);
        offset += value.byteLength;
        progress.value = Math.round(100 * offset / release.bytes);
        statusText.textContent = "Baixando o jogo · " + progress.value + "%";
      }
    }
    const digest = await crypto.subtle.digest("SHA-256", content);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (offset !== release.bytes || hash !== release.sha256) throw new Error("Download incompleto");
    const file = URL.createObjectURL(new Blob([content], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = file;
    link.download = "K4Squad-Windows-x64-" + release.version + ".zip";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(file), 60_000);
    statusText.textContent = "ZIP pronto. Extraia a pasta e abra K4Squad.exe.";
  } catch {
    statusText.textContent = "O download do ZIP foi interrompido. Tente novamente.";
  } finally {
    progress.hidden = true;
    portable.disabled = false;
  }
});

const screenshot = document.querySelector("#screenshot");
const screenshotImage = screenshot.querySelector("img");
const screenshotTitle = screenshot.querySelector("p");
screenshot.querySelector("button").addEventListener("click", () => screenshot.close());
screenshot.addEventListener("click", event => {
  if (event.target === screenshot) screenshot.close();
});

document.querySelectorAll(".gallery a").forEach(link => {
  link.addEventListener("click", event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof screenshot.showModal !== "function") return;
    event.preventDefault();
    screenshotImage.src = link.href;
    screenshotImage.alt = link.querySelector("img").alt;
    screenshotTitle.textContent = link.querySelector("span").firstChild.textContent.trim();
    screenshot.showModal();
  });
});
