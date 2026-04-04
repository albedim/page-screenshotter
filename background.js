chrome.action.onClicked.addListener(async (tab) => {
    if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        console.error("Cannot capture this page.");
        return;
    }

    // 1. Get dimensions
    const [dimResult] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
            return {
                width: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
                height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
                windowWidth: window.innerWidth,
                windowHeight: window.innerHeight,
                devicePixelRatio: window.devicePixelRatio,
                initialScrollY: window.scrollY
            };
        }
    });

    const dimensions = dimResult.result;
    
    // We will collect chunks: { y: actualY, data: string }
    const chunks = [];
    
    let currentY = 0;
    let maxTries = Math.ceil(dimensions.height / dimensions.windowHeight) + 2;

    // Scroll to top to begin
    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => { window.scrollTo(0, 0); }
    });

    // Wait for scroll and render
    await new Promise(r => setTimeout(r, 600));

    while (currentY < dimensions.height && maxTries > 0) {
        maxTries--;

        // Get actual Y
        const [actualYResult] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => window.scrollY
        });
        const actualY = actualYResult.result;

        // Capture visible tab
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
        chunks.push({
            y: actualY,
            data: dataUrl
        });

        const nextY = actualY + dimensions.windowHeight;
        if (nextY >= dimensions.height) {
            break; // reached bottom
        }

        // Scroll sequentially down
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (y) => { window.scrollTo(0, y); },
            args: [nextY]
        });

        // wait for render
        await new Promise(r => setTimeout(r, 600));
        currentY = nextY;
    }

    // Restore initial scroll position
    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (y) => { window.scrollTo(0, y); },
        args: [dimensions.initialScrollY]
    });

    // Save data and open result tab
    await chrome.storage.local.set({
        screenshotData: {
            dimensions,
            chunks
        }
    });

    chrome.tabs.create({ url: chrome.runtime.getURL("result.html") });
});
