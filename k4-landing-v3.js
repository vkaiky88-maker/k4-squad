"use strict";

const versionText = document.querySelector("#release-version");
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
  const label = release.version === "0.68.3" ? "0.68.3 R2" : release.version;
  versionText.textContent = "Jogo · Versão " + label + " · " + Math.round(release.bytes / 1e6) + " MB";
}).catch(() => {
  versionText.textContent = "O launcher consulta a versão mais recente ao abrir.";
});

const screenshot = document.querySelector("#screenshot");
const shotSwitch = document.querySelector(".shot-switch");
const shotButtons = Array.from(shotSwitch.querySelectorAll("button"));
function selectShot(selected) {
  for (const button of shotButtons) {
    const visible = button === selected;
    document.getElementById(button.getAttribute("aria-controls")).hidden = !visible;
    button.setAttribute("aria-pressed", String(visible));
  }
}
for (const button of shotButtons) {
  button.addEventListener("click", () => selectShot(button));
}
selectShot(shotButtons[0]);
shotSwitch.hidden = false;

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
