async function indicar() {
  const { activo } = await chrome.storage.local.get({ activo: true });
  await chrome.action.setBadgeBackgroundColor({ color: activo ? "#5145B6" : "#555967" });
  await chrome.action.setBadgeText({ text: activo ? "ON" : "OFF" });
  await chrome.action.setTitle({ title: activo ? "Desactivar StillDark en todas las páginas" : "Activar StillDark en todas las páginas" });
}

chrome.action.onClicked.addListener(async () => {
  const { activo } = await chrome.storage.local.get({ activo: true });
  await chrome.storage.local.set({ activo: !activo });
  await indicar();
});
indicar();
