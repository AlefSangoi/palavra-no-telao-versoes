// Clicar no ícone abre a mesa. Depois de atualizar, ela volta a abrir sozinha.
const abre = () => chrome.tabs.create({ url: 'index.html' });
chrome.action.onClicked.addListener(abre);
chrome.runtime.onInstalled.addListener(abre);
