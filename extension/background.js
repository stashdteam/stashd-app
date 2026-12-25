// Save to Stashd: reads the product on the page you're looking at (in your own browser, so stores that
// block servers still work) and opens Stashd's Save sheet with it. Nothing is read until you click.
const STASHD = 'https://stashdteam.github.io/stashd-app/';

async function save(tab) {
  if (!tab || !/^https?:/i.test(tab.url || '')) { chrome.tabs.create({ url: STASHD }); return; }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['reader.js'] });
    const r = res && res.result;
    if (r && (r.t || r.p || r.pt)) { chrome.tabs.create({ url: STASHD + '?d=' + encodeURIComponent(JSON.stringify(r)), index: tab.index + 1 }); return; }
  } catch (e) { /* the store page didn't let us read it: send just the link */ }
  chrome.tabs.create({ url: STASHD + '?url=' + encodeURIComponent(tab.url), index: tab.index + 1 });
}

chrome.action.onClicked.addListener(save);

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'page', title: 'Save this page to Stashd', contexts: ['page', 'image'] });
  chrome.contextMenus.create({ id: 'link', title: 'Save link to Stashd', contexts: ['link'] });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'link' && info.linkUrl) chrome.tabs.create({ url: STASHD + '?url=' + encodeURIComponent(info.linkUrl) });
  else save(tab);
});
