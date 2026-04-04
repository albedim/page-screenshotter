document.addEventListener("DOMContentLoaded", async () => {
    const statusDiv = document.getElementById('status');
    const headerDiv = document.getElementById('header');
    const containerDiv = document.getElementById('container');
    const downloadBtn = document.getElementById('downloadBtn');

    // Load data from local storage
    const data = await chrome.storage.local.get("screenshotData");
    if (!data || !data.screenshotData) {
        statusDiv.textContent = "No screenshot data found.";
        return;
    }

    const { dimensions, chunks } = data.screenshotData;
    
    if (chunks.length === 0) {
        statusDiv.textContent = "Screenshot process failed (no chunks).";
        return;
    }

    // Helper to load an image
    const loadImage = (src) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
    };

    try {
        const firstImg = await loadImage(chunks[0].data);
        
        // We figure out the scaling factor. This handles difference between logical CSS pixels
        // and device physical pixels in the captured screenshot.
        const logicalWidth = dimensions.windowWidth;
        const physicalWidth = firstImg.width;
        
        const scale = physicalWidth / logicalWidth;

        // The final canvas handles physical width & height
        const totalPhysicalWidth = Math.floor(dimensions.width * scale);
        const totalPhysicalHeight = Math.floor(dimensions.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = totalPhysicalWidth;
        canvas.height = totalPhysicalHeight;
        
        const ctx = canvas.getContext("2d");

        for (const chunk of chunks) {
            const img = await loadImage(chunk.data);
            // chunk.y is in logical pixels.
            const physicalY = Math.floor(chunk.y * scale);
            ctx.drawImage(img, 0, physicalY, img.width, img.height);
        }

        containerDiv.appendChild(canvas);
        
        // Clear status and show UI
        statusDiv.style.display = 'none';
        headerDiv.style.display = 'flex';
        containerDiv.style.display = 'flex';

        // Prepare download
        downloadBtn.addEventListener("click", () => {
            canvas.toBlob((blob) => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                // Generate a filename based on current time
                const dateSplit = new Date().toISOString().split('T');
                const time = dateSplit[1].replace(/:/g, '-').split('.')[0];
                a.download = `screenshot_${dateSplit[0]}_${time}.png`;
                a.click();
                URL.revokeObjectURL(url);
            }, "image/png");
        });

    } catch (err) {
        console.error(err);
        statusDiv.textContent = "Error stitching images: " + err.message;
    }
});
