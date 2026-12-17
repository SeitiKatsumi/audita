chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
// O atalho concede activeTab mesmo quando o painel lateral já está aberto.
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "autorizar-visao" && tab?.id)
    chrome.runtime.sendMessage({ visaoAutorizada: tab.id }).catch(() => {});
});
