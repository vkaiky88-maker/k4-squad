"use strict";

const portable = document.querySelector("#portable");
const statusText = document.querySelector("#download-status");
const progress = document.querySelector("#download-progress");
const versionText = document.querySelector("#release-version");
const hashLine = document.querySelector("#release-hash-line");
const hashText = document.querySelector("#release-sha256");
const manifestUrl = new URL("releases/windows.json", document.baseURI);
const signatureAlgorithm = "RSASSA-PKCS1-v1_5";
const metadataLimit = 32 * 1024;
const releaseSigningKey = {"kty":"RSA","alg":"RS256","n":"4k6thEtgUL4AHQdKLNz7NfeNJKy_n9wAAiaX5mIUg6LzivBgbcFEUrsY9sOZqC8sHU2n6IvHSgvF1-pJWIZIPZvngrycw8dD7et03LmoH7rNRtFok1WhQe-UnMeybXPNalSKajZpcHgFOAGSW1OJK7OqSUcMB5RYRtyhz-pyXR12pUrLpYiJyQZCkDZQMETKlLUTAUhHquGcxWKgbAlorOycXOHKfDa97XU6CHZjM3i87hD9ys7QRa0tbh4sreS3tb0ckRsWzQtt4Wcd3d5Lz6dOIYZYNI_jrQgh4Ad_QRecPtfi89FkJwf38e5SvJlhA-WqZT_PVSV9aGU7tXgIr4HJ-VqLcjO_T_nwp7rGetSJtGiiYh0eDdO-EfIaAecjJsf-DllyqHrie-SeGsdYvGQ0CTNfxVMeSg7JD-3k_1Tcv8P30dYjVoq1htFStyW83ddLtkCdE-S1fbXKdfdgwbMiD4LGBVraul-RLNT9IS7JrY5iS3vaBq03-WaErcA1","e":"AQAB"};

async function getJson(url) {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok || !response.body) throw new Error("Dados de atualização indisponíveis");
  const reader = response.body.getReader();
  const bytes = new Uint8Array(metadataLimit);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.byteLength > bytes.length - offset) {
      await reader.cancel();
      throw new Error("Dados de atualização excedem o limite de tamanho");
    }
    bytes.set(value, offset);
    offset += value.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
}

function decodeBase64(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function getRelease() {
  const envelope = await getJson(manifestUrl);
  const verifier = await crypto.subtle.importKey(
    "jwk", releaseSigningKey, { name: signatureAlgorithm, hash: "SHA-256" }, false, ["verify"]
  );
  const payload = decodeBase64(envelope.signed);
  if (!await crypto.subtle.verify(signatureAlgorithm, verifier, decodeBase64(envelope.signature), payload)) {
    throw new Error("Assinatura da versão inválida");
  }
  const release = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload));
  if (release.channel !== "k4-squad-windows-v1" || !/^\d+\.\d+\.\d+$/.test(release.version) ||
      !/^[a-f0-9]{64}$/.test(release.sha256) ||
      !Number.isSafeInteger(release.bytes) || release.bytes <= 0 || release.bytes > 2147483648 ||
      !Array.isArray(release.parts) || !release.parts.length ||
      !release.parts.every((part, index) => part === release.version + "/windows." + String(index + 1).padStart(3, "0"))) {
    throw new Error("Manifesto inválido");
  }
  return release;
}

getRelease().then(release => {
  versionText.textContent = "Versão " + release.version + " · Jogo: " + Math.round(release.bytes / 1e6) + " MB";
  hashText.textContent = release.sha256;
  hashLine.hidden = false;
  portable.hidden = false;
}).catch(() => {
  versionText.textContent = "Download direto indisponível. Use o launcher.";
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
      const response = await fetch(new URL(part, manifestUrl), { redirect: "error", signal: AbortSignal.timeout(90000) });
      if (!response.ok || !response.body) throw new Error("Download interrompido");
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.byteLength > content.length - offset) {
          await reader.cancel();
          throw new Error("O arquivo recebido excede o tamanho assinado");
        }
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
    statusText.textContent = "Não foi possível concluir e verificar o download. Tente novamente ou use o launcher.";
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
