'use strict';

const getElement = id => document.getElementById(id);

const layouts = [
    {
        id: "duo",
        name: "Dúo",
        photoCount: 2,
        columns: 1,
        price: 2,
        width: 720,
        photoWidth: 600,
        photoHeight: 450
    },
    {
        id: "classic",
        name: "Clásica",
        photoCount: 3,
        columns: 1,
        price: 3,
        width: 720,
        photoWidth: 600,
        photoHeight: 450
    },
    {
        id: "long",
        name: "Larga",
        photoCount: 4,
        columns: 1,
        price: 4,
        width: 720,
        photoWidth: 600,
        photoHeight: 450
    },
    {
        id: "grid",
        name: "Cuadrícula",
        photoCount: 4,
        columns: 2,
        price: 4,
        width: 1168,
        photoWidth: 510,
        photoHeight: 510
    }
];

const swatches = [
    "#fff8ec",
    "#f3c9d7",
    "#dfd0f4",
    "#cce3d4",
    "#ffcd85",
    "#282229"
];

const filters = [
    ["original", "none"],
    ["b&n", "grayscale(1)"],
    ["álbum viejo", "sepia(.55) contrast(.87) saturate(.85)"],
    ["soft focus", "brightness(1.07) contrast(.88) saturate(.8)"]
];

const decorations = [
    ["ninguna", "none"],
    ["♡ corazones", "hearts"],
    ["✦ estrellas", "stars"],
    ["✳ flores", "flowers"]
];

// Editor state
const state = {
    layoutId: "classic",
    photos: Array(4).fill(null),
    borderColor: swatches[0],
    filter: "none",
    decoration: "none",
    caption: "",
    includeDate: true,
    selectedPhotoIndex: -1,
    insertedCoins: 0,
    isPaid: false
};

const canvas = getElement("preview");
const ctx = canvas.getContext("2d");

const getCurrentLayout = () => layouts.find(
    option => option.id === state.layoutId
);

const getLoadedPhotoCount = () => state.photos
    .slice(0, getCurrentLayout().photoCount)
    .filter(Boolean)
    .length;

const areAllPhotosReady = () =>
    getLoadedPhotoCount() === getCurrentLayout().photoCount;

let pendingUploadSlotIndex = null;
let draggedPhotoIndex = null;
let loadQueue = Promise.resolve();

function onPrintChanged() {
    state.isPaid = false;
    state.insertedCoins = 0;
    render();
}

// Customization controls
function initializeControls() {
    const swatchLabels = [
        "Marfil",
        "Rosa",
        "Lavanda",
        "Menta",
        "Melocotón",
        "Negro"
    ];

    getElement("layouts").innerHTML = layouts.map(option => {
        const iconClass = option.id === "grid" || option.id === "duo"
            ? option.id
            : "";

        const photoIcons = Array(option.photoCount)
            .fill("<span></span>")
            .join("");

        return `<button class="layout-btn" data-layout="${option.id}" aria-pressed="false">` +
            `<span class="layout-icon ${iconClass}">${photoIcons}</span>${option.name}</button>`;
    }).join("");

    const swatchButtons = swatches.map((color, index) => {
        const label = swatchLabels[index];
        const checkColor = index === 5 ? "#fff" : "#4f3934";

        return `<button class="swatch" data-color="${color}" aria-label="${label}" ` +
            `aria-pressed="false" style="background:${color};--check:${checkColor}"></button>`;
    }).join("");

    const customColorControl =
        '<label class="color-control" title="Color personalizado">+' +
        '<input id="customColor" type="color" value="#fff8ec" aria-label="Elegir color personalizado">' +
        '</label>';

    getElement("swatches").innerHTML = swatchButtons + customColorControl;

    getElement("filters").innerHTML = filters.map(([label, value]) =>
        `<button class="pill" data-filter="${value}" aria-pressed="false">${label}</button>`
    ).join("");

    getElement("decorations").innerHTML = decorations.map(([label, value]) =>
        `<button class="pill" data-decor="${value}" aria-pressed="false">${label}</button>`
    ).join("");

    getElement("layouts").addEventListener("click", event => {
        const button = event.target.closest("[data-layout]");

        if (!button || button.dataset.layout === state.layoutId) {
            return;
        }

        state.layoutId = button.dataset.layout;
        state.selectedPhotoIndex = -1;

        onPrintChanged();
    });

    getElement("swatches").addEventListener("click", event => {
        const button = event.target.closest("[data-color]");

        if (button) {
            state.borderColor = button.dataset.color;
            getElement("customColor").value = state.borderColor;

            onPrintChanged();
        }
    });

    getElement("customColor").addEventListener("input", event => {
        state.borderColor = event.target.value.toLowerCase();

        onPrintChanged();
    });

    getElement("filters").addEventListener("click", event => {
        const button = event.target.closest("[data-filter]");

        if (button) {
            state.filter = button.dataset.filter;

            onPrintChanged();
        }
    });

    getElement("decorations").addEventListener("click", event => {
        const button = event.target.closest("[data-decor]");

        if (button) {
            state.decoration = button.dataset.decor;

            onPrintChanged();
        }
    });
}

function updateControlButtons() {
    document.querySelectorAll("[data-layout]").forEach(button => {
        setActive(button, button.dataset.layout === state.layoutId);
    });

    document.querySelectorAll("[data-color]").forEach(button => {
        setActive(button, button.dataset.color === state.borderColor);
    });

    document.querySelectorAll("[data-filter]").forEach(button => {
        setActive(button, button.dataset.filter === state.filter);
    });

    document.querySelectorAll("[data-decor]").forEach(button => {
        setActive(button, button.dataset.decor === state.decoration);
    });

    getElement("charCount").textContent = state.caption.length + "/28";
}

function setActive(element, isActive) {
    element.classList.toggle("active", isActive);
    element.setAttribute("aria-pressed", isActive ? "true" : "false");
}

function renderSlots() {
    const currentLayout = getCurrentLayout();
    const slots = getElement("slots");

    slots.style.setProperty("--count", currentLayout.photoCount);
    slots.innerHTML = "";

    for (let slotIndex = 0; slotIndex < currentLayout.photoCount; slotIndex++) {
        const photo = state.photos[slotIndex];
        const slotElement = document.createElement("div");

        slotElement.className = "slot" +
            (photo ? " filled" : "") +
            (state.selectedPhotoIndex === slotIndex ? " selected" : "");

        slotElement.dataset.index = slotIndex;

        if (photo) {
            const previewImage = new Image();

            previewImage.src = photo.dataUrl;
            previewImage.alt = "Foto " + (slotIndex + 1);
            previewImage.style.filter = state.filter;
            previewImage.style.transform = `scale(${photo.zoom}) rotate(${photo.rotation}deg)`;

            slotElement.append(previewImage);

            const selectButton = document.createElement("button");

            selectButton.className = "slot-camera";
            selectButton.type = "button";

            selectButton.setAttribute(
                "aria-label",
                "Ajustar foto " + (slotIndex + 1)
            );

            selectButton.addEventListener("click", () => {
                state.selectedPhotoIndex = slotIndex;
                render();
            });

            slotElement.append(selectButton);

            const slotNumber = document.createElement("span");

            slotNumber.className = "slot-num";
            slotNumber.textContent = slotIndex + 1;

            slotElement.append(slotNumber);

            const deleteButton = document.createElement("button");

            deleteButton.className = "slot-delete";
            deleteButton.textContent = "×";
            deleteButton.title = "Quitar foto";

            deleteButton.setAttribute(
                "aria-label",
                "Quitar foto " + (slotIndex + 1)
            );

            deleteButton.addEventListener("click", event => {
                event.stopPropagation();

                state.photos[slotIndex] = null;

                if (state.selectedPhotoIndex === slotIndex) {
                    state.selectedPhotoIndex = -1;
                }

                onPrintChanged();
            });

            slotElement.append(deleteButton);
            slotElement.draggable = true;

            slotElement.addEventListener("dragstart", event => {
                draggedPhotoIndex = slotIndex;

                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(slotIndex));
            });

            slotElement.addEventListener("dragend", () => {
                draggedPhotoIndex = null;

                document.querySelectorAll(".drop-target").forEach(target => {
                    target.classList.remove("drop-target");
                });
            });
        } else {
            const placeholder = document.createElement("button");

            placeholder.className = "slot-camera";

            placeholder.setAttribute(
                "aria-label",
                "Subir foto " + (slotIndex + 1)
            );

            placeholder.innerHTML = `<span class="slot-placeholder"><span>+</span>Foto ${slotIndex + 1}</span>`;

            placeholder.addEventListener("click", () => chooseFiles(slotIndex));

            slotElement.append(placeholder);
        }

        slotElement.addEventListener("dragover", event => {
            event.preventDefault();
            slotElement.classList.add("drop-target");
        });

        slotElement.addEventListener("dragleave", () => {
            slotElement.classList.remove("drop-target");
        });

        slotElement.addEventListener("drop", event => {
            event.preventDefault();
            event.stopPropagation();

            slotElement.classList.remove("drop-target");

            if (event.dataTransfer.files.length) {
                queueFiles(event.dataTransfer.files, slotIndex);
            } else if (
                draggedPhotoIndex !== null &&
                draggedPhotoIndex !== slotIndex
            ) {
                swapPhotos(draggedPhotoIndex, slotIndex);
            }
        });

        slots.append(slotElement);
    }

    const photo = state.photos[state.selectedPhotoIndex];
    const slotEditor = getElement("slotEdit");

    const hasSelectedPhoto =
        state.selectedPhotoIndex >= 0 &&
        state.selectedPhotoIndex < currentLayout.photoCount &&
        Boolean(photo);

    slotEditor.classList.toggle("show", hasSelectedPhoto);

    if (photo) {
        getElement("editLabel").textContent = "Foto " + (state.selectedPhotoIndex + 1);

        getElement("zoom").value = photo.zoom;
        getElement("cropX").value = photo.offsetX ?? 0;
        getElement("cropY").value = photo.offsetY ?? 0;

        getElement("moveLeft").disabled = state.selectedPhotoIndex === 0;
        getElement("moveRight").disabled = state.selectedPhotoIndex === currentLayout.photoCount - 1;
    }
}

function chooseFiles(slotIndex = null) {
    pendingUploadSlotIndex = slotIndex;

    getElement("fileInput").multiple = slotIndex === null;
    getElement("fileInput").click();
}

function setSlotNote(message, isError = false) {
    getElement("slotNote").textContent = message;
    getElement("slotNote").setAttribute("role", isError ? "alert" : "status");
}

function swapPhotos(fromIndex, toIndex) {
    [state.photos[fromIndex], state.photos[toIndex]] = [
        state.photos[toIndex],
        state.photos[fromIndex]
    ];

    state.selectedPhotoIndex = toIndex;

    onPrintChanged();
}

function queueFiles(files, slotIndex = null) {
    const queuedFiles = Array.from(files);

    loadQueue = loadQueue
        .then(() => addPhotos(queuedFiles, slotIndex))
        .catch(() => setSlotNote(
            "No pudimos cargar las fotografías. Prueba con otro archivo.",
            true
        ));
}

function loadPhoto(file) {
    return new Promise((resolve, reject) => {
        const hasImageType = file.type.startsWith("image/");
        const hasImageExtension = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif|svg)$/i.test(file.name);

        if (!hasImageType && !hasImageExtension) {
            return reject(new Error("Formato incompatible"));
        }

        const objectUrl = URL.createObjectURL(file);
        const sourceImage = new Image();

        sourceImage.onload = () => {
            try {
                const maxImageDimension = 2400;

                const resizeRatio = Math.min(
                    1,
                    maxImageDimension / Math.max(
                        sourceImage.naturalWidth,
                        sourceImage.naturalHeight
                    )
                );

                const resizeCanvas = document.createElement("canvas");

                resizeCanvas.width = Math.max(
                    1,
                    Math.round(sourceImage.naturalWidth * resizeRatio)
                );

                resizeCanvas.height = Math.max(
                    1,
                    Math.round(sourceImage.naturalHeight * resizeRatio)
                );

                resizeCanvas.getContext("2d").drawImage(
                    sourceImage,
                    0,
                    0,
                    resizeCanvas.width,
                    resizeCanvas.height
                );

                URL.revokeObjectURL(objectUrl);

                const dataUrl = resizeCanvas.toDataURL("image/png");
                const processedImage = new Image();

                processedImage.onload = () => resolve({
                    image: processedImage,
                    dataUrl,
                    zoom: 1,
                    rotation: 0,
                    offsetX: 0,
                    offsetY: 0
                });

                processedImage.onerror = reject;
                processedImage.src = dataUrl;

            } catch (error) {
                URL.revokeObjectURL(objectUrl);
                reject(error);
            }
        };

        sourceImage.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("No se pudo leer"));
        };

        sourceImage.src = objectUrl;
    });
}

async function addPhotos(files, slotIndex) {
    if (!files.length) {
        return;
    }

    let addedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;

    const slotCount = getCurrentLayout().photoCount;

    setSlotNote("Cargando fotografías…");

    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const targetIndex = slotIndex !== null && fileIndex === 0
            ? slotIndex
            : state.photos.slice(0, slotCount).findIndex(photo => !photo);

        if (targetIndex < 0 || targetIndex >= slotCount) {
            skippedCount++;
            continue;
        }

        try {
            state.photos[targetIndex] = await loadPhoto(files[fileIndex]);
            state.selectedPhotoIndex = targetIndex;

            addedCount++;
        } catch {
            failedCount++;
        }
    }

    if (addedCount) {
        onPrintChanged();
    }

    if (failedCount || skippedCount) {
        const warnings = [
            failedCount
                ? `${failedCount} archivo(s) incompatible(s) o dañados.`
                : "",
            skippedCount
                ? `${skippedCount} foto(s) no agregadas: no hay espacios libres.`
                : ""
        ].filter(Boolean);

        setSlotNote(warnings.join(" "), true);
    } else {
        setSlotNote("Selecciona una foto para ajustar el zoom, girarla o cambiar su posición.");
    }
}

// Canvas renderer
function getInkColor(hexColor) {
    const rgbValue = parseInt(hexColor.slice(1), 16);

    const red = (rgbValue >> 16) & 255;
    const green = (rgbValue >> 8) & 255;
    const blue = rgbValue & 255;

    const brightness = .299 * red + .587 * green + .114 * blue;

    return brightness > 148 ? "#523b42" : "#fce8e6";
}

function mixColors(firstColor, secondColor, weight) {
    const firstRgb = parseInt(firstColor.slice(1), 16);
    const secondRgb = parseInt(secondColor.slice(1), 16);

    const mixChannel = bitShift => Math.round(
        ((firstRgb >> bitShift) & 255) * (1 - weight) +
        ((secondRgb >> bitShift) & 255) * weight
    );

    return `rgb(${mixChannel(16)},${mixChannel(8)},${mixChannel(0)})`;
}

function drawRoundedRectPath(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
}

function drawPhotoFrame(x, y, width, height, photo, photoIndex) {
    ctx.save();

    drawRoundedRectPath(ctx, x, y, width, height, 4);
    ctx.clip();

    if (photo) {
        ctx.fillStyle = "#f4ebe2";
        ctx.fillRect(x, y, width, height);

        const hasSwappedDimensions = photo.rotation % 180 !== 0;

        const imageWidth = hasSwappedDimensions
            ? photo.image.naturalHeight
            : photo.image.naturalWidth;

        const imageHeight = hasSwappedDimensions
            ? photo.image.naturalWidth
            : photo.image.naturalHeight;

        const scale = Math.max(
            width / imageWidth,
            height / imageHeight
        ) * photo.zoom;

        // Crop controls are normalized to the range [-1, 1].
        const offsetX = Math.max(
            0,
            imageWidth * scale - width
        ) / 2 * (photo.offsetX ?? 0);

        const offsetY = Math.max(
            0,
            imageHeight * scale - height
        ) / 2 * (photo.offsetY ?? 0);

        ctx.translate(
            x + width / 2 + offsetX,
            y + height / 2 + offsetY
        );

        ctx.rotate(photo.rotation * Math.PI / 180);
        ctx.filter = state.filter;

        const scaledWidth = photo.image.naturalWidth * scale;
        const scaledHeight = photo.image.naturalHeight * scale;

        ctx.drawImage(
            photo.image,
            -scaledWidth / 2,
            -scaledHeight / 2,
            scaledWidth,
            scaledHeight
        );

        ctx.filter = "none";

    } else {
        const placeholderGradient = ctx.createLinearGradient(
            x,
            y,
            x + width,
            y + height
        );

        placeholderGradient.addColorStop(
            0,
            mixColors(state.borderColor, "#796476", .54)
        );

        placeholderGradient.addColorStop(
            1,
            mixColors(state.borderColor, "#443340", .68)
        );

        ctx.fillStyle = placeholderGradient;
        ctx.fillRect(x, y, width, height);

        ctx.strokeStyle = "#ffffff36";
        ctx.lineWidth = 2;

        for (
            let stripeOffset = -height;
            stripeOffset < width;
            stripeOffset += 32
        ) {
            ctx.beginPath();
            ctx.moveTo(x + stripeOffset, y);
            ctx.lineTo(x + stripeOffset + height, y + height);
            ctx.stroke();
        }

        const size = Math.min(width, height) * .17;
        const centerX = x + width / 2;
        const centerY = y + height / 2 - 12;

        ctx.strokeStyle = "#ffffffae";
        ctx.lineWidth = 4;

        drawRoundedRectPath(
            ctx,
            centerX - size * .62,
            centerY - size * .47,
            size * 1.24,
            size * .94,
            7
        );

        ctx.stroke();

        ctx.beginPath();
        ctx.arc(centerX, centerY, size * .23, 0, 2 * Math.PI);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(centerX - size * .30, centerY - size * .47);
        ctx.lineTo(centerX - size * .15, centerY - size * .67);
        ctx.lineTo(centerX + size * .16, centerY - size * .67);
        ctx.lineTo(centerX + size * .30, centerY - size * .47);
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.font = "500 24px monospace";
        ctx.fillStyle = "#ffffffc7";

        ctx.fillText(
            "FOTO " + (photoIndex + 1),
            centerX,
            centerY + size * .95
        );
    }

    ctx.restore();
}

function drawHeart(x, y, size, color) {
    ctx.save();

    ctx.translate(x, y);
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.moveTo(0, size * .3);

    ctx.bezierCurveTo(
        -size * .65,
        -size * .07,
        -size * .37,
        -size * .69,
        0,
        -size * .25
    );

    ctx.bezierCurveTo(
        size * .37,
        -size * .69,
        size * .65,
        -size * .07,
        0,
        size * .3
    );

    ctx.fill();
    ctx.restore();
}

function drawStar(x, y, size, color) {
    ctx.save();

    ctx.translate(x, y);
    ctx.fillStyle = color;

    ctx.beginPath();

    for (let pointIndex = 0; pointIndex < 8; pointIndex++) {
        const angle = pointIndex * Math.PI / 4 - Math.PI / 2;
        const radius = pointIndex % 2 === 0 ? size : size * .28;

        const pointX = Math.cos(angle) * radius;
        const pointY = Math.sin(angle) * radius;

        if (pointIndex === 0) {
            ctx.moveTo(pointX, pointY);
        } else {
            ctx.lineTo(pointX, pointY);
        }
    }

    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawFlower(x, y, size, color) {
    ctx.save();

    ctx.translate(x, y);
    ctx.fillStyle = color;

    for (let petalIndex = 0; petalIndex < 6; petalIndex++) {
        const angle = petalIndex * Math.PI / 3;

        ctx.beginPath();

        ctx.ellipse(
            Math.cos(angle) * size * .45,
            Math.sin(angle) * size * .45,
            size * .35,
            size * .19,
            angle,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }

    ctx.fillStyle = state.borderColor;

    ctx.beginPath();
    ctx.arc(0, 0, size * .18, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawDecorations(width, height, margin) {
    if (state.decoration === "none") {
        return;
    }

    const decorationColor = getInkColor(state.borderColor);

    const drawShape = {
        hearts: drawHeart,
        stars: drawStar,
        flowers: drawFlower
    }[state.decoration] ?? drawFlower;

    for (
        let x = margin * .5, decorationIndex = 0;
        x < width;
        x += width / 7, decorationIndex++
    ) {
        drawShape(
            x,
            margin * .48,
            20 + (decorationIndex % 2) * 5,
            decorationColor
        );

        drawShape(
            width - x,
            height - margin * .48,
            21 - (decorationIndex % 2) * 4,
            decorationColor
        );
    }

    for (
        let y = margin + 87, decorationIndex = 0;
        y < height - margin - 65;
        y += 190, decorationIndex++
    ) {
        drawShape(
            margin * .5,
            y,
            16 + (decorationIndex % 2) * 4,
            decorationColor
        );

        drawShape(
            width - margin * .5,
            y + 24,
            15 + (decorationIndex % 2) * 4,
            decorationColor
        );
    }
}

function drawCanvas() {
    const currentLayout = getCurrentLayout();

    const margin = 60;
    const gap = 28;

    const rowCount = Math.ceil(
        currentLayout.photoCount / currentLayout.columns
    );

    const footerHeight = state.caption || state.includeDate
        ? 140
        : 70;

    const width = currentLayout.width;

    const height =
        margin +
        rowCount * currentLayout.photoHeight +
        (rowCount - 1) * gap +
        footerHeight;

    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = state.borderColor;
    ctx.fillRect(0, 0, width, height);

    for (
        let photoIndex = 0;
        photoIndex < currentLayout.photoCount;
        photoIndex++
    ) {
        const column = photoIndex % currentLayout.columns;
        const row = Math.floor(photoIndex / currentLayout.columns);

        const frameX = margin + column * (currentLayout.photoWidth + gap);
        const frameY = margin + row * (currentLayout.photoHeight + gap);

        drawPhotoFrame(
            frameX,
            frameY,
            currentLayout.photoWidth,
            currentLayout.photoHeight,
            state.photos[photoIndex],
            photoIndex
        );
    }

    drawDecorations(width, height, margin);

    const textColor = getInkColor(state.borderColor);
    const footerTop = height - footerHeight;

    ctx.textAlign = "center";
    ctx.fillStyle = textColor;

    if (state.caption) {
        let fontSize = 37;

        ctx.font = `italic 700 ${fontSize}px Georgia,serif`;

        while (
            ctx.measureText(state.caption).width > width - 150 &&
            fontSize > 18
        ) {
            fontSize--;

            ctx.font = `italic 700 ${fontSize}px Georgia,serif`;
        }

        ctx.fillText(
            state.caption,
            width / 2,
            footerTop + 67
        );
    }

    if (state.includeDate) {
        const formattedDate = new Date()
            .toLocaleDateString("es-CL", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric"
            })
            .replaceAll("/", " · ")
            .replaceAll("-", " · ");

        ctx.font = "600 23px Arial,sans-serif";

        ctx.fillText(
            formattedDate,
            width / 2,
            footerTop + (state.caption ? 105 : 83)
        );
    }

    canvas.style.aspectRatio = width + "/" + height;

    getElement("printDims").textContent = `${width} × ${height} PX`;
}

function render() {
    const currentLayout = getCurrentLayout();
    const isReady = areAllPhotosReady();

    updateControlButtons();
    renderSlots();
    drawCanvas();

    getElement("countLabel").textContent =
        getLoadedPhotoCount() + " de " + currentLayout.photoCount;

    getElement("layoutLabel").textContent =
        currentLayout.photoCount + " fotos";

    getElement("price").innerHTML =
        currentLayout.price + " <small>fichas</small>";

    getElement("checkoutBtn").disabled = !isReady;

    getElement("payButtonText").textContent = state.isPaid
        ? "↓ Guardar mi tira"
        : "Imprimir mi tira";

    const missingPhotoCount =
        currentLayout.photoCount - getLoadedPhotoCount();

    const printStatus = state.isPaid
        ? "IMPRESIÓN COMPLETADA"
        : isReady
            ? "LISTA PARA IMPRIMIR"
            : `FALTAN ${missingPhotoCount} FOTO(S)`;

    getElement("statusText").textContent = printStatus;
    getElement("statusDot").classList.toggle("ready", isReady);
}

function downloadPrint() {
    if (!state.isPaid || !areAllPhotosReady()) {
        return;
    }

    canvas.toBlob(blob => {
        if (!blob) {
            setSlotNote(
                "No pudimos crear el archivo. Inténtalo de nuevo.",
                true
            );

            return;
        }

        const downloadLink = document.createElement("a");
        const downloadUrl = URL.createObjectURL(blob);

        downloadLink.download =
            "flash-photobooth-" +
            new Date().toISOString().slice(0, 10) +
            ".png";

        downloadLink.href = downloadUrl;

        document.body.append(downloadLink);
        downloadLink.click();
        downloadLink.remove();

        setTimeout(() => URL.revokeObjectURL(downloadUrl), 3000);

    }, "image/png");
}

function updateCoinControls() {
    const currentLayout = getCurrentLayout();

    getElement("coinMessage").textContent =
        state.insertedCoins + " de " + currentLayout.price + " fichas";

    getElement("coinTrack").innerHTML = Array.from(
        { length: currentLayout.price },
        (_, coinIndex) => {
            const isInserted = coinIndex < state.insertedCoins;

            return `<span class="${isInserted ? "paid" : ""}">${isInserted ? "✦" : "·"}</span>`;
        }
    ).join("");

    const hasEnoughCoins = state.insertedCoins >= currentLayout.price;

    getElement("insertCoin").disabled = hasEnoughCoins;
    getElement("printNow").disabled = !hasEnoughCoins;

    getElement("insertCoin").textContent = hasEnoughCoins
        ? "Fichas completas"
        : "Insertar ficha";
}

function openCheckout() {
    if (!areAllPhotosReady()) {
        return;
    }

    if (state.isPaid) {
        downloadPrint();
        return;
    }

    state.insertedCoins = 0;

    const currentLayout = getCurrentLayout();

    getElement("modalTitle").textContent = "flash!_coin_slot.exe";

    getElement("orderSummary").textContent =
        `${currentLayout.name} · ${currentLayout.photoCount} fotos`;

    getElement("orderPrice").textContent =
        currentLayout.price + " fichas";

    getElement("paymentScreen").style.display = "block";
    getElement("successScreen").style.display = "none";

    updateCoinControls();

    getElement("checkout").showModal();
}

function closeCheckout() {
    getElement("checkout").close();
}

// Event bindings
initializeControls();

getElement("uploadBtn").addEventListener("click", () => {
    chooseFiles();
});

getElement("fileInput").addEventListener("change", event => {
    queueFiles(event.target.files, pendingUploadSlotIndex);

    event.target.value = "";
    pendingUploadSlotIndex = null;
});

const dropZone = getElement("dropZone");

["dragenter", "dragover"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();
        dropZone.classList.add("dragover");
    });
});

["dragleave", "drop"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();
        dropZone.classList.remove("dragover");
    });
});

dropZone.addEventListener("drop", event => {
    if (event.dataTransfer.files.length) {
        queueFiles(event.dataTransfer.files);
    }
});

getElement("caption").addEventListener("input", event => {
    state.caption = event.target.value;

    onPrintChanged();
});

getElement("dateToggle").addEventListener("change", event => {
    state.includeDate = event.target.checked;

    onPrintChanged();
});

getElement("resetDesign").addEventListener("click", () => {
    Object.assign(state, {
        borderColor: swatches[0],
        filter: "none",
        decoration: "none",
        caption: "",
        includeDate: true
    });

    getElement("caption").value = "";
    getElement("dateToggle").checked = true;
    getElement("customColor").value = state.borderColor;

    onPrintChanged();
});

function bindPhotoInput(inputId, property) {
    getElement(inputId).addEventListener("input", event => {
        const photo = state.photos[state.selectedPhotoIndex];

        if (!photo) {
            return;
        }

        photo[property] = Number(event.target.value);

        onPrintChanged();
    });
}

bindPhotoInput("zoom", "zoom");
bindPhotoInput("cropX", "offsetX");
bindPhotoInput("cropY", "offsetY");

getElement("replacePhoto").addEventListener("click", () => {
    if (state.selectedPhotoIndex >= 0) {
        chooseFiles(state.selectedPhotoIndex);
    }
});

getElement("rotate").addEventListener("click", () => {
    const photo = state.photos[state.selectedPhotoIndex];

    if (!photo) {
        return;
    }

    photo.rotation = (photo.rotation + 90) % 360;
    photo.offsetX = 0;
    photo.offsetY = 0;

    onPrintChanged();
});

getElement("moveLeft").addEventListener("click", () => {
    if (state.selectedPhotoIndex > 0) {
        swapPhotos(
            state.selectedPhotoIndex,
            state.selectedPhotoIndex - 1
        );
    }
});

getElement("moveRight").addEventListener("click", () => {
    if (state.selectedPhotoIndex < getCurrentLayout().photoCount - 1) {
        swapPhotos(
            state.selectedPhotoIndex,
            state.selectedPhotoIndex + 1
        );
    }
});

getElement("checkoutBtn").addEventListener("click", openCheckout);
getElement("closeCheckout").addEventListener("click", closeCheckout);
getElement("cancelPay").addEventListener("click", closeCheckout);
getElement("backToEditor").addEventListener("click", closeCheckout);

getElement("checkout").addEventListener("close", () => {
    if (!state.isPaid) {
        state.insertedCoins = 0;
    }
});

getElement("checkout").addEventListener("click", event => {
    if (event.target === getElement("checkout")) {
        const dialogRect = getElement("checkout").getBoundingClientRect();

        const isOutsideDialog =
            event.clientX < dialogRect.left ||
            event.clientX > dialogRect.right ||
            event.clientY < dialogRect.top ||
            event.clientY > dialogRect.bottom;

        if (isOutsideDialog) {
            closeCheckout();
        }
    }
});

getElement("insertCoin").addEventListener("click", () => {
    if (state.insertedCoins < getCurrentLayout().price) {
        state.insertedCoins++;

        updateCoinControls();
    }
});

getElement("printNow").addEventListener("click", () => {
    if (
        state.insertedCoins < getCurrentLayout().price ||
        !areAllPhotosReady()
    ) {
        return;
    }

    state.isPaid = true;

    render();

    canvas.classList.remove("printing");

    void canvas.offsetWidth;

    canvas.classList.add("printing");

    getElement("modalTitle").textContent = "flash!_print_complete.exe";
    getElement("paymentScreen").style.display = "none";
    getElement("successScreen").style.display = "block";
});

getElement("downloadPrint").addEventListener("click", downloadPrint);

render();